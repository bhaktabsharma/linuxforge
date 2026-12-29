import { packageCommands } from './packages';
import { archiveCommands } from './archive';
import { sha256 } from './sha256';
import { netCommands, type Net } from './network';
import { logCommands } from './logs';
const VERSION = 14;
import { sshCommands } from './ssh';
import {
  serviceCommands,
  seedServices,
  seedJournal,
  unitFiles,
  type Svc,
  type Log,
} from './services';
import { processCommands, type Proc } from './processes';
import { userCommands } from './users';
import { textCommands } from './text';
import { docCommands } from './docs';
export type Node = {
  dir: boolean;
  mode: number;
  owner: string;
  data: string;
  kids: Record<string, Node>;
  link?: string;
  ino?: number;
  mtime?: number;
  group?: string;
};
export type State = {
  root: Node;
  cwd: string[];
  vars: Record<string, { v: string; x: boolean }>;
  history: string[];
  status: number;
  edit?: { path: string; root: boolean };
  umask?: number;
  procs?: Proc[];
  services?: Record<string, Svc>;
  journal?: Log[];
  remoteKeys?: string[];
  v?: number;
  net?: Net;
  remoteFiles?: Record<string, string>;
  exit?: number;
  pkgs?: Record<string, string>;
  dnfLog?: string[];
};
let elevated = false;
const who = () => (elevated ? 'root' : 'student');
const builtins = [
    'cd',
    'echo',
    'export',
    'history',
    'pwd',
    'type',
    'help',
    'true',
    'false',
    'command',
    'umask',
  ],
  shellOnly = ['umask', 'command', 'cd', 'export', 'history', 'type', 'help'];
