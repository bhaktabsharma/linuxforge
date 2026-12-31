// Simulated SSH: keys, key login to web01 and server configuration checks.
import { homeOf } from '../core/login';
import { parseArgs } from '../core/args';
import { dirNode, get, read, write } from '../core/filesystem';
import { currentUser, isRoot } from '../core/permissions';
import type { Cmd, State } from '../core/types';
const rules: Record<string, RegExp> = {
  Port: /^\d+$/,
  PermitRootLogin: /^(yes|no|prohibit-password)$/,
  PasswordAuthentication: /^(yes|no)$/,
  PubkeyAuthentication: /^(yes|no)$/,
  X11Forwarding: /^(yes|no)$/,
  MaxAuthTries: /^\d+$/,
  AllowUsers: /\S/,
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
function build(): Record<string, Cmd> {
  const has = (s: State, p: string) => {
    try {
      get(s, p);
      return true;
    } catch {
      return false;
    }
  };
  const dir = (s: State) => {
    get(s, homeOf(s)).kids['.ssh'] ??= { ...dirNode(currentUser(s), 0o700), mtime: Date.now() };
  };
  const target = (t = '') => {
    const [user, host] = t.split('@');
    if (!user || !host) throw 'use the form user@host';
    if (host !== 'web01') throw `Could not resolve hostname ${host}`;
    if (user !== 'student') throw 'Permission denied (publickey).';
  };
  return {
    'ssh-keygen': (s, a) => {
      const { o, files } = parseArgs(a, '', 'tfNC'),
        type = o.t ?? 'ed25519';
      if (files.length || !['ed25519', 'rsa'].includes(type))
        throw 'supported: ssh-keygen [-t ed25519|rsa] [-f FILE]';
      dir(s);
      const path = o.f ?? `${homeOf(s)}/.ssh/id_${type}`;
      if (has(s, path)) throw `${path} already exists`;
      const id = Math.random().toString(36).slice(2, 12);
      write(s, path, `SIMULATED PRIVATE KEY ${id}\n`);
      get(s, path).mode = 0o600;
      write(s, path + '.pub', `ssh-${type} SIMULATED${id} student@forge\n`);
      get(s, path + '.pub').mode = 0o644;
      return `Simulated key pair saved: ${path} and ${path}.pub\n`;
    },
    'ssh-copy-id': (s, a) => {
      const {
        o,
        files: [t],
      } = parseArgs(a, '', 'i');
      target(t);
      const pub = read(s, o.i ?? `${homeOf(s)}/.ssh/id_ed25519.pub`);
      s.remoteKeys = [...new Set([...(s.remoteKeys ?? []), pub])];
      return 'Number of key(s) added: 1 (simulated, no password asked)\n';
    },
    ssh: (s, a) => {
      const {
        o,
        files: [t],
      } = parseArgs(a, '', 'i');
      target(t);
      const key = o.i ?? `${homeOf(s)}/.ssh/id_ed25519`;
      if (!has(s, key)) throw 'Permission denied (publickey).';
      if (get(s, key).mode & 0o077)
        throw 'WARNING: UNPROTECTED PRIVATE KEY FILE! Permission denied (publickey).';
      if (!has(s, key + '.pub') || !s.remoteKeys?.includes(read(s, key + '.pub')))
        throw 'Permission denied (publickey).';
      dir(s);
      const known = `${homeOf(s)}/.ssh/known_hosts`;
      let out = '';
      if (!has(s, known) || !read(s, known).includes('web01')) {
        write(s, known, 'web01 ssh-ed25519 SIMULATEDHOSTKEY\n', true);
        out = "Warning: Permanently added 'web01' to the list of known hosts.\n";
      }
      return out + 'Connected to web01 as student (simulated session closed).\n';
    },
    sshd: (s, a) => {
      if (a[0] !== '-t') throw 'supported: sshd -t';
      if (!isRoot(s)) throw 'Permission denied';
      const bad = checkSshd(read(s, '/etc/ssh/sshd_config'));
      if (bad) throw `/etc/ssh/sshd_config ${bad}`;
      return '';
    },
  };
}

export const sshCommands = build();
