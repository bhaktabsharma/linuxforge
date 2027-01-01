// ssh, ssh-copy-id, ssh-keygen and sshd. Connections go to web01, a simulated server.
import { parseArgs } from '../core/args';
import { globToRegExp } from '../core/expand';
import { attach, dirNode, get, read, write } from '../core/filesystem';
import { homeOf } from '../core/login';
import { asRoot, currentUser, isRoot } from '../core/permissions';
import { isServer, SERVER, serverView } from '../core/remote';
import type { Cmd, State } from '../core/types';
import { startProcess } from './jobs';
import { sockets } from './network';

const rules: Record<string, RegExp> = {
  Port: /^\d+$/,
  PermitRootLogin: /^(yes|no|prohibit-password)$/,
  PasswordAuthentication: /^(yes|no)$/,
  PubkeyAuthentication: /^(yes|no)$/,
  X11Forwarding: /^(yes|no)$/,
  MaxAuthTries: /^\d+$/,
  AllowUsers: /\S/,
  AllowAgentForwarding: /^(yes|no)$/,
  AllowTcpForwarding: /^(yes|no)$/,
  ClientAliveInterval: /^\d+$/,
};
export function checkSshd(text: string) {
  for (const [i, raw] of text.split('\n').entries()) {
    const l = raw.trim();
    if (!l || l[0] === '#') continue;
    const [k, ...v] = l.split(/\s+/);
    if (!Object.hasOwn(rules, k)) return `line ${i + 1}: Bad configuration option: ${k}`;
    if (!rules[k].test(v.join(' '))) return `line ${i + 1}: unsupported value for ${k}`;
  }
  return '';
}

const has = (s: State, path: string) => {
  try {
    get(s, path);
    return true;
  } catch {
    return false;
  }
};

// ------------------------------------------------------------------ client configuration

const OPTIONS = new Set(
  (
    'hostname user port identityfile forwardagent localforward remoteforward proxyjump ' +
    'serveraliveinterval stricthostkeychecking addkeystoagent identitiesonly'
  ).split(' ')
);

/** Settings for one destination. The first value found for a setting wins. */
function readConfig(s: State, alias: string) {
  const path = `${homeOf(s)}/.ssh/config`;
  const settings: Record<string, string> = {};
  const forwards: string[] = [];
  if (!has(s, path)) return { settings, forwards };
  if (get(s, path).mode & 0o022) throw `Bad owner or permissions on ${path}`;
  let applies = true;
  for (const [i, raw] of read(s, path).split('\n').entries()) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const match = /^(\w+)(?:\s*=\s*|\s+)(.+)$/.exec(line);
    if (!match) throw `${path} line ${i + 1}: missing argument`;
    const key = match[1].toLowerCase();
    const value = match[2].replace(/^"(.*)"$/, '$1');
    if (key === 'host') applies = value.split(/\s+/).some((p) => globToRegExp(p).test(alias));
    else if (!OPTIONS.has(key)) throw `${path}: line ${i + 1}: Bad configuration option: ${key}`;
    else if (!applies) continue;
    else if (key === 'localforward') forwards.push(value.replace(/\s+/, ':'));
    else settings[key] ??= value;
  }
  return { settings, forwards };
}

export type Target = {
  host: string;
  user: string;
  port: number;
  identity: string;
  forwardAgent: boolean;
  forwards: string[];
};

/** Work out where [user@]name really leads, as ssh does before connecting. */
export function resolveTarget(
  s: State,
  destination: string,
  given: { identity?: string; port?: string; user?: string } = {}
): Target {
  const cut = destination.lastIndexOf('@');
  const alias = destination.slice(cut + 1);
  if (!alias) throw 'usage: give a host, such as student@web01';
  const { settings, forwards } = readConfig(s, alias);
  const home = homeOf(s);
  const fallback = ['id_ed25519', 'id_rsa']
    .map((name) => `${home}/.ssh/${name}`)
    .find((path) => has(s, path));
  return {
    host: settings.hostname ?? alias,
    user: cut > 0 ? destination.slice(0, cut) : (given.user ?? settings.user ?? currentUser(s)),
    port: Number(given.port ?? settings.port ?? 22),
    identity:
      given.identity ??
      settings.identityfile?.replace(/^~(?=\/)/, home) ??
      fallback ??
      `${home}/.ssh/id_ed25519`,
    forwardAgent: settings.forwardagent === 'yes',
    forwards,
  };
}