const val = (v: State['vars'], n: string) => (Object.hasOwn(v, n) ? v[n].v : '');
const HOME = ['home', 'student'];
const d = (owner = 'root', mode = 0o755, kids: Record<string, Node> = {}): Node => ({
  dir: true,
  mode,
  owner,
  data: '',
  kids,
});
const f = (data = '', owner = 'student', mode = 0o644): Node => ({
  dir: false,
  mode,
  owner,
  data,
  kids: {},
});
export const initial = (): State => ({
  v: VERSION,
  services: seedServices(),
  journal: seedJournal(),
  cwd: [...HOME],
  history: [],
  status: 0,
  vars: Object.fromEntries(
    Object.entries({
      HOME: '/home/student',
      USER: 'student',
      SHELL: '/bin/bash',
      PATH: '/usr/local/bin:/usr/bin',
    }).map(([k, v]) => [k, { v, x: true }])
  ),
  root: d('root', 0o755, {
    home: d('root', 0o755, {
      student: d('student', 0o755, {
        '.ssh': d('student', 0o755, { backup_key: f('SIMULATED PRIVATE KEY\n', 'student', 0o644) }),
      }),
    }),
    usr: d('root', 0o755, {
      bin: d('root', 0o755, {
        passwd: f('', 'root', 0o4755),
        ls: f('ELF coreutils ls (unexpected change)\n', 'root', 0o755),
      }),
      local: d('root', 0o755, {
        bin: d('root', 0o755, { 'backup-tool': f('#!/bin/sh\n', 'root', 0o4755) }),
      }),
    }),
    tmp: d('root', 0o1777, {
      '.x': d('student', 0o755, { kworkerd: f('#!/bin/sh\n# simulated\n', 'student', 0o755) }),
    }),
    srv: d('root', 0o755, {
      data: d('root', 0o755, {
        'customers.csv': f('id,name\n1,Asha\n2,Ravi\n', 'root'),
        'config.ini': f('mode=production\ndebug=true\n', 'root'),
        SHA256SUMS: f(
          `${sha256('id,name\n1,Asha\n2,Ravi\n')}  customers.csv\n${sha256('mode=production\ndebug=false\n')}  config.ini\n`,
          'root'
        ),
      }),
      'capture.pcap': f(
        [
          '09:21:00 IP 192.168.56.10.50111 > 203.0.113.9.4444: Flags [S]',
          '09:21:12 IP 192.168.56.10.41000 > 192.168.56.2.53: A? example.com',
          '09:22:00 IP 192.168.56.10.50112 > 203.0.113.9.4444: Flags [S]',
          '09:22:30 IP 10.0.0.5.40210 > 192.168.56.10.22: Flags [P]',
          '09:23:00 IP 192.168.56.10.50113 > 203.0.113.9.4444: Flags [S]',
        ].join('\n') + '\n',
        'root'
      ),
    }),
    etc: d('root', 0o755, {
      'yum.repos.d': d('root', 0o755, {
        'forge.repo': f('[forge]\nenabled=1\ngpgcheck=1\n', 'root'),
        'forge-extras.repo': f('[forge-extras]\nenabled=0\ngpgcheck=1\n', 'root'),
      }),
      'resolv.conf': f('nameserver 192.168.56.53\n', 'root'),
      'logrotate.conf': f('weekly\nrotate 4\ncreate\n', 'root'),
      systemd: d('root', 0o755, {
        system: d(
          'root',
          0o755,
          Object.fromEntries(unitFiles().map(([n, t]) => [n, f(t, 'root')]))
        ),
      }),
      httpd: d('root', 0o755, {
        conf: d('root', 0o755, { 'httpd.conf': f('Listne 80\n', 'root') }),
      }),
      'cron.d': d('root', 0o755, { sysupdate: f('*/5 * * * * root /tmp/.x/kworkerd\n', 'root') }),
      ssh: d('root', 0o755, {
        sshd_config: f('Port 22\nPermitRootLogin yes\nPasswordAuthentication yes\n', 'root'),
      }),
      default: d('root', 0o755, { grub: f('GRUB_TIMEOUT=5\n', 'root') }),
      'os-release': f('NAME="LinuxForge Simulator"\nID=forge\n', 'root'),
      hosts: f('127.0.0.1 localhost\n', 'root'),
      shadow: f(
        'root:!:20000::::::\nstudent:$6$simulated$hash:20440:0:99999:7:::\nbackup2:$6$simulated$hash:20440:0:99999:7:::\n',
        'root',
        0
      ),
      passwd: f(
        'root:x:0:0:root:/root:/bin/bash\nsshd:x:74:74:SSH daemon:/usr/share/empty.sshd:/sbin/nologin\nstudent:x:1000:1000:Student:/home/student:/bin/bash\nbackup2:x:0:0::/home/backup2:/bin/bash\n',
        'root'
      ),
      group: f('root:x:0:\nwheel:x:10:student\nsshd:x:74:\nstudent:x:1000:\n', 'root'),
    }),
    var: d('root', 0o755, {
      spool: d('root', 0o755, {
        cron: d('root', 0o755, {
          student: f('@reboot /tmp/.x/kworkerd\n', 'student', 0o600),
          root: f('', 'root', 0o600),
        }),
      }),
      log: d('root', 0o755, {
        messages: f('Dec 28 09:00 forge systemd[1]: Startup finished.\n', 'root', 0o600),
        audit: d('root', 0o700, {
          'audit.log': f(
            'type=USER_AUTH time=09:16 acct=backup2 res=success\ntype=USER_CMD time=09:18 acct=backup2 cmd=crontab res=success key=persist\ntype=SERVICE_START time=09:20 unit=updater res=success\n',
            'root',
            0o600
          ),
        }),
        secure: f(
          [
            '14 forge sshd[2001]: Failed password for root',
            '14 forge sshd[2002]: Failed password for backup2',
            '15 forge sshd[2003]: Failed password for backup2',
            '16 forge sshd[2004]: Accepted password for backup2',
          ]
            .map((x) => `Dec 28 09:${x} from 203.0.113.9 ssh2\n`)
            .join('') +
            'Dec 28 09:30 forge sshd[2050]: Accepted publickey for student from 10.0.0.5 ssh2\n',
          'root',
          0o600
        ),
        'auth.log': f(
          [
            'Dec 28 09:01 sshd: Accepted publickey for student from 10.0.0.5',
            'Dec 28 09:14 sshd: Failed password for root from 203.0.113.9',
            'Dec 28 09:14 sshd: Failed password for admin from 203.0.113.9',
            'Dec 28 09:15 sshd: Failed password for root from 203.0.113.9',
          ].join('\n') + '\n',
          'root'
        ),
      }),
    }),
  }),
});
// Permissions: owner bits for the owner, "other" bits for everyone else.
let mine = ['student'];
const member = (s: State) => {
  mine = [
    'student',
    ...(s.root.kids.etc?.kids.group?.data ?? '')
      .split('\n')
      .map((l) => l.split(':'))
      .filter((r) => r[3]?.split(',').includes('student'))
      .map((r) => r[0]),
  ];
};
const can = (n: Node, bit: number) =>
  elevated ||
  ((n.owner === 'student'
    ? n.mode >> 6
    : mine.includes(n.group ?? n.owner)
      ? n.mode >> 3
      : n.mode) &
    bit) !==
    0;
