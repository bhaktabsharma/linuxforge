import { describe, expect, it } from 'vitest';
import { nextElapse, normalized, parseCalendar, systemdTime } from '../src/core/calendar';
import { initial, run, upgrade } from '../src/engine';
import { play } from './helpers';

/** A lab after some setup lines, with a helper that keeps its state between commands. */
function lab(...script: string[]) {
  let { state } = play(...script);
  const sh = (line: string) => {
    const result = run(state, line);
    state = result.state;
    return result.output;
  };
  return Object.assign(sh, { state: () => state });
}

const FIX = 'sudo sed -i s/report-dbd/report-db/ /etc/systemd/system/report-db.service';

describe('dependencies', () => {
  it('fails a unit whose requirement fails, then starts both after the repair', () => {
    const sh = lab();
    expect(sh('sudo systemctl start report')).toContain(
      'A dependency job for report.service failed'
    );
    expect(sh('journalctl -u report-db')).toContain('report-dbd');
    sh(FIX);
    expect(sh('sudo systemctl start report')).toBe('');
    expect(sh('systemctl is-active report report-db')).toBe('active\nactive\n');
    expect(sh('ps -ef')).toContain('/usr/local/bin/report-run');
  });

  it('stops the units that require a stopped unit', () => {
    const sh = lab(FIX, 'sudo systemctl start report');
    sh('sudo systemctl stop report-db');
    expect(sh('systemctl is-active report')).toBe('inactive\n');
    expect(sh('ps -ef')).not.toContain('report-run');
  });

  it('brings dependents back after a restart', () => {
    const sh = lab(FIX, 'sudo systemctl start report');
    sh('sudo systemctl restart report-db');
    expect(sh('systemctl is-active report report-db')).toBe('active\nactive\n');
  });

  it('draws the dependency tree of the default target', () => {
    const tree = lab()('systemctl list-dependencies');
    expect(tree).toMatch(/^multi-user\.target\n/);
    expect(tree).toMatch(/● .*sshd\.service/);
    expect(tree).toContain('timers.target');
  });

  it('changes the default target as root', () => {
    const sh = lab();
    expect(sh('systemctl set-default graphical.target')).toContain('authentication required');
    sh('sudo systemctl set-default graphical.target');
    expect(sh('systemctl get-default')).toBe('graphical.target\n');
    expect(sh('sudo systemctl set-default sshd')).toContain('not a target');
  });
});

describe('processes and services', () => {
  it('marks a service failed when its main process is killed', () => {
    const sh = lab('sudo kill -9 812');
    expect(sh('systemctl is-active crond')).toBe('failed\n');
    sh('sudo systemctl start crond');
    expect(sh('pgrep -l crond')).toContain('crond');
  });

  it('reports inactive units with status 3 and static units as static', () => {
    expect(play('systemctl status hello').status).toBe(3);
    expect(play('systemctl status nothing').status).toBe(4);
    expect(play('systemctl is-enabled backup.service').output).toBe('static\n');
    expect(play('sudo systemctl enable backup.service').output).toContain('no [Install] section');
  });

  it('redirects the service command to systemctl', () => {
    expect(play('service sshd status').output).toMatch(
      /^Redirecting to \/bin\/systemctl status sshd\.service\n● sshd\.service/
    );
  });
});

describe('sockets and timers', () => {
  it('starts a socket-activated service on the first connection', () => {
    const sh = lab('sudo systemctl start hello.socket');
    expect(sh('sudo ss -tlnp')).toContain('*:7777 users:(("systemd"))');
    expect(sh('systemctl is-active hello')).toBe('inactive\n');
    expect(sh('nc -zv localhost 7777')).toContain('succeeded');
    expect(sh('systemctl is-active hello')).toBe('active\n');
  });

  it('lists an enabled timer with its next run', () => {
    const sh = lab();
    expect(sh('systemctl list-timers')).toContain('0 timers listed');
    sh('sudo systemctl enable --now backup.timer');
    expect(sh('systemctl list-timers')).toMatch(/00:00:00 UTC\s+backup\.timer\s+backup\.service/);
  });

  it('runs a oneshot service and leaves it inactive', () => {
    const sh = lab('sudo systemctl start backup');
    expect(sh('journalctl -u backup')).toContain('Finished Back up the practice data.');
    expect(sh('systemctl is-active backup')).toBe('inactive\n');
  });
});

describe('calendar expressions', () => {
  const from = new Date('2026-12-31T10:15:30Z');
  const next = (expression: string) => systemdTime(nextElapse(parseCalendar(expression), from));

  it('finds the next matching time', () => {
    expect(next('minutely')).toBe('Thu 2026-12-31 10:16:00 UTC');
    expect(next('hourly')).toBe('Thu 2026-12-31 11:00:00 UTC');
    expect(next('daily')).toBe('Fri 2027-01-01 00:00:00 UTC');
    expect(next('weekly')).toBe('Mon 2027-01-04 00:00:00 UTC');
    expect(next('monthly')).toBe('Fri 2027-01-01 00:00:00 UTC');
    expect(next('*-*-* 02:30:00')).toBe('Fri 2027-01-01 02:30:00 UTC');
    expect(next('Sat,Sun 09:00')).toBe('Sat 2027-01-02 09:00:00 UTC');
  });

  it('normalises and rejects', () => {
    expect(normalized(parseCalendar('Mon..Fri 18:00'))).toBe('Mon,Tue,Wed,Thu,Fri *-*-* 18:00:00');
    expect(() => parseCalendar('25:00')).toThrow();
    expect(() => parseCalendar('someday')).toThrow();
  });
});

describe('at', () => {
  it('queues, shows and removes a job', () => {
    const sh = lab();
    expect(sh("echo '/usr/bin/date' | at now + 5 minutes")).toContain('job 1 at ');
    expect(sh('atq')).toMatch(/^1\t.* a student\n$/);
    expect(sh('at -c 1')).toContain('/usr/bin/date');
    expect(sh('atrm 1')).toBe('');
    expect(sh('atq')).toBe('');
  });

  it('keeps other users’ jobs private and rejects bad input', () => {
    const sh = lab('echo id | sudo at noon');
    expect(sh('atq')).toBe('');
    expect(sh('sudo atq')).toContain(' a root');
    expect(sh('atrm 1')).toContain('Cannot find jobid 1');
    expect(sh('echo id | at sometime')).toContain('Garbled time');
    expect(sh('at noon')).toContain('through a pipe');
  });

  it('warns when atd is stopped', () => {
    const sh = lab('sudo systemctl stop atd');
    expect(sh('echo id | at noon')).toContain('No atd running');
  });
});

describe('unit files', () => {
  it('verifies the broken report database unit', () => {
    expect(play('systemd-analyze verify report-db').output).toContain('not executable');
    expect(play('systemd-analyze verify sshd').output).toBe('');
  });

  it('adds the new units to an older saved lab', () => {
    const old = initial();
    old.v = 16;
    delete old.root.kids.etc.kids.systemd.kids.system.kids['report.service'];
    delete old.services!.atd;
    upgrade(old);
    expect(run(old, 'systemctl is-active atd').output).toBe('active\n');
    expect(run(old, 'systemctl cat report').output).toContain('Requires=report-db.service');
  });
});
