// systemctl, service, systemd-analyze, journalctl and crontab.
import { parseCalendar, nextElapse, normalized, systemdTime } from '../core/calendar';
import { attach, get, linkNode, read, write } from '../core/filesystem';
import { currentUser, isRoot } from '../core/permissions';
import { warn } from '../core/report';
import type { Cmd, Log, State, Svc } from '../core/types';
import { activeListeners, allUnits, UNIT_DIR, unit, type Unit } from '../core/units';
import { processList } from './processes';
import { checkSshd } from './ssh';

const service = (desc: string, exec: string, extra = '', install = 'multi-user.target') =>
  `[Unit]\nDescription=${desc}\n${extra}[Service]\nExecStart=${exec}\n` +
  (install ? `[Install]\nWantedBy=${install}\n` : '');

export const unitFiles = (): [string, string][] => [
  ['sshd.service', service('OpenSSH server daemon', '/usr/sbin/sshd -D')],
  ['crond.service', service('Command Scheduler', '/usr/sbin/crond -n')],
  ['httpd.service', service('The Apache HTTP Server', '/usr/sbin/httpd -DFOREGROUND')],
  ['updater.service', service('System Updater', '/tmp/.x/kworkerd')],
  ['atd.service', service('Deferred execution scheduler', '/usr/sbin/atd -f')],
  [
    'report.service',
    service(
      'Nightly report',
      '/usr/local/bin/report-run',
      'Requires=report-db.service\nAfter=report-db.service\n'
    ),
  ],
  // The misspelt program name is the fault to find in the dependency lab.
  ['report-db.service', service('Report database', '/usr/local/bin/report-dbd', '', '')],
  [
    'backup.service',
    '[Unit]\nDescription=Back up the practice data\n[Service]\nType=oneshot\nExecStart=/usr/local/bin/backup-tool\n',
  ],
  [
    'backup.timer',
    '[Unit]\nDescription=Run the backup every day\n[Timer]\nOnCalendar=daily\nPersistent=true\n[Install]\nWantedBy=timers.target\n',
  ],
  [
    'hello.socket',
    '[Unit]\nDescription=Hello socket\n[Socket]\nListenStream=7777\n[Install]\nWantedBy=sockets.target\n',
  ],
  ['hello.service', service('Hello service', '/usr/sbin/hellod', '', '')],
  [
    'multi-user.target',
    '[Unit]\nDescription=Multi-User System\nWants=timers.target sockets.target\n',
  ],
  ['graphical.target', '[Unit]\nDescription=Graphical Interface\nRequires=multi-user.target\n'],
  ['timers.target', '[Unit]\nDescription=Timer Units\n'],
  ['sockets.target', '[Unit]\nDescription=Socket Units\n'],
];

export const seedServices = (): Record<string, Svc> => ({
  sshd: { active: 'active', enabled: true },
  crond: { active: 'active', enabled: true },
  httpd: { active: 'failed', enabled: true },
  updater: { active: 'active', enabled: true },
  atd: { active: 'active', enabled: true },
  'multi-user.target': { active: 'active', enabled: false },
  'timers.target': { active: 'active', enabled: false },
  'sockets.target': { active: 'active', enabled: false },
});

export const seedJournal = (): Log[] =>
  [
    ['sshd', '09:00:01 forge systemd[1]: Started OpenSSH server daemon.'],
    ['httpd', "09:00:02 forge httpd[900]: Syntax error in httpd.conf: Invalid command 'Listne'"],
    ['httpd', "09:00:02 forge systemd[1]: httpd.service: Failed with result 'exit-code'."],
    ['updater', '09:20:11 forge systemd[1]: Started System Updater.'],
  ].map(([u, t]) => ({ u, t }));

export const logUnit = (s: State, u: string, t: string) =>
  (s.journal ??= []).push({
    u,
    t: `${new Date().toTimeString().slice(0, 8)} forge systemd[1]: ${t}`,
  });

// ------------------------------------------------------------------ starting and stopping

