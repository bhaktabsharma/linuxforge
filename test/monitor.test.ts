import { describe, expect, it } from 'vitest';
import { run } from '../src/engine';
import { play } from './helpers';

const out = (...lines: string[]) => play(...lines).output;
const INSTALL = [
  'sudo sed -i s/enabled=0/enabled=1/ /etc/yum.repos.d/forge-extras.repo',
  'sudo dnf install -y htop',
];

describe('htop', () => {
  it('is not found until the package is installed', () => {
    const before = play('htop');
    expect(before.status).toBe(127);
    expect(before.output).toContain('command not found');
    expect(play('which htop').status).toBe(1);
  });

  it('lists processes, busiest first, after installation', () => {
    const text = out(...INSTALL, 'htop');
    expect(text).toContain('Simulated snapshot');
    expect(text.indexOf('kworkerd')).toBeLessThan(text.indexOf('systemd'));
    expect(out(...INSTALL, 'htop -u root')).not.toContain('kworkerd');
    expect(out(...INSTALL, 'which htop')).toBe('/usr/bin/htop\n');
  });
});

describe('vmstat', () => {
  it('repeats the sample for the requested count', () => {
    const rows = out('vmstat 1 3')
      .split('\n')
      .filter((l) => /^\s*\d/.test(l));
    expect(rows).toHaveLength(3);
    expect(rows[0].trim().split(/\s+/)).toHaveLength(17);
    expect(out('vmstat x')).toContain('usage');
  });
});

describe('lsof', () => {
  it('shows other users’ sockets only to root', () => {
    expect(out('lsof -i :22')).toBe('');
    expect(play('lsof -i :22').status).toBe(1);
    const text = out('sudo lsof -i :22');
    expect(text).toMatch(/sshd\s+640\s+root\s+3u\s+IPv4 TCP \*:22 \(LISTEN\)/);
    expect(text).toContain('->10.0.0.5:40210 (ESTABLISHED)');
  });

  it('agrees with ss and with the running processes', () => {
    expect(out('lsof -p 1666')).toContain('TCP *:4444 (LISTEN)');
    const after = play('kill 1666');
    expect(run(after.state, 'ss -tln').output).not.toContain('4444');
    expect(run(after.state, 'sudo lsof -i :4444').output).toBe('');
  });

  it('finds the process using a file', () => {
    expect(out('lsof /tmp/.x/kworkerd')).toContain('kworkerd');
    expect(out('lsof /no/such')).toContain('No such file');
  });
});
