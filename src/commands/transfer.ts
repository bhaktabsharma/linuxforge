// Copying to and from web01: scp, sftp and rsync.
import { parseArgs } from '../core/args';
import {
  attach,
  dirNode,
  get,
  linkNode,
  parts,
  realPath,
  writable,
  write,
} from '../core/filesystem';
import { can, currentUser, isRoot } from '../core/permissions';
import { serverView, SERVER } from '../core/remote';
import { warn } from '../core/report';
import type { Cmd, Node, State } from '../core/types';
import { fileCommands } from './files';
import { ownershipCommands } from './ownership';
import { connect, resolveTarget } from './ssh';

/** A path on one machine: the local lab or the server. */
type Place = { machine: State; path: string; remote?: string };

const REMOTE = /^((?:[^@/:]+@)?[\w.-]+):(.*)$/;
const base = (path: string) => path.replace(/\/+$/, '').split('/').pop() || '/';
const join = (dir: string, name: string) => `${dir.replace(/\/+$/, '')}/${name}`;

const find = (s: State, path: string, follow = true): Node | undefined => {
  try {
    return get(s, path, follow);
  } catch {
    return undefined;
  }
};

/** Split "[user@]host:path" arguments from local ones. */
function place(s: State, argument: string): Place {
  const match = REMOTE.exec(argument);
  if (!match) return { machine: s, path: argument };
  // A relative remote path starts in the home directory on the server.
  return { machine: serverView(s), path: match[2] || '.', remote: match[1] };
}

/** Check that at most one side is remote, and log in to it. */
function login(s: State, places: Place[], given: { identity?: string; port?: string } = {}) {
  const remote = places.find((p) => p.remote);
  if (remote) s.stderr = (s.stderr ?? '') + connect(s, resolveTarget(s, remote.remote!, given));
}

function makeDirectory(to: State, path: string) {
  const { dir, name } = writable(to, path);
  return attach(to, dir, name, dirNode(currentUser(to), 0o755));
}

function copyFile(source: Node, from: State, to: State, path: string, preserve: boolean) {
  if (!can(from, source, 4)) throw 'Permission denied';
  const existed = Boolean(find(to, path));
  write(to, path, source.data);
  const copy = get(to, path);
  const mine = isRoot(to) || copy.owner === currentUser(to);
  if (preserve && mine) {
    copy.mode = source.mode & 0o777;
    copy.mtime = source.mtime;
  } else if (!existed) copy.mode = source.mode & 0o755;
}

// ------------------------------------------------------------------ scp

const scp: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 'rpq', 'Pi');
  if (files.length < 2) throw 'usage: scp [-r] [-p] [-P PORT] [-i KEY] SOURCE... DEST';
  const places = files.map((f) => place(s, f));
  const to = places.pop()!;
  if (places.some((p) => Boolean(p.remote) === Boolean(to.remote)))
    throw 'one side must be [user@]host:path';
  login(s, [...places, to], { identity: o.i, port: o.P });
  const intoDirectory = Boolean(find(to.machine, to.path)?.dir);
  if (places.length > 1 && !intoDirectory) throw `${to.path}: Not a directory`;

  const copy = (source: Node, from: State, path: string) => {
    if (!source.dir) return copyFile(source, from, to.machine, path, 'p' in o);
    if (!find(to.machine, path)) makeDirectory(to.machine, path);
    if (!can(from, source, 4)) throw 'Permission denied';
    for (const [name, child] of Object.entries(source.kids).sort())
      copy(child, from, join(path, name));
  };
  for (const from of places)
    try {
      const source = get(from.machine, from.path);
      if (source.dir && !('r' in o)) throw 'not a regular file';
      copy(source, from.machine, intoDirectory ? join(to.path, base(from.path)) : to.path);
    } catch (e) {
      warn(s, `${from.path}: ${e}`);
    }
  return '';
};

// ------------------------------------------------------------------ rsync