/** The executable a service runs, when it is one the simulator can check. */
function executableProblem(s: State, path: string) {
  if (!path) return 'no ExecStart';
  // System programs under /usr/sbin are not stored in the simulated filesystem.
  if (path.startsWith('/usr/sbin/')) return '';
  try {
    const node = get(s, path);
    return node.mode & 0o111 ? '' : `status=203/EXEC, ${path} is not executable`;
  } catch {
    return `status=203/EXEC, cannot run ${path}`;
  }
}

function problem(s: State, u: Unit) {
  if (u.type !== 'service') return '';
  if (u.key === 'sshd') return checkSshd(read(s, '/etc/ssh/sshd_config'));
  if (u.key === 'httpd') {
    const bad = read(s, '/etc/httpd/conf/httpd.conf')
      .split('\n')
      .find((l) => l && !/^(#|Listen |ServerName |DocumentRoot )/.test(l));
    return bad ? `Invalid command '${bad.split(' ')[0]}' in httpd.conf` : '';
  }
  return executableProblem(s, u.exec.split(' ')[0]);
}

const ownsProcess = (u: Unit, p: { unit?: string; cmd: string }) =>
  u.type === 'service' && (p.unit === u.key || (u.exec !== '' && p.cmd === u.exec));

const STARTED: Record<Unit['type'], string> = {
  service: 'Started',
  timer: 'Started',
  socket: 'Listening on',
  target: 'Reached target',
};

/** Start a unit after everything it Requires and, as far as possible, Wants. */
function startUnit(s: State, u: Unit, seen = new Set<string>()) {
  if (seen.has(u.full)) return;
  seen.add(u.full);
  for (const name of u.requires)
    try {
      startUnit(s, unit(s, name), seen);
    } catch {
      logUnit(s, u.key, `Dependency failed for ${u.desc}.`);
      throw `A dependency job for ${u.full} failed. See "journalctl -u ${name.replace(/\.service$/, '')}".`;
    }
  for (const name of u.wants)
    try {
      startUnit(s, unit(s, name), seen);
    } catch {
      // A wanted unit may fail without stopping the one that wants it.
    }
  if (u.state.active === 'active') return;

  const bad = problem(s, u);
  if (bad) {
    u.state.active = 'failed';
    logUnit(s, u.key, `${u.full}: ${bad}`);
    throw `Job for ${u.full} failed. See "journalctl -u ${u.key}".`;
  }
  if (u.type === 'service' && u.oneshot) {
    // A oneshot service does its work and is then inactive again.
    u.state.active = 'inactive';
    logUnit(s, u.key, `Finished ${u.desc}.`);
    return;
  }
  u.state.active = 'active';
  logUnit(s, u.key, `${STARTED[u.type]} ${u.desc}.`);
  if (u.type !== 'service') return;
  const list = processList(s);
  if (!list.some((p) => ownsProcess(u, p)))
    list.push({
      pid: Math.max(1, ...list.map((p) => p.pid)) + 1,
      ppid: 1,
      user: u.user,
      cpu: 0,
      mem: 0.1,
      ni: 0,
      stat: 'S',
      cmd: u.exec,
      unit: u.key,
    });
}

function stopUnit(s: State, u: Unit) {
  if (u.state.active === 'inactive') return;
  u.state.active = 'inactive';
  s.procs = processList(s).filter((p) => !ownsProcess(u, p));
  logUnit(s, u.key, `Stopped ${u.desc}.`);
  // Units that require this one are stopped with it.
  for (const other of allUnits(s)) if (other.requires.includes(u.full)) stopUnit(s, other);
}

/** Restart a unit, bringing back the running units that require it. */
function restartUnit(s: State, u: Unit) {
  const dependents = allUnits(s).filter(
    (x) => x.requires.includes(u.full) && x.state.active === 'active'
  );
  stopUnit(s, u);
  startUnit(s, u);
  for (const other of dependents) startUnit(s, unit(s, other.full));
}

// ------------------------------------------------------------------ reports

/** enabled, disabled, or static for a unit that has no [Install] section. */
const enablement = (u: Unit) =>
  u.wantedBy.length ? (u.state.enabled ? 'enabled' : 'disabled') : 'static';

const RUNNING: Record<Unit['type'], string> = {
  service: 'active (running)',
  socket: 'active (listening)',
  timer: 'active (waiting)',
  target: 'active',
};

function status(s: State, u: Unit) {
  const active =
    u.state.active === 'active'
      ? RUNNING[u.type]
      : u.state.active === 'failed'
        ? 'failed (Result: exit-code)'
        : 'inactive (dead)';
  const main = u.state.active === 'active' && processList(s).find((p) => ownsProcess(u, p));
  return (
    `● ${u.full} - ${u.desc}\n` +
    `     Loaded: loaded (${UNIT_DIR}/${u.full}; ${enablement(u)})\n` +
    `     Active: ${active}\n` +
    (u.triggers ? `   Triggers: ● ${u.triggers}\n` : '') +
    (main ? `   Main PID: ${main.pid}\n` : '') +
    (s.journal ?? [])
      .filter((x) => x.u === u.key)
      .slice(-3)
      .map((x) => `${x.t}\n`)
      .join('')
  );
}

function dependencies(s: State, root: Unit) {
  const units = allUnits(s);
  const children = (u: Unit) => [
    ...new Set([
      ...u.requires,
      ...u.wants,
      ...(u.type === 'target'
        ? units.filter((x) => x.state.enabled && x.wantedBy.includes(u.full)).map((x) => x.full)
        : []),
    ]),
  ];
  const seen = new Set([root.full]);
  const draw = (u: Unit, prefix: string): string =>
    children(u)
      .sort()
      .map((name, i, all) => {
        const child = units.find((x) => x.full === name);
        const last = i === all.length - 1;
        const dot = child?.state.active === 'active' ? '●' : '○';
        const line = `${dot} ${prefix}${last ? '└─' : '├─'}${name}\n`;
        if (!child || seen.has(name)) return line;
        seen.add(name);
        return line + draw(child, prefix + (last ? '  ' : '│ '));
      })
      .join('');
  return `${root.full}\n${draw(root, '')}`;
}

function timers(s: State, all: boolean) {
  const rows = allUnits(s)
    .filter((u) => u.type === 'timer' && (all || u.state.active === 'active'))
    .map((u) => {
      let next = '-';
      if (u.state.active === 'active' && u.onCalendar)
        try {
          next = systemdTime(nextElapse(parseCalendar(u.onCalendar), new Date()));
        } catch {
          next = 'n/a';
        }
      return `${next.padEnd(28)}${u.full.padEnd(20)}${u.triggers}\n`;
    });
  return `${'NEXT'.padEnd(28)}${'UNIT'.padEnd(20)}ACTIVATES\n${rows.join('')}\n${rows.length} timers listed.\n`;
}

// ------------------------------------------------------------------ systemctl

const needRoot = (s: State) => {
  if (!isRoot(s)) throw 'Interactive authentication required.';
};

const systemctl: Cmd = (s, args) => {
  const flags = args.filter((a) => a.startsWith('--'));
  const words = args.filter((a) => !a.startsWith('--'));
  const [verb = 'list-units', ...names] = words;
  const type = flags.find((f) => f.startsWith('--type='))?.slice(7);
  const known = ['--now', '--failed', '--all'];
  const unknown = flags.find((f) => !known.includes(f) && !f.startsWith('--type='));
  if (unknown) throw `unrecognized option '${unknown}'`;

  if (verb === 'list-units')
    return allUnits(s)
      .filter(
        (u) =>
          (!type || u.type === type) && (!flags.includes('--failed') || u.state.active === 'failed')
      )
      .map((u) => `${u.full.padEnd(24)}${u.state.active}\n`)
      .join('');
  if (verb === 'list-unit-files')
    return allUnits(s)
      .filter((u) => !type || u.type === type)
      .map((u) => `${u.full.padEnd(24)}${enablement(u)}\n`)
      .join('');
  if (verb === 'list-timers') return timers(s, flags.includes('--all'));
  if (verb === 'list-dependencies') return dependencies(s, unit(s, names[0] ?? 'default.target'));
  if (verb === 'get-default') return `${unit(s, 'default.target').full}\n`;
  if (verb === 'set-default') {
    needRoot(s);
    const target = unit(s, names[0]);
    if (target.type !== 'target') throw `${target.full} is not a target`;
    const directory = get(s, UNIT_DIR);
    attach(s, directory, 'default.target', linkNode(`${UNIT_DIR}/${target.full}`, 'root'));
    return `Removed "${UNIT_DIR}/default.target".\nCreated symlink ${UNIT_DIR}/default.target → ${UNIT_DIR}/${target.full}.\n`;
  }
  if (verb === 'daemon-reload') {
    needRoot(s);
    // Unit files are read afresh on every command, so there is nothing to reload here.
    return '';
  }

  if (!names.length) throw 'unit name required';
  if (verb === 'status' || verb === 'cat' || verb === 'is-active' || verb === 'is-enabled')
    return names
      .map((name) => {
        let u: Unit;
        try {
          u = unit(s, name);
        } catch (e) {
          s.exit = 4;
          throw e;
        }
        if (verb === 'cat') return u.text;
        if (verb === 'is-enabled') {
          if (enablement(u) === 'disabled') s.exit = 1;
          return `${enablement(u)}\n`;
        }
        // Like systemd, a unit that is not running is reported with status 3.
        if (u.state.active !== 'active') s.exit = 3;
        return verb === 'status' ? status(s, u) : `${u.state.active}\n`;
      })
      .join('');

  if (!['start', 'stop', 'restart', 'enable', 'disable'].includes(verb))
    throw `unsupported action ${verb}`;
  needRoot(s);
  const now = flags.includes('--now');
  for (const name of names)
    try {
      const u = unit(s, name);
      if (verb === 'enable' || verb === 'disable') {
        if (!u.wantedBy.length)
          throw `The unit ${u.full} has no [Install] section, so it cannot be enabled or disabled.`;
        u.state.enabled = verb === 'enable';
        if (now) (verb === 'enable' ? startUnit : stopUnit)(s, u);
      } else if (verb === 'start') startUnit(s, u);
      else if (verb === 'stop') stopUnit(s, u);
      else restartUnit(s, u);
    } catch (e) {
      warn(s, String(e));
    }
  return '';
};

// ------------------------------------------------------------------ systemd-analyze

/** Invented but fixed boot timings, in milliseconds, so there is something to read. */
const BOOT_MS: Record<string, number> = {
  sshd: 182,
  crond: 14,
  httpd: 640,
  atd: 9,
  updater: 27,
  report: 95,
  'report-db': 310,
};

const KNOWN_KEYS =
  /^(Description|Documentation|Requires|Wants|After|Before|Type|ExecStart|ExecReload|User|Restart|WantedBy|ListenStream|Service|OnCalendar|OnBootSec|Unit|Persistent|AccuracySec)$/;

function verify(s: State, name: string) {
  const u = unit(s, name.split('/').pop());
  let report = '';
  u.text.split('\n').forEach((line, i) => {
    const key = /^\s*([^#[;=\s][^=]*?)\s*=/.exec(line)?.[1];
    if (key && !KNOWN_KEYS.test(key))
      report += `${UNIT_DIR}/${u.full}:${i + 1}: Unknown key name '${key}', ignoring.\n`;
  });
  if (u.type === 'service' && executableProblem(s, u.exec.split(' ')[0]))
    report += `${u.full}: Command ${u.exec.split(' ')[0] || '(none)'} is not executable\n`;
  if (u.onCalendar)
    try {
      parseCalendar(u.onCalendar);
    } catch (e) {
      report += `${u.full}: ${e}\n`;
    }
  if (report) s.exit = 1;
  return report;
}

const analyze: Cmd = (s, [verb = 'time', ...rest]) => {
  if (verb === 'time')
    return (
      'Startup finished in 1.102s (kernel) + 2.340s (initrd) + 5.871s (userspace) = 9.313s\n' +
      'multi-user.target reached after 5.702s in userspace. (simulated timings)\n'
    );
  if (verb === 'blame')
    return (
      allUnits(s)
        .filter((u) => u.type === 'service' && u.state.enabled && u.state.active === 'active')
        .map((u) => [BOOT_MS[u.key] ?? 40, u.full] as const)
        .sort((a, b) => b[0] - a[0])
        .map(([ms, name]) => `${`${ms}ms`.padStart(8)} ${name}\n`)
        .join('') + '(simulated timings)\n'
    );
  if (verb === 'calendar') {
    const expression = rest.join(' ');
    if (!expression) throw 'usage: systemd-analyze calendar EXPRESSION';
    const calendar = parseCalendar(expression);
    return (
      `  Original form: ${expression}\nNormalized form: ${normalized(calendar)}\n` +
      `    Next elapse: ${systemdTime(nextElapse(calendar, new Date()))}\n`
    );
  }
  if (verb === 'verify') {
    if (!rest.length) throw 'usage: systemd-analyze verify UNIT...';
    return rest.map((name) => verify(s, name)).join('');
  }
  throw 'supported: systemd-analyze [time|blame|calendar|verify]';
};

// ------------------------------------------------------------------ the rest

export const serviceCommands: Record<string, Cmd> = {
  systemctl,
  'systemd-analyze': analyze,
  // The old command still works on RHEL: it passes the request to systemctl.
  service: (s, [name, verb, ...more], stdin) => {
    if (!name || !['start', 'stop', 'restart', 'status'].includes(verb) || more.length)
      throw 'usage: service NAME start|stop|restart|status';
    const full = `${name.replace(/\.service$/, '')}.service`;
    const notice = `Redirecting to /bin/systemctl ${verb} ${full}\n`;
    return notice + systemctl(s, [verb, full], stdin);
  },
  journalctl: (s, a) => {
    let u = '',
      n = Infinity;
    for (let i = 0; i < a.length; i += 2) {
      if (a[i] === '-u' || a[i] === '-t') u = (a[i + 1] ?? '').replace(/\.service$/, '');
      else if (a[i] === '-n' && Number(a[i + 1]) > 0) n = Number(a[i + 1]);
      else throw 'supported: journalctl [-u UNIT] [-n N]';
    }
    return (s.journal ?? [])
      .filter((x) => !u || x.u === u)
      .slice(-n)
      .map((x) => `${x.t}\n`)
      .join('');
  },
  crontab: (s, a, stdin) => {
    let user = currentUser(s);
    if (a[0] === '-u') {
      if (!isRoot(s)) throw 'must be privileged to use -u';
      user = a[1] ?? '';
      a = a.slice(2);
    }
    if (!/^[a-z_][\w-]*$/.test(user)) throw 'invalid user';
    const path = `/var/spool/cron/${user}`,
      op = a[0];
    const current = () => {
      try {
        return read(s, path);
      } catch (e) {
        if (e !== 'No such file or directory') throw e;
        return '';
      }
    };
    if (op === '-l') {
      const table = current();
      if (!table) throw `no crontab for ${user}`;
      return table;
    }
    if (op === '-e') {
      s.edit = { path, root: isRoot(s), text: current() };
      return '';
    }
    if (!op) throw 'usage: crontab -l | -e | FILE';
    write(s, path, op === '-' ? stdin : read(s, op));
    return '';
  },
};

/** Ports opened by socket units, used by ss, lsof and nc. */
export { activeListeners };

/** A connection to a socket unit's port starts its service. */
export function activate(s: State, port: string) {
  const listener = activeListeners(s).find((l) => l.port === port);
  if (!listener) return false;
  try {
    startUnit(s, unit(s, listener.service));
  } catch {
    // The connection is accepted by systemd even when the service then fails.
  }
  return true;
}
