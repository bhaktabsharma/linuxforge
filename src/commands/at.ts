// at, atq and atrm: one-off jobs, kept as files under /var/spool/at.
// The simulator has no passing time, so queued jobs are never run.
import { cTime } from '../core/calendar';
import { dirNode, get, read, write } from '../core/filesystem';
import { asRoot, currentUser, isRoot } from '../core/permissions';
import { warn } from '../core/report';
import type { Cmd, State } from '../core/types';

const SPOOL = '/var/spool/at';
const UNITS: Record<string, number> = { minute: 60, min: 60, hour: 3600, day: 86400, week: 604800 };
const NAMED: Record<string, number> = { midnight: 0, noon: 12, teatime: 16 };

/** Times such as "now + 5 minutes", "23:30", "noon" or "02:00 tomorrow". */
export function parseTime(words: string, now: Date): Date {
  const relative = /^now(?: *\+ *(\d+) *(minute|min|hour|day|week)s?)?$/.exec(words);
  if (relative)
    return new Date(now.getTime() + Number(relative[1] ?? 0) * (UNITS[relative[2]] ?? 0) * 1000);
  const match = /^(?:(\d\d?):(\d\d)|(midnight|noon|teatime))?( *tomorrow)?$/.exec(words);
  if (!match || !words) throw 'Garbled time';
  const [, hour, minute, name, tomorrow] = match;
  const at = new Date(now);
  if (name !== undefined || hour !== undefined) {
    if (Number(hour ?? 0) > 23 || Number(minute ?? 0) > 59) throw 'Garbled time';
    at.setUTCHours(name ? NAMED[name] : Number(hour), Number(minute ?? 0), 0, 0);
  }
  // A time already past today means the next day.
  if (tomorrow || at <= now) at.setUTCDate(at.getUTCDate() + 1);
  return at;
}

type Job = { id: number; user: string; when: Date; script: string };

function jobs(s: State): Job[] {
  return asRoot(s, () => {
    let names: string[];
    try {
      names = Object.keys(get(s, SPOOL).kids);
    } catch {
      return [];
    }
    return names
      .filter((n) => /^a\d+$/.test(n))
      .map((name) => {
        const script = read(s, `${SPOOL}/${name}`);
        return {
          id: Number(name.slice(1)),
          user: /^# user=(\S+)/m.exec(script)?.[1] ?? 'root',
          when: new Date(/^# time=(\S+)/m.exec(script)?.[1] ?? 0),
          script,
        };
      })
      .sort((a, b) => a.id - b.id);
  });
}

const mine = (s: State) => jobs(s).filter((j) => isRoot(s) || j.user === currentUser(s));

const listing = (s: State) =>
  mine(s)
    .map((j) => `${j.id}\t${cTime(j.when)} a ${j.user}\n`)
    .join('');

function findJob(s: State, id: string) {
  const job = mine(s).find((j) => j.id === Number(id));
  if (!job) throw `Cannot find jobid ${id}`;
  return job;
}

function remove(s: State, ids: string[]) {
  if (!ids.length) throw 'usage: atrm JOB...';
  for (const id of ids) {
    const job = findJob(s, id);
    asRoot(s, () => delete get(s, SPOOL).kids[`a${String(job.id).padStart(5, '0')}`]);
  }
  return '';
}

const at: Cmd = (s, args, stdin) => {
  if (args[0] === '-l') return listing(s);
  if (args[0] === '-d' || args[0] === '-r') return remove(s, args.slice(1));
  if (args[0] === '-c') return findJob(s, args[1] ?? '').script;
  const file = args[0] === '-f' ? args[1] : undefined;
  const words = args.slice(file === undefined ? 0 : 2).join(' ');
  if (!words) throw 'usage: at TIME, at -f FILE TIME, at -l, at -c JOB, at -d JOB';
  const when = parseTime(words, new Date());
  const commands = file === undefined ? stdin : read(s, file);
  if (!commands.trim())
    throw "give the commands through a pipe, such as: echo '/usr/bin/date' | at now + 5 minutes";

  const id = Math.max(0, ...jobs(s).map((j) => j.id)) + 1;
  const user = currentUser(s);
  asRoot(s, () => {
    get(s, '/var/spool').kids.at ??= dirNode('root', 0o700);
    const path = `${SPOOL}/a${String(id).padStart(5, '0')}`;
    write(
      s,
      path,
      `#!/bin/sh\n# user=${user}\n# time=${when.toISOString()}\n${commands.replace(/\n?$/, '\n')}`
    );
    get(s, path).mode = 0o700;
  });
  if (s.services?.atd?.active !== 'active')
    warn(s, "Can't open /run/atd.pid to signal atd. No atd running?", 0);
  return `warning: commands will be executed using /bin/sh\njob ${id} at ${cTime(when)}\n(The simulator keeps the job but never runs it.)\n`;
};

export const atCommands: Record<string, Cmd> = {
  at,
  atq: (s) => listing(s),
  atrm: (s, args) => remove(s, args),
};