const RSYNC_USAGE = 'usage: rsync [-a] [-r] [-v] [-n] [-z] [--delete] SOURCE... DEST';

const rsync: Cmd = (s, args) => {
  const flags = new Set<string>();
  const files: string[] = [];
  const long: Record<string, string> = {
    '--archive': 'a',
    '--verbose': 'v',
    '--dry-run': 'n',
    '--delete': 'D',
  };
  for (const arg of args)
    if (Object.hasOwn(long, arg)) flags.add(long[arg]);
    else if (arg.startsWith('-') && arg.length > 1)
      for (const c of arg.slice(1)) {
        if (!'arvnzh'.includes(c)) throw `unsupported option -${c}`;
        flags.add(c);
      }
    else files.push(arg);
  if (files.length < 2) throw RSYNC_USAGE;
  const places = files.map((f) => place(s, f));
  const to = places.pop()!;
  if (to.remote && places.some((p) => p.remote))
    throw 'The source and destination cannot both be remote.';
  login(s, [...places, to]);

  const archive = flags.has('a');
  const recursive = archive || flags.has('r');
  const dry = flags.has('n');
  const listed: string[] = [];
  let total = 0;

  const sendFile = (source: Node, from: State, path: string, shown: string) => {
    total += new TextEncoder().encode(source.data).length;
    const old = find(to.machine, path);
    const same =
      old &&
      !old.dir &&
      old.data === source.data &&
      (!archive || old.mode === (source.mode & 0o777));
    if (same) return;
    listed.push(shown);
    if (!dry) copyFile(source, from, to.machine, path, archive);
  };

  const sendDirectory = (source: Node, from: State, path: string, shown: string) => {
    if (!can(from, source, 4) || !can(from, source, 1)) throw `${shown}: Permission denied`;
    let existing = find(to.machine, path);
    if (existing && !existing.dir) throw `${path}: Not a directory`;
    if (!existing) {
      listed.push(shown || './');
      if (!dry) existing = makeDirectory(to.machine, path);
    }
    // --delete makes the destination match, removing what the source does not have.
    if (flags.has('D') && existing)
      for (const name of Object.keys(existing.kids).sort()) {
        if (Object.hasOwn(source.kids, name)) continue;
        listed.push(`deleting ${shown}${name}${existing.kids[name].dir ? '/' : ''}`);
        if (dry) continue;
        if (!can(to.machine, existing, 2)) throw `${shown}${name}: Permission denied`;
        delete existing.kids[name];
      }
    for (const [name, child] of Object.entries(source.kids).sort()) {
      const target = join(path, name);
      if (child.dir) sendDirectory(child, from, target, `${shown}${name}/`);
      else if (child.link === undefined) sendFile(child, from, target, `${shown}${name}`);
      else if (!archive) listed.push(`skipping non-regular file "${shown}${name}"`);
      else if (!find(to.machine, target, false)) {
        listed.push(`${shown}${name} -> ${child.link}`);
        if (dry) continue;
        const { dir, name: entry } = writable(to.machine, target);
        attach(to.machine, dir, entry, linkNode(child.link, currentUser(to.machine)));
      }
    }
  };

  for (const from of places)
    try {
      const source = get(from.machine, from.path);
      // A trailing slash means "the contents of", without one the directory itself is sent.
      const contents = from.path.endsWith('/') || from.path === '.';
      const name = base(from.path);
      if (source.dir) {
        if (!recursive) {
          listed.push(`skipping directory ${name}`);
          continue;
        }
        if (contents) sendDirectory(source, from.machine, to.path, '');
        else {
          if (!find(to.machine, to.path) && !dry) makeDirectory(to.machine, to.path);
          sendDirectory(source, from.machine, join(to.path, name), `${name}/`);
        }
      } else {
        const into = to.path.endsWith('/') || find(to.machine, to.path)?.dir;
        sendFile(source, from.machine, into ? join(to.path, name) : to.path, name);
      }
    } catch (e) {
      warn(s, `${from.path}: ${e}`, 23);
    }

  if (!flags.has('v')) return '';
  const direction = places.some((p) => p.remote) ? 'receiving' : 'sending';
  return (
    `${direction} incremental file list\n${listed.map((l) => `${l}\n`).join('')}\n` +
    `total size is ${total}${dry ? ' (DRY RUN)' : ''}\n`
  );
};

