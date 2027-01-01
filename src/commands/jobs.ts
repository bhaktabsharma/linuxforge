// Aliases, background jobs and sleep: the parts of an interactive shell session.
import type { Cmd, Job, State } from '../core/types';
import { warn } from '../core/report';
import { seed } from './processes';

const INTERVAL = /^\d+(\.\d+)?[smhd]?$/;
const SHELL_PID = 1200;

const processes = (s: State) => (s.procs ??= seed());
const processOf = (s: State, job: Job) => processes(s).find((p) => p.pid === job.pid);

/** A job named as %1, or the latest job when nothing is given. */
export function findJob(s: State, spec?: string): Job {
  const jobs = s.jobs ?? [];
  const job =
    spec === undefined
      ? jobs.filter((j) => processOf(s, j)).at(-1)
      : jobs.find((j) => `%${j.id}` === spec && processOf(s, j));
  if (!job) throw `${spec ?? 'current'}: no such job`;
  return job;
}

const line = (job: Job, state: string, long: boolean) =>
  `[${job.id}]+  ${long ? `${job.pid} ` : ''}${state.padEnd(24)}${job.command}` +
  `${state === 'Running' ? ' &' : ''}\n`;

const quote = (text: string) => `'${text.replaceAll("'", "'\\''")}'`;

/** Add a long-running process. Started with &, it also becomes a job of this shell. */
export function startProcess(s: State, cmd: string) {
  const all = processes(s);
  const pid = Math.max(SHELL_PID, ...all.map((p) => p.pid)) + 1;
  const user = s.cred?.user ?? 'student';
  const job = s.background && !s.background.pid ? s.background : undefined;
  const ppid = job ? SHELL_PID : 1;
  all.push({ pid, ppid, user, cpu: 0, mem: 0.1, ni: s.niceness ?? 0, stat: 'S', cmd });
  if (!job) return;
  const id = Math.max(0, ...(s.jobs ?? []).filter((j) => processOf(s, j)).map((j) => j.id)) + 1;
  s.jobs = [...(s.jobs ?? []).filter((j) => j.id !== id), { id, pid, command: job.command }];
  job.pid = s.lastJob = pid;
}

export const jobCommands: Record<string, Cmd> = {
  alias: (s, args) => {
    const aliases = (s.aliases ??= {});
    const show = (name: string) => `alias ${name}=${quote(aliases[name])}\n`;
    if (!args.length) return Object.keys(aliases).sort().map(show).join('');
    return args
      .map((arg) => {
        const cut = arg.indexOf('=');
        if (cut > 0) {
          const name = arg.slice(0, cut);
          if (/[\s/$`'"|&;<>()]/.test(name)) warn(s, `\`${name}': invalid alias name`);
          else aliases[name] = arg.slice(cut + 1);
          return '';
        }
        if (Object.hasOwn(aliases, arg)) return show(arg);
        warn(s, `${arg}: not found`);
        return '';
      })
      .join('');
  },
  unalias: (s, args) => {
    if (args[0] === '-a') s.aliases = {};
    else if (!args.length) throw 'usage: unalias [-a] NAME...';
    else
      for (const name of args)
        if (s.aliases && Object.hasOwn(s.aliases, name)) delete s.aliases[name];
        else warn(s, `${name}: not found`);
    return '';
  },
  sleep: (s, [time]) => {
    if (!time || !INTERVAL.test(time)) throw `invalid time interval '${time ?? ''}'`;
    // Time does not pass in the simulator, so only a background sleep stays around.
    if (s.background && !s.background.pid) startProcess(s, `sleep ${time}`);
    return '';
  },
  jobs: (s, [flag]) => {
    if (flag && flag !== '-l') throw 'supported: jobs, jobs -l';
    const output = (s.jobs ?? [])
      .map((job) => {
        const process = processOf(s, job);
        const state = !process ? 'Terminated' : process.stat === 'T' ? 'Stopped' : 'Running';
        return line(job, state, flag === '-l');
      })
      .join('');
    // A finished job is reported once, then forgotten.
    s.jobs = (s.jobs ?? []).filter((job) => processOf(s, job));
    return output;
  },
  fg: (s, [spec]) => {
    const job = findJob(s, spec);
    s.procs = processes(s).filter((p) => p.pid !== job.pid);
    s.jobs = s.jobs!.filter((j) => j !== job);
    return `${job.command}\n`;
  },
  bg: (s, [spec]) => {
    const job = findJob(s, spec);
    processOf(s, job)!.stat = 'S';
    return `[${job.id}]+ ${job.command} &\n`;
  },
};