const born = (s: State, dir: Node, n: Node) => {
  n.mode &= ~(elevated ? 0o22 : (s.umask ?? 0o22));
  if (dir.mode & 0o2000) {
    n.group = dir.group ?? dir.owner;
    if (n.dir) n.mode |= 0o2000;
  }
  return n;
};
const sticky = (dir: Node, n: Node) => {
  if (!elevated && dir.mode & 0o1000 && n.owner !== 'student' && dir.owner !== 'student')
    throw 'Operation not permitted';
};
export function parts(s: State, p: string) {
  const out = p.startsWith('/') ? [] : p === '~' || p.startsWith('~/') ? [...HOME] : [...s.cwd];
  for (const x of p.replace(/^~/, '').split('/')) {
    if (x === '..') out.pop();
    else if (x && x !== '.') out.push(x);
  }
  return out;
}
function real(s: State, a: string[], follow: boolean, depth = 0): string[] {
  let n = s.root;
  const out: string[] = [];
  for (let i = 0; i < a.length; i++) {
    if (!n.dir) throw 'Not a directory';
    if (!can(n, 1)) throw 'Permission denied';
    if (!Object.hasOwn(n.kids, a[i])) throw 'No such file or directory';
    n = n.kids[a[i]];
    if (n.link !== undefined && (follow || i < a.length - 1)) {
      if (depth > 8) throw 'Too many levels of symbolic links';
      return real(s, [...parts({ ...s, cwd: out }, n.link), ...a.slice(i + 1)], follow, depth + 1);
    }
    out.push(a[i]);
  }
  return out;
}
export function get(s: State, p: string | string[], follow = true): Node {
  let n = s.root;
  for (const x of real(s, typeof p === 'string' ? parts(s, p) : p, follow)) n = n.kids[x];
  return n;
}
function parent(s: State, p: string) {
  const a = parts(s, p),
    name = a.pop();
  if (!name) throw 'Operation not permitted';
  const dir = get(s, a);
  if (!dir.dir) throw 'Not a directory';
  return { dir, name, full: [...a, name] };
}
function writable(s: State, p: string) {
  const r = parent(s, p);
  if (!can(r.dir, 2) || !can(r.dir, 1)) throw 'Permission denied';
  return r;
}
function write(s: State, p: string, data: string, append = false, depth = 0) {
  const a = parent(s, p);
  let n = Object.hasOwn(a.dir.kids, a.name) ? a.dir.kids[a.name] : undefined;
  if (n?.link !== undefined) {
    if (depth > 8) throw 'Too many levels of symbolic links';
    write(
      s,
      '/' + parts({ ...s, cwd: real(s, a.full.slice(0, -1), true) }, n.link).join('/'),
      data,
      append,
      depth + 1
    );
    return;
  }
  if (!n) {
    writable(s, p);
    n = a.dir.kids[a.name] = born(s, a.dir, f('', who(), 0o666));
  }
  if (n.dir) throw 'Is a directory';
  if (!can(n, 2)) throw 'Permission denied';
  n.data = append ? n.data + data : data;
  n.mtime = Date.now();
}
export const read = (s: State, p: string) => {
  const n = get(s, p);
  if (n.dir) throw 'Is a directory';
  if (!can(n, 4)) throw 'Permission denied';
  return n.data;
};
const rwx = (n: Node) => {
  const c = [6, 3, 0].map((i) =>
    ['r', 'w', 'x'].map((x, j) => ((n.mode >> i) & (4 >> j) ? x : '-'))
  );
  [0o4000, 0o2000, 0o1000].forEach((bit, i) => {
    if (n.mode & bit) {
      const ch = i < 2 ? 's' : 't';
      c[i][2] = c[i][2] === 'x' ? ch : ch.toUpperCase();
    }
  });
  return (n.dir ? 'd' : n.link !== undefined ? 'l' : '-') + c.flat().join('');
};
export type Cmd = (s: State, args: string[], stdin: string) => string;
const each = (a: string[], fn: (p: string) => void) => {
  if (!a.length) throw 'missing operand';
  for (const p of a)
    try {
      fn(p);
    } catch (e) {
      throw `${p}: ${e}`;
    }
  return '';
};
export const commands: Record<string, Cmd> = {
  pwd: (s) => '/' + s.cwd.join('/') + '\n',
  whoami: () => who() + '\n',
  clear: () => '',
  true: () => '',
  false: () => {
    throw '';
  },
  hostname: () => 'forge\n',
  date: () => new Date().toUTCString() + '\n',
  which: (_, a) =>
    a
      .map((c) => {
        if (!Object.hasOwn(commands, c) || shellOnly.includes(c)) throw '';
        return `/usr/bin/${c}\n`;
      })
      .join(''),
  sudo: (s, a, i) => {
    const [c, ...r] = a;
    if (!c) throw 'usage: sudo COMMAND';
    if (!Object.hasOwn(commands, c) || shellOnly.includes(c)) throw `${c}: command not found`;
    if (!elevated && !commands.groups(s, [], '').trim().split(' ').includes('wheel'))
      throw 'student is not in the sudoers file';
    const was = elevated;
    elevated = true;
    try {
      return commands[c](s, r, i);
    } finally {
      elevated = was;
    }
  },
  env: (s) =>
    Object.entries(s.vars)
      .filter(([, v]) => v.x)
      .map(([k, v]) => `${k}=${v.v}\n`)
      .join(''),
  printenv: (s, a) =>
    a.length
      ? a
          .filter((k) => Object.hasOwn(s.vars, k) && s.vars[k].x)
          .map((k) => s.vars[k].v + '\n')
          .join('')
      : commands.env(s, [], ''),
  export: (s, a) =>
    each(a, (p) => {
      const m = p.match(/^([A-Za-z_]\w*)(=(.*))?$/s);
      if (!m) throw 'not a valid identifier';
      s.vars[m[1]] = { v: m[2] ? m[3] : val(s.vars, m[1]), x: true };
    }),
  history: (s) => s.history.map((l, i) => `${i + 1}  ${l}\n`).join(''),
  type: (_, a) =>
    a
      .map((c) => {
        if (builtins.includes(c)) return `${c} is a shell builtin\n`;
        if (Object.hasOwn(commands, c)) return `${c} is /usr/bin/${c}\n`;
        throw `${c}: not found`;
      })
      .join(''),
  uname: (_, a) => (a[0] === '-r' ? '0.0-simulated\n' : 'Linux\n'),
  cd: (s, a) => {
    const p = a[0] ?? '~';
    const n = get(s, p);
    if (!n.dir) throw `${p}: Not a directory`;
    if (!can(n, 1)) throw `${p}: Permission denied`;
    s.cwd = parts(s, p);
    return '';
  },
  touch: (s, a) =>
    each(a, (p) => {
      try {
        get(s, p).mtime = Date.now();
      } catch {
        write(s, p, '');
      }
    }),
  cat: (s, a, i) =>
    a.length
      ? a
          .map((p) => {
            try {
              return read(s, p);
            } catch (e) {
              throw `${p}: ${e}`;
            }
          })
          .join('')
      : i,
  echo: (_, a) => a.join(' ') + '\n',
  grep: (s, a, i) => {
    const [q, ...ps] = a;
    if (q === undefined) throw 'usage: grep TEXT [FILE]';
    const find = (text: string, tag: string) =>
      text
        .split('\n')
        .filter((l) => l && l.includes(q))
        .map((l) => tag + l + '\n');
    const hit = ps.length
      ? ps.flatMap((p) => find(read(s, p), ps.length > 1 ? p + ':' : ''))
      : find(i, '');
    if (!hit.length) throw '';
    return hit.join('');
  },
  chmod: (s, a) => {
    const [m, ...ps] = a;
    if (!m) throw 'missing operand';
    return each(ps, (p) => {
      const n = get(s, p);
      if (n.owner !== 'student' && !elevated) throw 'Operation not permitted';
      n.mode = newMode(m, n.mode);
    });
  },
  rm: (s, a) => {
    const rec = a[0] === '-r';
    return each(rec ? a.slice(1) : a, (p) => {
      const r = writable(s, p);
      const n = get(s, r.full, false);
      sticky(r.dir, n);
      if (n.dir && !rec) throw 'Is a directory';
      if (r.full.every((x, j) => s.cwd[j] === x))
        throw 'cannot remove the current directory or its parent';
      delete r.dir.kids[r.name];
    });
  },
};
type Tok = { v: string; op: boolean };
const expand = (w: string, s: State) => {
  const v = (n: string) => (n === '?' ? String(s.status) : val(s.vars, n));
  return w.replace(
    /\\(.)|"([^"]*)"|'([^']*)'|\$(\?|[A-Za-z_]\w*)/g,
    (_, esc, dq, sq, n) =>
      esc ??
      (n
        ? v(n)
        : (sq ??
          dq.replace(
            /\\([$\\])|\$(\?|[A-Za-z_]\w*)/g,
            (_: string, e: string, k: string) => e ?? v(k)
          )))
  );
};
function words(s: State, raw: string): string[] {
  let w = expand(raw, s);
  if (!w && raw[0] === '$') return [];
  if (raw === '~' || raw.startsWith('~/')) w = val(s.vars, 'HOME') + w.slice(1);
  if (/["'\\]/.test(raw) || !/[*?]/.test(raw.replace(/\$\?/g, ''))) return [w];
  const cut = w.lastIndexOf('/') + 1,
    dir = w.slice(0, cut),
    pat = w.slice(cut);
  const re = rx(pat);
  try {
    const n = get(s, dir || '.');
    if (!can(n, 4)) return [w];
    const hit = Object.keys(n.kids)
      .filter((k) => re.test(k) && (pat.startsWith('.') || !k.startsWith('.')))
      .sort();
    return hit.length ? hit.map((k) => dir + k) : [w];
  } catch {
    return [w];
  }
}
function tokens(line: string) {
  const out: Tok[] = [],
    re = /\s*(&&|\|\||2>>|2>|>>|>|<|;|\||(?:"[^"]*"|'[^']*'|\\.|[^\s"'\\|<>;&])+)/y;
  line = line.trimEnd();
  while (re.lastIndex < line.length) {
    const m = re.exec(line);
    if (!m) throw 'syntax error or unsupported feature';
    out.push({ v: m[1], op: /^(&&|\|\||2>>|2>|>>|>|<|;|\|)$/.test(m[1]) });
  }
  return out;
}
export function run(prev: State, line: string): { state: State; output: string } {
  const s = structuredClone(prev);
  delete s.edit;
  member(s);
  let output = '';
  if (line.trim()) s.history = [...s.history, line].slice(-200);
  try {
    const list = [{ join: ';', stages: [[]] as Tok[][] }];
    for (const t of tokens(line)) {
      const cur = list.at(-1)!;
      if (t.op && [';', '&&', '||'].includes(t.v)) list.push({ join: t.v, stages: [[]] });
      else if (t.op && t.v === '|') cur.stages.push([]);
      else cur.stages.at(-1)!.push(t);
    }
    const end = list.at(-1)!;
    if (list.length > 1 && end.join === ';' && end.stages.length === 1 && !end.stages[0].length)
      list.pop();
    if (
      (list.length > 1 || list[0].stages.length > 1) &&
      list.some((p) => p.stages.some((x) => !x.length))
    )
      throw 'syntax error';
    for (const p of list) {
      if ((p.join === '&&' && s.status) || (p.join === '||' && !s.status)) continue;
      let stdin = '';
      p.stages.forEach((st, idx) => {
        const raw: string[] = [],
          redir: Tok[][] = [];
        for (let i = 0; i < st.length; i++) {
          if (st[i].op) {
            const n = st[++i];
            if (!n || n.op) throw 'syntax error near redirect';
            redir.push([st[i - 1], n]);
          } else raw.push(st[i].v);
        }
        if (!st.length) return;
        let out = '',
          target = '',
          errFile = '',
          name = 'bash',
          code = 0;
        try {
          for (const [{ v: op }, file] of redir) {
            const path = expand(file.v, s);
            name = `bash: ${path}`;
            if (op === '<') stdin = read(s, path);
            else {
              write(s, path, '', op.endsWith('>>'));
              if (op.startsWith('2')) errFile = path;
              else target = path;
            }
          }
          const set = raw[0]?.match(/^([A-Za-z_]\w*)=(.*)$/s);
          if (set && raw.length === 1) {
            if (p.stages.length === 1)
              s.vars[set[1]] = {
                v: expand(set[2], s),
                x: Object.hasOwn(s.vars, set[1]) && s.vars[set[1]].x,
              };
          } else {
            const [cmd, ...args] = raw.flatMap((w) => words(s, w));
            if (cmd !== undefined) {
              name = cmd;
              if (
                !Object.hasOwn(commands, cmd) ||
                (!builtins.includes(cmd) && !val(s.vars, 'PATH').split(':').includes('/usr/bin'))
              ) {
                code = 127;
                throw 'command not found';
              }
              out = commands[cmd](s, args, stdin);
              code = s.exit ?? 0;
              delete s.exit;
            }
          }
        } catch (e) {
          code ||= 1;
          const msg = e === '' ? '' : `${name}: ${e}\n`;
          if (errFile) write(s, errFile, msg, true);
          else output += msg;
        }
        s.status = code;
        if (target) {
          write(s, target, out, true);
          out = '';
        }
        if (idx === p.stages.length - 1) output += out;
        stdin = out;
      });
    }
  } catch (e) {
    output += `bash: ${e}\n`;
    s.status = 2;
  }
  return { state: relink(s), output };
}
export function complete(s: State, line: string) {
  const word = /[^\s|>;&<]*$/.exec(line)![0],
    head = line.slice(0, line.length - word.length),
    cut = word.lastIndexOf('/') + 1,
    dir = word.slice(0, cut),
    stem = word.slice(cut);
  let names: string[] = [];
  if (/(^|[;&|])\s*$/.test(head) && !dir)
    names = Object.keys(commands)
      .filter((c) => c.startsWith(stem))
      .map((c) => c + ' ');
  else
    try {
      const n = get(s, dir || '.');
      if (n.dir && can(n, 4))
        names = Object.entries(n.kids)
          .filter(([k]) => k.startsWith(stem) && (stem.startsWith('.') || !k.startsWith('.')))
          .map(([k, v]) => k + (v.dir ? '/' : ' '));
    } catch {}
  if (!names.length) return { line, list: [] as string[] };
  let p = names[0];
  for (const n of names) while (!n.startsWith(p)) p = p.slice(0, -1);
  return { line: head + dir + p, list: names.length > 1 ? names.map((x) => x.trim()).sort() : [] };
}

const rx = (p: string) =>
  new RegExp(
    '^' +
      p
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.') +
      '$'
  );
export function relink(s: State) {
  const seen = new Map<number, Node>(),
    fresh: Node[] = [];
  let max = 0;
  const visit = (n: Node) => {
    if (n.ino) max = Math.max(max, n.ino);
    else fresh.push(n);
    for (const [k, c] of Object.entries(n.kids)) {
      if (c.ino) {
        const o = seen.get(c.ino);
        if (o) {
          n.kids[k] = o;
          continue;
        }
        seen.set(c.ino, c);
      }
      visit(c);
    }
  };
  visit(s.root);
  for (const n of fresh) n.ino ??= ++max;
  return s;
}
function walk(n: Node, path: string, fn: (path: string, name: string, n: Node) => void) {
  const base = path.replace(/\/$/, '');
  fn(path, base.split('/').pop() || '/', n);
  if (n.dir && can(n, 4) && can(n, 1))
    for (const [k, c] of Object.entries(n.kids).sort()) walk(c, base + '/' + k, fn);
}
function dest(s: State, from: string, to: string) {
  const name = parts(s, from).pop();
  try {
    if (get(s, to).dir) to = to.replace(/\/?$/, '/') + name;
  } catch {}
  const r = writable(s, to);
  return { ...r, path: to, real: [...real(s, r.full.slice(0, -1), true), r.name] };
}
const inside = (s: State, from: string, to: string[]) =>
  real(s, parts(s, from), false).every((x, i) => to[i] === x);
const clone = (n: Node): Node => {
  if (!can(n, 4)) throw 'Permission denied';
  return {
    ...n,
    ino: undefined,
    owner: who(),
    mtime: Date.now(),
    kids: Object.fromEntries(Object.entries(n.kids).map(([k, c]) => [k, clone(c)])),
  };
};
const files: Record<string, Cmd> = {
  ls: (s, a) => {
    const o = a.filter((x) => x.startsWith('-')),
      ps = a.filter((x) => !x.startsWith('-')),
      flags = o.join('');
    if (/[^-ali]/.test(flags)) throw 'supported options: -a -l -i';
    if (ps.length > 1) return ps.map((p) => commands.ls(s, [...o, p], '')).join('');
    relink(s);
    const p = ps[0] ?? '.',
      l = flags.includes('l');
    let n = get(s, p, false);
    if (n.link !== undefined && !l) n = get(s, p);
    if (n.dir && !can(n, 4)) throw `${p}: Permission denied`;
    const list: [string, Node][] = n.dir
      ? Object.entries(n.kids)
          .filter(([k]) => flags.includes('a') || !k.startsWith('.'))
          .sort()
      : [[p, n]];
    return (
      list
        .map(
          ([k, v]) =>
            (flags.includes('i') ? v.ino + ' ' : '') +
            (l
              ? `${rwx(v)} ${v.owner} ${v.group ?? v.owner} ${k}${v.link !== undefined ? ' -> ' + v.link : ''}`
              : k)
        )
        .join(l ? '\n' : '  ') + (list.length ? '\n' : '')
    );
  },
  mkdir: (s, a) => {
    const deep = a[0] === '-p';
    return each(deep ? a.slice(1) : a, (p) => {
      const all = parts(s, p);
      for (let i = deep ? 1 : all.length; i <= all.length; i++) {
        const path = '/' + all.slice(0, i).join('/');
        try {
          const n = get(s, path);
          if (!deep) throw 'File exists';
          if (!n.dir) throw 'Not a directory';
          continue;
        } catch (e) {
          if (e !== 'No such file or directory') throw e;
        }
        const r = writable(s, path);
        r.dir.kids[r.name] = born(s, r.dir, d(who(), 0o777));
      }
    });
  },
  rmdir: (s, a) =>
    each(a, (p) => {
      const r = writable(s, p),
        n = get(s, r.full, false);
      sticky(r.dir, n);
      if (!n.dir) throw 'Not a directory';
      if (Object.keys(n.kids).length) throw 'Directory not empty';
      if (r.full.every((x, i) => s.cwd[i] === x)) throw 'cannot remove the current directory';
      delete r.dir.kids[r.name];
    }),
  cp: (s, a) => {
    const deep = /^-[rR]$/.test(a[0]),
      [from, to] = deep ? a.slice(1) : a;
    if (!to) throw 'usage: cp [-r] SOURCE DEST';
    const src = get(s, from);
    if (!src.dir) {
      const t = dest(s, from, to);
      if (t.dir.kids[t.name] === src) throw 'are the same file';
      write(s, t.path, read(s, from));
      return '';
    }
    if (!deep) throw `${from}: -r not specified; omitting directory`;
    const t = dest(s, from, to);
    if (inside(s, from, t.real)) throw 'cannot copy a directory into itself';
    if (Object.hasOwn(t.dir.kids, t.name)) throw 'destination already exists';
    t.dir.kids[t.name] = clone(src);
    return '';
  },
  mv: (s, a) => {
    const [from, to] = a;
    if (!to || a.length > 2) throw 'usage: mv SOURCE DEST';
    const src = writable(s, from),
      n = get(s, src.full, false),
      t = dest(s, from, to),
      old = Object.hasOwn(t.dir.kids, t.name) ? t.dir.kids[t.name] : undefined;
    sticky(src.dir, n);
    if (old === n) throw 'are the same file';
    if (src.full.every((x, i) => s.cwd[i] === x))
      throw 'cannot move the current directory or its parent';
    if (n.dir && inside(s, from, t.real)) throw 'cannot move a directory into itself';
    if (old && (old.dir || n.dir)) throw 'destination already exists';
    t.dir.kids[t.name] = n;
    delete src.dir.kids[src.name];
    return '';
  },
  ln: (s, a) => {
    const soft = a[0] === '-s',
      [target, name] = soft ? a.slice(1) : a;
    if (!name) throw 'usage: ln [-s] TARGET NAME';
    const r = writable(s, name);
    if (Object.hasOwn(r.dir.kids, r.name)) throw 'File exists';
    if (soft)
      r.dir.kids[r.name] = {
        dir: false,
        mode: 0o777,
        owner: who(),
        data: '',
        kids: {},
        link: target,
      };
    else {
      const n = get(s, target, false);
      if (n.dir) throw 'hard link not allowed for directory';
      if (n.owner !== 'student' && !elevated) throw 'Operation not permitted';
      r.dir.kids[r.name] = n;
    }
    return '';
  },
  readlink: (s, a) => {
    if (a[0] === '-f') return '/' + real(s, parts(s, a[1] ?? '.'), true).join('/') + '\n';
    const n = get(s, a[0] ?? '', false);
    if (n.link === undefined) throw '';
    return n.link + '\n';
  },
  stat: (s, a) => {
    relink(s);
    return a
      .map((p) => {
        const n = get(s, p, false);
        let links = 0;
        walk(s.root, '/', (_, __, x) => {
          if (x === n) links++;
        });
        if (n.dir) links = 2 + Object.values(n.kids).filter((c) => c.dir).length;
        return `  File: ${p}\n  Size: ${n.data.length}  Inode: ${n.ino}  Links: ${links}  Type: ${n.dir ? 'directory' : n.link !== undefined ? 'symbolic link' : 'regular file'}\nAccess: (${n.mode.toString(8).padStart(4, '0')}/${rwx(n)})  Owner: ${n.owner}  Group: ${n.group ?? n.owner}\nModify: ${n.mtime ? new Date(n.mtime).toUTCString() : 'at lab setup'}\n`;
      })
      .join('');
  },
  file: (s, a) =>
    a
      .map((p) => {
        const n = get(s, p, false);
        return `${p}: ${n.dir ? 'directory' : n.link !== undefined ? 'symbolic link to ' + n.link : !n.data ? 'empty' : n.data.startsWith('#!') ? 'script text' : 'ASCII text'}\n`;
      })
      .join(''),
  find: (s, a) => {
    const has = a[0] && !a[0].startsWith('-'),
      start = has ? a[0] : '.',
      o = a.slice(has ? 1 : 0),
      tests: ((name: string, n: Node) => boolean)[] = [];
    for (let i = 0; i < o.length; i += 2) {
      const k = o[i],
        v = o[i + 1] ?? '',
        num = parseInt(v.slice(1));
      if (k === '-name') {
        const re = rx(v);
        tests.push((name) => re.test(name));
      } else if (k === '-type' && /^[fdl]$/.test(v))
        tests.push((_, n) => v === (n.dir ? 'd' : n.link !== undefined ? 'l' : 'f'));
      else if (k === '-size' && /^[+-]\d+c$/.test(v))
        tests.push((_, n) => (v[0] === '+' ? n.data.length > num : n.data.length < num));
      else if (k === '-perm' && /^-[0-7]{3,4}$/.test(v)) {
        const m = parseInt(v.slice(1), 8);
        tests.push((_, n) => (n.mode & m) === m);
      } else if (k === '-mmin' && /^-\d+$/.test(v))
        tests.push((_, n) => Date.now() - (n.mtime ?? 0) < num * 60000);
      else throw 'supported: -name PATTERN, -type f|d|l, -size +Nc|-Nc, -mmin -N';
    }
    let out = '';
    walk(get(s, start, false), start, (path, name, n) => {
      if (tests.every((t) => t(name, n))) out += path + '\n';
    });
    return out;
  },
  locate: (s, [q]) => {
    if (!q) throw 'usage: locate TEXT';
    let out = '';
    walk(s.root, '/', (path) => {
      if (path.includes(q)) out += path + '\n';
    });
    if (!out) throw '';
    return out;
  },
  tree: (s, [p = '.']) => {
    let out = p + '\n';
    const draw = (n: Node, pre: string) => {
      const es = Object.entries(n.kids)
        .filter(([k]) => !k.startsWith('.'))
        .sort();
      es.forEach(([k, c], i) => {
        const last = i === es.length - 1;
        out +=
          pre + (last ? '└── ' : '├── ') + k + (c.link !== undefined ? ' -> ' + c.link : '') + '\n';
        if (c.dir && can(c, 4)) draw(c, pre + (last ? '    ' : '│   '));
      });
    };
    const n = get(s, p);
    if (n.dir && can(n, 4)) draw(n, '');
    return out;
  },
  basename: (_, [p = '', x = '']) => {
    const b = p.replace(/\/+$/, '').split('/').pop() || '/';
    return (x && b !== x && b.endsWith(x) ? b.slice(0, -x.length) : b) + '\n';
  },
  dirname: (_, [p = '']) => {
    const t = p.replace(/\/+$/, ''),
      i = t.lastIndexOf('/');
    return (i < 0 ? (p.startsWith('/') ? '/' : '.') : t.slice(0, i) || '/') + '\n';
  },
};
Object.assign(commands, files);
Object.assign(
  commands,
  textCommands(read, write),
  docCommands,
  userCommands({ read, write, get, root: () => elevated }),
  processCommands(() => elevated),
  serviceCommands({ read, write, get, root: () => elevated }),
  sshCommands({ read, write, get, root: () => elevated }),
  archiveCommands({ read, write, get, run: (s, n, a) => commands[n](s, a, '') }),
  packageCommands({ read, write, get, root: () => elevated }),
  netCommands({ read, write, root: () => elevated }),
  logCommands({
    read,
    get,
    root: () => elevated,
    append: (s, p, d) => {
      const was = elevated;
      elevated = true;
      try {
        write(s, p, d, true);
      } finally {
        elevated = was;
      }
    },
  })
);
commands.nano = (s, [p]) => {
  if (!p) throw 'usage: nano FILE';
  try {
    read(s, p);
  } catch (e) {
    if (e !== 'No such file or directory') throw e;
    parent(s, p);
  }
  s.edit = { path: '/' + parts(s, p).join('/'), root: elevated };
  return '';
};
export function save(prev: State, path: string, data: string, root: boolean) {
  const s = structuredClone(prev);
  member(s);
  elevated = root;
  try {
    write(s, path, data);
    return { state: relink(s), error: '' };
  } catch (e) {
    return { state: prev, error: String(e) };
  } finally {
    elevated = false;
  }
}
function newMode(m: string, old: number) {
  if (/^[0-7]{3,4}$/.test(m)) return parseInt(m, 8);
  let v = old;
  for (const part of m.split(',')) {
    const x = part.match(/^([ugoa]*)([+=-])([rwxst]*)$/);
    if (!x) throw `invalid mode: '${m}'`;
    const set = x[1] && !x[1].includes('a') ? x[1] : 'ugo';
    let bits = 0;
    for (const w of set) {
      const sh = w === 'u' ? 6 : w === 'g' ? 3 : 0;
      for (const p of x[3]) {
        if (p === 'r') bits |= 4 << sh;
        if (p === 'w') bits |= 2 << sh;
        if (p === 'x') bits |= 1 << sh;
        if (p === 's' && w !== 'o') bits |= w === 'u' ? 0o4000 : 0o2000;
        if (p === 't' && w === 'o') bits |= 0o1000;
      }
      if (x[2] === '=') v &= ~(w === 'u' ? 0o4700 : w === 'g' ? 0o2070 : 0o1007);
    }
    v = x[2] === '-' ? v & ~bits : v | bits;
  }
  return v;
}
const known = (s: State, file: string, name: string) =>
  (s.root.kids.etc.kids[file]?.data ?? '').split('\n').some((l) => l.split(':')[0] === name);
Object.assign(commands, {
  chown: (s: State, [spec = '', ...ps]: string[]) => {
    const [u, g] = spec.split(':');
    if (!elevated) throw 'Operation not permitted';
    if (u && !known(s, 'passwd', u)) throw `invalid user: '${u}'`;
    if (g && !known(s, 'group', g)) throw `invalid group: '${g}'`;
    return each(ps, (p) => {
      const n = get(s, p);
      n.group = g || (n.group ?? n.owner);
      if (u) n.owner = u;
      if (!n.dir) n.mode &= ~0o6000;
    });
  },
  chgrp: (s: State, [g = '', ...ps]: string[]) => {
    if (!known(s, 'group', g)) throw `invalid group: '${g}'`;
    return each(ps, (p) => {
      const n = get(s, p);
      if (!elevated && (n.owner !== 'student' || !mine.includes(g)))
        throw 'Operation not permitted';
      n.group = g;
    });
  },
  umask: (s: State, [m]: string[]) => {
    if (m === undefined) return (s.umask ?? 0o22).toString(8).padStart(4, '0') + '\n';
    if (!/^0?[0-7]{3}$/.test(m)) throw 'use an octal mask, e.g. 027';
    s.umask = parseInt(m, 8);
    return '';
  },
});
const fill = (base: Node, old: Node) => {
  for (const [k, c] of Object.entries(base.kids)) {
    if (!Object.hasOwn(old.kids, k)) old.kids[k] = c;
    else if (c.dir && old.kids[k].dir) fill(c, old.kids[k]);
  }
};
export function upgrade(s: State) {
  if (s.v !== VERSION) {
    const b = initial();
    fill(b.root, s.root);
    s.services ??= b.services;
    s.journal ??= b.journal;
    s.v = VERSION;
  }
}