// ------------------------------------------------------------------ connecting

/** Does the server accept this public key? sshd ignores keys others could have changed. */
function accepted(s: State, publicKey: string) {
  const server = serverView(s);
  return asRoot(server, () => {
    try {
      const paths = ['/home/student', '/home/student/.ssh', '/home/student/.ssh/authorized_keys'];
      if (paths.some((p) => get(server, p).mode & 0o022)) return false;
      return read(server, paths[2]).split('\n').includes(publicKey.trim());
    } catch {
      return false;
    }
  });
}

function localDirectory(s: State) {
  get(s, homeOf(s)).kids['.ssh'] ??= { ...dirNode(currentUser(s), 0o700), mtime: Date.now() };
}

function reachable(target: Target) {
  if (!isServer(target.host))
    throw `Could not resolve hostname ${target.host}: Name or service not known`;
  if (target.port !== 22)
    throw `connect to host ${target.host} port ${target.port}: Connection refused`;
}

/** Check the key and record the host. Returns the notice ssh prints on first contact. */
export function connect(s: State, target: Target): string {
  reachable(target);
  const denied = `${target.user}@${target.host}: Permission denied (publickey).`;
  if (target.user !== SERVER.user) throw denied;
  const key = target.identity;
  if (!has(s, key)) throw denied;
  if (get(s, key).mode & 0o077)
    throw 'WARNING: UNPROTECTED PRIVATE KEY FILE! Permission denied (publickey).';
  if (!has(s, `${key}.pub`) || !accepted(s, read(s, `${key}.pub`))) throw denied;
  localDirectory(s);
  const known = `${homeOf(s)}/.ssh/known_hosts`;
  if (has(s, known) && read(s, known).includes(target.host)) return '';
  write(s, known, `${target.host} ssh-ed25519 SIMULATEDHOSTKEY\n`, true);
  return `Warning: Permanently added '${target.host}' to the list of known hosts.\n`;
}

/** Start a background process that forwards a local port through the server. */
function openTunnel(s: State, forward: string, destination: string) {
  const match = /^(?:(?:localhost|127\.0\.0\.1):)?(\d+):([\w.-]+):(\d+)$/.exec(forward);
  if (!match) throw `Bad local forwarding specification '${forward}'`;
  const [, port, host, hostPort] = match;
  if (Number(port) < 1024 && !isRoot(s)) throw 'Privileged ports can only be forwarded by root.';
  if (sockets(s).some((k) => !k.peer && k.local.endsWith(`:${port}`)))
    throw `bind [127.0.0.1]:${port}: Address already in use`;
  startProcess(s, `ssh -f -N -L ${port}:${host}:${hostPort} ${destination}`);
}

const USAGE = 'usage: ssh [-AfGN] [-i KEY] [-l USER] [-p PORT] [-L PORT:HOST:PORT] HOST [COMMAND]';