// ------------------------------------------------------------------ sftp

const sftp: Cmd = (s, args, stdin) => {
  const { o, files } = parseArgs(args, '', 'biP');
  if (files.length !== 1) throw 'usage: sftp [-b FILE] [-i KEY] [-P PORT] [USER@]HOST';
  s.stderr =
    (s.stderr ?? '') + connect(s, resolveTarget(s, files[0], { identity: o.i, port: o.P }));
  const batch = o.b !== undefined;
  const script = batch && o.b !== '-' ? get(s, o.b).data : stdin;
  if (!script.trim())
    return `Connected to ${SERVER.name}.\nThe simulator has no sftp prompt. Give the commands through a pipe: echo ls | sftp ${files[0]}\n`;

  const server = serverView(s);
  // lcd only affects this session.
  const local: State = { ...s, cwd: [...s.cwd], errors: undefined };
  const pwd = (machine: State) => `/${machine.cwd.join('/')}`;
  const change = (machine: State, path = '~') => {
    const real = realPath(machine, parts(machine, path));
    if (!get(machine, real).dir) throw `${path}: Not a directory`;
    machine.cwd = real;
  };
  const transfer = (from: State, source: string, to: State, target = '.') => {
    const node = get(from, source);
    if (node.dir) throw `${source}: not a regular file`;
    const path = find(to, target)?.dir ? join(target, base(source)) : target;
    copyFile(node, from, to, path, false);
  };
  /** Run one of the ordinary file commands on a machine and surface its errors. */
  const run = (command: Cmd, machine: State, words: string[]) => {
    machine.errors = undefined;
    const output = command(machine, words, '');
    const errors = machine.errors as string[] | undefined;
    machine.errors = undefined;
    if (errors) throw errors.join('; ');
    return output;
  };

  const actions: Record<string, (words: string[]) => string> = {
    pwd: () => `Remote working directory: ${pwd(server)}\n`,
    lpwd: () => `Local working directory: ${pwd(local)}\n`,
    cd: ([path]) => (change(server, path), ''),
    lcd: ([path]) => (change(local, path), ''),
    ls: (words) => run(fileCommands.ls, server, words),
    lls: (words) => run(fileCommands.ls, local, words),
    mkdir: (words) => run(fileCommands.mkdir, server, words),
    rmdir: (words) => run(fileCommands.rmdir, server, words),
    rm: (words) => run(fileCommands.rm, server, words),
    rename: (words) => run(fileCommands.mv, server, words),
    chmod: (words) => run(ownershipCommands.chmod, server, words),
    get: ([source, target]) => {
      transfer(server, source, local, target);
      return `Fetching ${source}\n`;
    },
    put: ([source, target]) => {
      transfer(local, source, server, target);
      return `Uploading ${source}\n`;
    },
  };

  let output = '';
  for (const line of script.split('\n')) {
    const [typed, ...words] = line.trim().split(/\s+/);
    if (!typed || typed.startsWith('#')) continue;
    if (batch) output += `sftp> ${line.trim()}\n`;
    // In a batch file a leading - means "carry on if this one fails".
    const optional = typed.startsWith('-');
    const name = optional ? typed.slice(1) : typed;
    if (['bye', 'exit', 'quit'].includes(name)) break;
    try {
      if (!Object.hasOwn(actions, name)) throw 'Invalid command.';
      output += actions[name](words);
    } catch (e) {
      warn(s, String(e));
      // A batch file stops at the first failure, so later steps cannot do damage.
      if (batch && !optional) break;
    }
  }
  return output;
};

export const transferCommands: Record<string, Cmd> = { scp, rsync, sftp };
