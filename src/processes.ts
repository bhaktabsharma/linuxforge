import type { Cmd, State } from './engine';
export type Proc = {
  pid: number;
  ppid: number;
  user: string;
  cpu: number;
  mem: number;
  ni: number;
  stat: string;
  cmd: string;
};
export const seed = (): Proc[] =>
  (
    [
      [1, 0, 'root', 0, 'S', '/usr/lib/systemd/systemd'],
      [640, 1, 'root', 0, 'S', '/usr/sbin/sshd -D'],
      [812, 1, 'root', 0, 'S', '/usr/sbin/crond -n'],
      [1200, 640, 'student', 0, 'S', '-bash'],
      [1450, 1200, 'student', 0.3, 'S', 'sleep 600'],
      [1666, 1, 'student', 97.5, 'R', '/tmp/.x/kworkerd'],
      [1702, 1666, 'student', 0.1, 'S', 'sh -c run'],
    ] as const
  ).map(([pid, ppid, user, cpu, stat, cmd]) => ({
    pid,
    ppid,
    user,
    cpu,
    mem: 0.1,
    ni: 0,
    stat,
    cmd,
  }));
const name = (p: Proc) => p.cmd.split(' ')[0].split('/').pop()!.replace(/^-/, '');
const SIG: Record<string, string> = { 1: 'HUP', 9: 'KILL', 15: 'TERM', 18: 'CONT', 19: 'STOP' };
export function processCommands(root: () => boolean): Record<string, Cmd> {
  const all = (s: State) => (s.procs ??= seed());
  const find = (s: State, pid: string) => {
    const p = all(s).find((x) => x.pid === Number(pid));
    if (!p) throw `(${pid}) - No such process`;
    return p;
  };
  const own = (p: Proc) => {
    if (!root() && p.user !== 'student') throw 'Operation not permitted';
  };
  const row = (user: string, ...rest: (string | number)[]) =>
    user.padEnd(8) + rest.map((x) => String(x).padStart(6)).join('') + '\n';
  const aux = (l: Proc[]) =>
    row('USER', 'PID', '%CPU', '%MEM', 'STAT') +
    l.map((p) => row(p.user, p.pid, p.cpu, p.mem, p.stat).trimEnd() + '  ' + p.cmd + '\n').join('');
  const signal = (a: string[]) => {
    if (!a[0]?.startsWith('-')) return { sig: 'TERM', rest: a };
    const raw = a[0].slice(1).replace(/^SIG/, ''),
      sig = SIG[raw] ?? raw;
    if (!Object.values(SIG).includes(sig)) throw `unsupported signal ${a[0]}`;
    return { sig, rest: a.slice(1) };
  };
  const send = (s: State, p: Proc, sig: string) => {
    own(p);
    if (p.pid === 1) return;
    if (sig === 'STOP') p.stat = 'T';
    else if (sig === 'CONT') p.stat = 'S';
    else if (sig !== 'HUP') {
      s.procs = all(s).filter((x) => x !== p);
      for (const c of s.procs) if (c.ppid === p.pid) c.ppid = 1;
    }
  };
  return {
    ps: (s, a) => {
      const f = a.join(' ');
      if (f === 'aux') return aux(all(s));
      if (f === '-ef')
        return (
          row('UID', 'PID', 'PPID') +
          all(s)
            .map((p) => row(p.user, p.pid, p.ppid).trimEnd() + '  ' + p.cmd + '\n')
            .join('')
        );
      if (f) throw 'supported: ps, ps aux, ps -ef';
      return all(s)
        .filter((p) => p.user === 'student')
        .map((p) => `${p.pid} ${name(p)}\n`)
        .join('');
    },
    top: (s) =>
      'Simulated snapshot, highest CPU first\n' + aux([...all(s)].sort((a, b) => b.cpu - a.cpu)),
    pstree: (s) => {
      const draw = (id: number, pad: string): string =>
        all(s)
          .filter((p) => p.ppid === id)
          .map((p) => `${pad}${name(p)}(${p.pid})\n` + draw(p.pid, pad + '  '))
          .join('');
      return draw(0, '');
    },
    pgrep: (s, a) => {
      const long = a[0] === '-l',
        q = a[long ? 1 : 0];
      if (!q) throw 'usage: pgrep [-l] NAME';
      const hit = all(s).filter((p) => name(p).includes(q));
      if (!hit.length) throw '';
      return hit.map((p) => (long ? `${p.pid} ${name(p)}\n` : p.pid + '\n')).join('');
    },
    kill: (s, a) => {
      const { sig, rest } = signal(a);
      if (!rest.length) throw 'usage: kill [-SIGNAL] PID';
      for (const pid of rest) send(s, find(s, pid), sig);
      return '';
    },
    pkill: (s, a) => {
      const {
        sig,
        rest: [q],
      } = signal(a);
      if (!q) throw 'usage: pkill [-SIGNAL] NAME';
      const hit = all(s).filter((p) => name(p).includes(q));
      if (!hit.length) throw '';
      for (const p of hit) send(s, p, sig);
      return '';
    },
    renice: (s, [n, ...a]) => {
      const v = Number(n),
        p = find(s, a[0] === '-p' ? a[1] : a[0]);
      if (!Number.isInteger(v) || v < -20 || v > 19) throw 'priority must be -20 to 19';
      own(p);
      if (!root() && v < p.ni) throw 'Permission denied';
      p.ni = v;
      return `${p.pid} priority now ${v}\n`;
    },
    free: () =>
      'Simulated values (MiB)\n       total  used  free\nMem:    3900  1200  2700\nSwap:   2048     0  2048\n',
    uptime: (s) =>
      `up 3 days (simulated), load average: ${all(s).some((p) => p.cpu > 90 && p.stat !== 'T') ? '1.02, 0.98, 0.95' : '0.02, 0.05, 0.01'}\n`,
  };
}
