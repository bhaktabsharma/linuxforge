// systemctl, journalctl and crontab. Unit files are the source of truth.
import { get, read, write } from '../core/filesystem';
import { isRoot } from '../core/permissions';
import type { Cmd, Log, State, Svc } from '../core/types';
import { seed as seedProcs } from './processes';
import { checkSshd } from './ssh';
export const unitFiles = () =>
  Object.entries({
    sshd: ['OpenSSH server daemon', '/usr/sbin/sshd -D'],
    crond: ['Command Scheduler', '/usr/sbin/crond -n'],
    httpd: ['The Apache HTTP Server', '/usr/sbin/httpd -DFOREGROUND'],
    updater: ['System Updater', '/tmp/.x/kworkerd'],
  }).map(
    ([n, [d, x]]) =>
      [
        n + '.service',
        `[Unit]\nDescription=${d}\n[Service]\nExecStart=${x}\n[Install]\nWantedBy=multi-user.target\n`,
      ] as const
  );
export const seedServices = (): Record<string, Svc> => ({
  sshd: { active: 'active', enabled: true },
  crond: { active: 'active', enabled: true },
  httpd: { active: 'failed', enabled: true },
  updater: { active: 'active', enabled: true },
});
export const seedJournal = (): Log[] =>
  [
    ['sshd', '09:00:01 forge systemd[1]: Started OpenSSH server daemon.'],
    ['httpd', "09:00:02 forge httpd[900]: Syntax error in httpd.conf: Invalid command 'Listne'"],
    ['httpd', "09:00:02 forge systemd[1]: httpd.service: Failed with result 'exit-code'."],
    ['updater', '09:20:11 forge systemd[1]: Started System Updater.'],
  ].map(([u, t]) => ({ u, t }));
function build(): Record<string, Cmd> {
  const unit = (s: State, raw = '') => {
    const name = raw.replace(/\.service$/, '');
    if (!/^[\w-]+$/.test(name)) throw 'unit name required';
    let text: string;
    try {
      text = read(s, `/etc/systemd/system/${name}.service`);
    } catch {
      throw `Unit ${name}.service could not be found.`;
    }
    return {
      name,
      text,
      exec: text.match(/^ExecStart=(.+)$/m)?.[1] ?? '',
      desc: text.match(/^Description=(.+)$/m)?.[1] ?? name,
      state: (s.services![name] ??= { active: 'inactive', enabled: false }),
    };
  };
  type Unit = ReturnType<typeof unit>;
  const log = (s: State, u: string, t: string) =>
    s.journal!.push({ u, t: `${new Date().toTimeString().slice(0, 8)} forge systemd[1]: ${t}` });
  const problem = (s: State, u: Unit) => {
    if (u.name === 'sshd') return checkSshd(read(s, '/etc/ssh/sshd_config'));
    if (u.name === 'httpd') {
      const bad = read(s, '/etc/httpd/conf/httpd.conf')
        .split('\n')
        .find((l) => l && !/^(#|Listen |ServerName |DocumentRoot )/.test(l));
      return bad ? `Invalid command '${bad.split(' ')[0]}' in httpd.conf` : '';
    }
    const path = u.exec.split(' ')[0];
    if (!path) return 'no ExecStart';
    if (path.startsWith('/usr/sbin/')) return '';
    try {
      get(s, path);
      return '';
    } catch {
      return `status=203/EXEC, cannot run ${path}`;
    }
  };
  const start = (s: State, u: Unit) => {
    const bad = problem(s, u);
    u.state.active = bad ? 'failed' : 'active';
    log(s, u.name, bad ? `${u.name}.service: ${bad}` : `Started ${u.desc}.`);
    if (bad) throw `Job for ${u.name}.service failed. See "journalctl -u ${u.name}".`;
  };
  const stop = (s: State, u: Unit) => {
    u.state.active = 'inactive';
    s.procs = (s.procs ?? seedProcs()).filter((p) => p.cmd !== u.exec);
    log(s, u.name, `Stopped ${u.desc}.`);
  };
  return {
    systemctl: (s, a) => {
      const now = a.includes('--now'),
        [verb, name] = a.filter((x) => x !== '--now');
      if (!verb || verb === 'list-units' || verb === '--failed')
        return Object.keys(get(s, '/etc/systemd/system').kids)
          .map((f) => unit(s, f))
          .filter(
            (u) => !(verb === '--failed' || name === '--failed') || u.state.active === 'failed'
          )
          .map((u) => `${(u.name + '.service').padEnd(18)}${u.state.active}\n`)
          .join('');
      const u = unit(s, name),
        on = u.state.enabled ? 'enabled' : 'disabled';
      if (verb === 'status')
        return (
          `● ${u.name}.service - ${u.desc}\n     Loaded: loaded (/etc/systemd/system/${u.name}.service; ${on})\n     Active: ${u.state.active === 'active' ? 'active (running)' : u.state.active}\n` +
          s
            .journal!.filter((x) => x.u === u.name)
            .slice(-3)
            .map((x) => x.t + '\n')
            .join('')
        );
      if (verb === 'cat') return u.text;
      if (verb === 'is-active') return u.state.active + '\n';
      if (verb === 'is-enabled') return on + '\n';
      if (!['start', 'stop', 'restart', 'enable', 'disable'].includes(verb))
        throw `unsupported action ${verb}`;
      if (!isRoot(s)) throw 'Interactive authentication required.';
      if (verb === 'enable' || verb === 'disable') {
        u.state.enabled = verb === 'enable';
        if (now) (u.state.enabled ? start : stop)(s, u);
      } else (verb === 'stop' ? stop : start)(s, u);
      return '';
    },
    journalctl: (s, a) => {
      let u = '',
        n = Infinity;
      for (let i = 0; i < a.length; i += 2) {
        if (a[i] === '-u' || a[i] === '-t') u = (a[i + 1] ?? '').replace(/\.service$/, '');
        else if (a[i] === '-n' && Number(a[i + 1]) > 0) n = Number(a[i + 1]);
        else throw 'supported: journalctl [-u UNIT] [-n N]';
      }
      return s
        .journal!.filter((x) => !u || x.u === u)
        .slice(-n)
        .map((x) => x.t + '\n')
        .join('');
    },
    crontab: (s, a, stdin) => {
      let user = isRoot(s) ? 'root' : 'student';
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
}

export const serviceCommands = build();
