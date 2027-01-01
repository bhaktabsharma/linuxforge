// Read-only views of the running system: htop, vmstat and lsof.
import { parseArgs } from '../core/args';
import { get, parts } from '../core/filesystem';
import { currentUser, isRoot } from '../core/permissions';
import type { Cmd, Proc, State } from '../core/types';
import { sockets } from './network';
import { loadAverage, MEMORY, processList, programName } from './processes';

// ------------------------------------------------------------------ htop

const bar = (fraction: number, width: number, label: string) => {
  const filled = Math.round(Math.min(1, fraction) * width);
  return `[${'|'.repeat(filled).padEnd(width)} ${label}]`;
};

const cpuTotal = (list: Proc[]) =>
  Math.min(
    100,
    list.filter((p) => p.stat !== 'T').reduce((sum, p) => sum + p.cpu, 0)
  );

const htop: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, '', 'u');
  if (files.length) throw 'supported: htop [-u USER]';
  const all = processList(s);
  const cpu = cpuTotal(all);
  const gib = (mib: number) => (mib / 1024).toFixed(2);
  const running = all.filter((p) => p.stat === 'R').length;
  const rows = all
    .filter((p) => !o.u || p.user === o.u)
    .sort((a, b) => b.cpu - a.cpu || a.pid - b.pid)
    .map(
      (p) =>
        `${String(p.pid).padStart(7)} ${p.user.padEnd(9)}${String(20 + p.ni).padStart(3)}` +
        `${String(p.ni).padStart(4)} ${p.stat.padEnd(2)}${p.cpu.toFixed(1).padStart(5)}` +
        `${p.mem.toFixed(1).padStart(5)} ${p.cmd}\n`
    );
  return (
    'Simulated snapshot. The real htop is interactive: F3 searches, F9 signals, q quits.\n' +
    `  CPU${bar(cpu / 100, 20, `${cpu.toFixed(1)}%`)}  Tasks: ${all.length}, ${running} running\n` +
    `  Mem${bar(MEMORY.used / MEMORY.total, 20, `${gib(MEMORY.used)}G/${gib(MEMORY.total)}G`)}  Load average: ${loadAverage(s)}\n` +
    `  Swp${bar(0, 20, `0K/${gib(MEMORY.swap)}G`)}  Uptime: 3 days\n\n` +
    '    PID USER     PRI  NI S  CPU% MEM% Command\n' +
    rows.join('')
  );
};

// ------------------------------------------------------------------ vmstat

const vmstat: Cmd = (s, args) => {
  if (args.length > 2 || !args.every((a) => /^[1-9]\d*$/.test(a)))
    throw 'usage: vmstat [DELAY [COUNT]]';
  // Time does not pass here: a count repeats the same sample, and no count means one.
  const count = Math.min(Number(args[1] ?? 1), 20);
  const all = processList(s);
  const user = Math.round(cpuTotal(all));
  const system = Math.min(1, 100 - user);
  const columns = (values: number[], widths: number[]) =>
    values.map((v, i) => String(v).padStart(widths[i])).join(' ') + '\n';
  const sample = columns(
    [
      all.filter((p) => p.stat === 'R').length,
      0,
      0,
      (MEMORY.total - MEMORY.used) * 1024,
      10240,
      524288,
      0,
      0,
      12,
      4,
      110,
      210,
      user,
      system,
      100 - user - system,
      0,
      0,
    ],
    [2, 2, 6, 8, 6, 7, 4, 4, 5, 5, 4, 4, 2, 2, 2, 2, 2]
  );
  return (
    'procs -----------memory---------- ---swap-- -----io---- -system-- -------cpu-------\n' +
    ' r  b   swpd     free   buff   cache   si   so    bi    bo   in   cs us sy id wa st\n' +
    sample.repeat(count)
  );
};

// ------------------------------------------------------------------ lsof

type Open = { p: Proc; fd: string; type: string; name: string };

const PROGRAM_PATHS: Record<string, string> = {
  '-bash': '/usr/bin/bash',
  sh: '/usr/bin/sh',
  sleep: '/usr/bin/sleep',
};

/** Everything the simulator knows each process to have open. */
function openFiles(s: State, list: Proc[]): Open[] {
  const listening = sockets(s);
  return list.flatMap((p) => {
    const binary = p.cmd.split(' ')[0];
    const shell = p.user !== 'root' && p.pid !== 1666;
    const cwd = p.pid === 1666 || p.pid === 1702 ? '/tmp/.x' : shell ? `/home/${p.user}` : '/';
    const mine = listening.filter(
      (k) => k.program === programName(p) && (k.pid === undefined || k.pid === p.pid)
    );
    return [
      { p, fd: 'cwd', type: 'DIR', name: p.user === 'chrony' ? '/' : cwd },
      { p, fd: 'txt', type: 'REG', name: PROGRAM_PATHS[binary] ?? binary },
      ...mine.map((k, i) => ({
        p,
        fd: `${i + 3}u`,
        type: 'IPv4',
        name:
          `${k.proto.toUpperCase()} ${k.local.replace('0.0.0.0', '*')}` +
          (k.peer ? `->${k.peer} (ESTABLISHED)` : k.proto === 'tcp' ? ' (LISTEN)' : ''),
      })),
    ];
  });
}

const lsof: Cmd = (s, args) => {
  let pids: number[] | undefined;
  let user: string | undefined;
  let command: string | undefined;
  let internet = false;
  let port: string | undefined;
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const value = () => arg.slice(2) || args[++i] || '';
    if (arg.startsWith('-p')) pids = value().split(',').map(Number);
    else if (arg.startsWith('-u')) user = value();
    else if (arg.startsWith('-c')) command = value();
    else if (arg.startsWith('-i')) {
      internet = true;
      const spec = arg.slice(2) || (args[i + 1]?.startsWith(':') ? args[++i] : '');
      if (spec && !/^:\d+$/.test(spec)) throw 'supported: -i or -i :PORT';
      port = spec.slice(1) || undefined;
    } else if (/^-[nP]+$/.test(arg)) continue;
    else if (arg.startsWith('-')) throw `unsupported option ${arg}`;
    else files.push(arg);
  }
  const wanted = files.map((f) => {
    get(s, f);
    return `/${parts(s, f).join('/')}`;
  });
  // Without root, lsof can only look inside your own processes.
  const visible = processList(s).filter((p) => isRoot(s) || p.user === currentUser(s));
  const usesPort = (name: string) =>
    name
      .split(' ')[1]
      .split('->')
      .some((end) => end.split(':').at(-1) === port);
  const rows = openFiles(s, visible).filter(
    (f) =>
      (!pids || pids.includes(f.p.pid)) &&
      (!user || f.p.user === user) &&
      (!command || programName(f.p).startsWith(command)) &&
      (!internet || (f.type === 'IPv4' && (!port || usesPort(f.name)))) &&
      (!wanted.length || wanted.includes(f.name))
  );
  // Like the real tool, finding nothing is reported through the exit status.
  if (!rows.length) {
    s.exit = 1;
    return '';
  }
  return (
    'COMMAND     PID USER     FD   TYPE NAME\n' +
    rows
      .map(
        (f) =>
          `${programName(f.p).slice(0, 9).padEnd(9)}${String(f.p.pid).padStart(6)} ` +
          `${f.p.user.padEnd(9)}${f.fd.padEnd(5)}${f.type.padEnd(5)}${f.name}\n`
      )
      .join('')
  );
};

export const monitorCommands: Record<string, Cmd> = { htop, vmstat, lsof };