const ssh: Cmd = (s, args) => {
  const given: { identity?: string; port?: string; user?: string } = {};
  const forwards: string[] = [];
  const flags = new Set<string>();
  let i = 0;
  // Options come before the host; everything after it is the remote command.
  for (; args[i]?.startsWith('-'); i++) {
    const letter = args[i][1];
    if (letter && 'ipLl'.includes(letter)) {
      const value = args[i].slice(2) || args[++i] || '';
      if (letter === 'i') given.identity = value;
      else if (letter === 'p') given.port = value;
      else if (letter === 'l') given.user = value;
      else forwards.push(value);
    } else
      for (const c of args[i].slice(1)) {
        if (!'AfGN'.includes(c)) throw `unsupported option -${c}`;
        flags.add(c);
      }
  }
  const destination = args[i];
  if (!destination) throw USAGE;
  const target = resolveTarget(s, destination, given);
  forwards.push(...target.forwards);

  if (flags.has('G'))
    return [
      `user ${target.user}`,
      `hostname ${target.host}`,
      `port ${target.port}`,
      `identityfile ${target.identity}`,
      `forwardagent ${target.forwardAgent || flags.has('A') ? 'yes' : 'no'}`,
      ...forwards.map((f) => `localforward ${f}`),
      '',
    ].join('\n');

  const command = args.slice(i + 1).join(' ');
  const background = flags.has('f') || Boolean(s.background);
  if (flags.has('N') && !background)
    throw 'this simulator cannot hold a session open: add -f to keep the tunnel in the background';
  const notice = connect(s, target);
  s.stderr = (s.stderr ?? '') + notice;
  if (background && forwards.length) for (const f of forwards) openTunnel(s, f, destination);
  if (flags.has('N')) return '';
  if (command) {
    // The shell runs this line on the server once ssh has connected.
    s.remoteLine = command;
    return '';
  }
  return `Connected to ${SERVER.name} as ${target.user} (simulated session closed).\n`;
};

const keygen: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, '', 'tfNC');
  const type = o.t ?? 'ed25519';
  if (files.length || !['ed25519', 'rsa'].includes(type))
    throw 'supported: ssh-keygen [-t ed25519|rsa] [-f FILE]';
  localDirectory(s);
  const path = o.f ?? `${homeOf(s)}/.ssh/id_${type}`;
  if (has(s, path)) throw `${path} already exists`;
  const id = Math.random().toString(36).slice(2, 12);
  write(s, path, `SIMULATED PRIVATE KEY ${id}\n`);
  get(s, path).mode = 0o600;
  write(s, `${path}.pub`, `ssh-${type} SIMULATED${id} student@forge\n`);
  get(s, `${path}.pub`).mode = 0o644;
  return `Simulated key pair saved: ${path} and ${path}.pub\n`;
};

const copyId: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, '', 'ip');
  if (files.length !== 1) throw 'usage: ssh-copy-id [-i PUB] [-p PORT] [USER@]HOST';
  const target = resolveTarget(s, files[0], { port: o.p });
  reachable(target);
  if (target.user !== SERVER.user) throw `${target.user}@${target.host}: Permission denied.`;
  const path = o.i ?? `${target.identity}.pub`;
  const key = read(s, path.endsWith('.pub') ? path : `${path}.pub`).trim();

  // The real tool asks for your password here; the simulator skips that step.
  const server = serverView(s);
  const home = get(server, '/home/student');
  const directory = home.kids['.ssh'] ?? attach(server, home, '.ssh', dirNode(SERVER.user, 0o700));
  const file = '/home/student/.ssh/authorized_keys';
  const existing = directory.kids.authorized_keys?.data ?? '';
  if (existing.split('\n').includes(key))
    return 'All keys were skipped because they already exist on the remote system.\n';
  write(server, file, `${key}\n`, true);
  if (!existing) get(server, file).mode = 0o600;
  return 'Number of key(s) added: 1 (simulated, no password asked)\n';
};

export const sshCommands: Record<string, Cmd> = {
  'ssh-keygen': keygen,
  'ssh-copy-id': copyId,
  ssh,
  sshd: (s, a) => {
    if (a[0] !== '-t') throw 'supported: sshd -t';
    if (!isRoot(s)) throw 'Permission denied';
    const bad = checkSshd(read(s, '/etc/ssh/sshd_config'));
    if (bad) throw `/etc/ssh/sshd_config ${bad}`;
    return '';
  },
};
