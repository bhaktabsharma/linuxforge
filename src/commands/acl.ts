// POSIX access control lists (getfacl, setfacl) and file capabilities (getcap, setcap).
import { parseArgs } from '../core/args';
import { get, parts, walk } from '../core/filesystem';
import { account } from '../core/login';
import { currentUser, isRoot } from '../core/permissions';
import { each, warn } from '../core/report';
import type { Acl, Cmd, DefaultAcl, Node, State } from '../core/types';

const rwx = (bits: number) => ['r', 'w', 'x'].map((c, i) => (bits & (4 >> i) ? c : '-')).join('');

const groupExists = (s: State, name: string) =>
  (s.root.kids.etc?.kids.group?.data ?? '').split('\n').some((l) => l.split(':')[0] === name);

// ------------------------------------------------------------------ getfacl

/** One entry, noting when the mask allows less than the entry says. */
function entry(tag: string, name: string, bits: number, mask?: number) {
  const line = `${tag}:${name}:${rwx(bits)}`;
  return mask === undefined || (bits & mask) === bits
    ? line
    : `${line}\t\t\t#effective:${rwx(bits & mask)}`;
}

function aclLines(user: number, acl: Acl, mask: number | undefined, other: number) {
  const named = (tag: string, list: Record<string, number>) =>
    Object.keys(list)
      .sort()
      .map((name) => entry(tag, name, list[name], mask));
  return [
    entry('user', '', user),
    ...named('user', acl.users),
    entry('group', '', acl.group, mask),
    ...named('group', acl.groups),
    ...(mask === undefined ? [] : [entry('mask', '', mask)]),
    entry('other', '', other),
  ];
}

function describe(node: Node, shown: string) {
  const access = node.acl ?? { group: (node.mode >> 3) & 7, users: {}, groups: {} };
  const mask = node.acl ? (node.mode >> 3) & 7 : undefined;
  const lines = [
    `# file: ${shown}`,
    `# owner: ${node.owner}`,
    `# group: ${node.group ?? node.owner}`,
    ...aclLines((node.mode >> 6) & 7, access, mask, node.mode & 7),
  ];
  const d = node.defaultAcl;
  if (d) lines.push(...aclLines(d.user, d, d.mask, d.other).map((line) => `default:${line}`));
  return `${lines.join('\n')}\n\n`;
}

const getfacl: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 'R');
  if (!files.length) throw 'usage: getfacl [-R] FILE...';
  if (files.some((f) => f.startsWith('/')))
    warn(s, "Removing leading '/' from absolute path names", 0);
  let output = '';
  each(s, files, (file) => {
    const node = get(s, file);
    const shown = file.replace(/^\/+/, '');
    if ('R' in o)
      walk(
        s,
        node,
        file,
        (path, _, found) => (output += describe(found, path.replace(/^\/+/, ''))),
        (path) => warn(s, `${path}: Permission denied`)
      );
    else output += describe(node, shown);
  });
  return output;
};

// ------------------------------------------------------------------ setfacl

type Change = {
  isDefault: boolean;
  tag: 'user' | 'group' | 'mask' | 'other';
  name: string;
  bits: number | undefined;
};

const TAGS: Record<string, Change['tag']> = {
  u: 'user',
  user: 'user',
  g: 'group',
  group: 'group',
  m: 'mask',
  mask: 'mask',
  o: 'other',
  other: 'other',
};

function permissions(text: string) {
  if (/^[0-7]$/.test(text)) return Number(text);
  if (!/^[rwx-]+$/.test(text)) throw `invalid permissions: '${text}'`;
  return [...'rwx'].reduce((bits, c, i) => bits | (text.includes(c) ? 4 >> i : 0), 0);
}

/** Parse entries such as u:asha:rw,d:g:ops:r, or u:asha when removing. */
function parseSpec(s: State, spec: string, removing: boolean, allDefault: boolean): Change[] {
  return spec.split(',').map((text) => {
    const fields = text.split(':');
    const isDefault = allDefault || fields[0] === 'd' || fields[0] === 'default';
    if (fields[0] === 'd' || fields[0] === 'default') fields.shift();
    const tag = TAGS[fields[0]];
    // mask and other may be written m:rw or m::rw.
    if (tag && (tag === 'mask' || tag === 'other') && fields.length === 2 && !removing)
      fields.splice(1, 0, '');
    const [, name = '', perms] = fields;
    if (!tag || (removing ? perms !== undefined : perms === undefined || fields.length !== 3))
      throw `invalid argument: '${text}'`;
    if (name && tag === 'user' && !account(s, name))
      throw `invalid argument: unknown user '${name}'`;
    if (name && tag === 'group' && !groupExists(s, name))
      throw `invalid argument: unknown group '${name}'`;
    return { isDefault, tag, name, bits: removing ? undefined : permissions(perms) };
  });
}

type Full = DefaultAcl;

/** Apply changes to a complete list and work out the mask. */
function apply(list: Full, changes: Change[]): Full {
  let explicit: number | undefined;
  for (const { tag, name, bits } of changes) {
    if (tag === 'mask') explicit = bits;
    else if (name) {
      const names = tag === 'user' ? list.users : list.groups;
      if (bits === undefined) delete names[name];
      else names[name] = bits;
    } else if (bits === undefined) throw 'only named entries can be removed';
    else if (tag === 'user') list.user = bits;
    else if (tag === 'group') list.group = bits;
    else list.other = bits;
  }
  const named = [...Object.values(list.users), ...Object.values(list.groups)];
  const needsMask = named.length > 0 || explicit !== undefined || list.mask !== undefined;
  list.mask = explicit ?? (needsMask ? named.reduce((a, b) => a | b, list.group) : undefined);
  return list;
}

const accessList = (node: Node): Full => ({
  user: (node.mode >> 6) & 7,
  group: node.acl?.group ?? (node.mode >> 3) & 7,
  other: node.mode & 7,
  mask: node.acl ? (node.mode >> 3) & 7 : undefined,
  users: { ...node.acl?.users },
  groups: { ...node.acl?.groups },
});

function storeAccess(node: Node, list: Full) {
  const groupBits = list.mask ?? list.group;
  node.mode = (node.mode & 0o7000) | (list.user << 6) | (groupBits << 3) | list.other;
  if (list.mask === undefined) delete node.acl;
  else node.acl = { group: list.group, users: list.users, groups: list.groups };
}

const setfacl: Cmd = (s, args) => {
  const flags = new Set<string>();
  const changes: { spec: string; removing: boolean }[] = [];
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg[0] !== '-' || arg.length < 2) files.push(arg);
    else
      for (let j = 1; j < arg.length; j++) {
        const c = arg[j];
        if (c === 'm' || c === 'x') {
          changes.push({ spec: arg.slice(j + 1) || args[++i] || '', removing: c === 'x' });
          break;
        }
        if (!'Rdbk'.includes(c)) throw `unsupported option -${c}`;
        flags.add(c);
      }
  }
  if (!files.length || (!changes.length && !flags.has('b') && !flags.has('k')))
    throw 'usage: setfacl [-R] [-d] [-m SPEC] [-x SPEC] [-b] [-k] FILE...';
  const parsed = changes.flatMap((c) => parseSpec(s, c.spec, c.removing, flags.has('d')));

  const change = (node: Node, path: string, recursing: boolean) => {
    if (!isRoot(s) && node.owner !== currentUser(s)) throw `${path}: Operation not permitted`;
    if (flags.has('b')) {
      if (node.acl) node.mode = (node.mode & ~0o070) | (node.acl.group << 3);
      delete node.acl;
      delete node.defaultAcl;
    }
    if (flags.has('k')) delete node.defaultAcl;
    const access = parsed.filter((c) => !c.isDefault);
    if (access.length) storeAccess(node, apply(accessList(node), access));
    const defaults = parsed.filter((c) => c.isDefault);
    if (!defaults.length) return;
    if (!node.dir) {
      if (recursing) return;
      throw `${path}: only directories can have default ACLs`;
    }
    const base = node.defaultAcl ?? { ...accessList(node), mask: undefined, users: {}, groups: {} };
    node.defaultAcl = apply(structuredClone(base), defaults);
  };

  return each(s, files, (file) => {
    const node = get(s, file);
    if (flags.has('R'))
      walk(s, node, file, (path, _, found) => {
        if (found.link === undefined) change(found, path, true);
      });
    else change(node, file, false);
  });
};

// ------------------------------------------------------------------ capabilities

const CAPABILITIES = new Set(
  (
    'audit_control audit_write chown dac_override dac_read_search fowner fsetid ipc_lock kill ' +
    'mknod net_admin net_bind_service net_broadcast net_raw setfcap setgid setpcap setuid ' +
    'sys_admin sys_boot sys_chroot sys_module sys_nice sys_ptrace sys_rawio sys_resource sys_time'
  )
    .split(' ')
    .map((name) => `cap_${name}`)
);

const getcap: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 'r');
  if (!files.length) throw 'usage: getcap [-r] PATH...';
  let output = '';
  const show = (path: string, node: Node) => {
    if (node.caps) output += `${path} ${node.caps}\n`;
  };
  each(s, files, (file) => {
    const node = get(s, file);
    if ('r' in o)
      walk(
        s,
        node,
        `/${parts(s, file).join('/')}`,
        (path, _, found) => show(path, found),
        (path) => warn(s, `${path}: Permission denied`)
      );
    else show(file, node);
  });
  return output;
};

const setcap: Cmd = (s, [spec, ...files]) => {
  if (!spec || !files.length) throw 'usage: setcap CAPABILITIES FILE, or setcap -r FILE';
  if (!isRoot(s)) throw 'unable to set CAP_SETFCAP effective capability: Operation not permitted';
  let caps = '';
  if (spec !== '-r') {
    const match = /^([a-z_,]+)[+=]([eip]+)$/.exec(spec.toLowerCase());
    const names = match?.[1].split(',');
    if (!match || !names!.every((n) => CAPABILITIES.has(n))) throw `invalid argument '${spec}'`;
    caps = `${names!.sort().join(',')}=${['e', 'i', 'p'].filter((f) => match[2].includes(f)).join('')}`;
  }
  return each(s, files, (file) => {
    const node = get(s, file);
    if (node.dir || node.link !== undefined) throw 'can only set capabilities on a regular file';
    if (caps) node.caps = caps;
    else if (node.caps) delete node.caps;
    else throw 'no capability set to remove';
  });
};

export const aclCommands: Record<string, Cmd> = { getfacl, setfacl, getcap, setcap };
