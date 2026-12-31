import { describe, expect, test } from 'vitest';
import { allows, parseSudoers } from '../src/core/sudoers';
import { initial, promptOf, run, save } from '../src/engine';
import { out, play } from './helpers';

const asha = ['sudo useradd asha'];
const rule = (line: string) => `echo '${line}' | sudo tee /etc/sudoers.d/rule > /dev/null`;
/** Run the setup, then open a shell as asha. */
const asAsha = (...setup: string[]) => [...asha, ...setup, 'sudo su - asha'];

describe('su and root shells', () => {
  test('sudo -i gives a root shell until exit', () => {
    const root = play('sudo -i').state;
    expect(promptOf(root)).toBe('root@forge:/root#');
    expect(out('sudo -i', 'whoami; echo $HOME')).toBe('root\n/root\n');
    expect(out('sudo -i', 'exit', 'whoami; pwd')).toBe('student\n/home/student\n');
    expect(out('exit')).toContain('login shell');
  });

  test('su - gives the other user their own environment', () => {
    expect(out(...asAsha(), 'id -u || id; pwd; echo $USER')).toContain('/home/asha\nasha\n');
    expect(promptOf(play(...asAsha()).state)).toBe('asha@forge:/home/asha$');
    expect(out(...asAsha(), 'touch mine', 'ls -l mine')).toContain('asha');
    expect(out(...asha, 'sudo su asha', 'pwd')).toBe('/home/student\n');
    expect(out(...asha, 'sudo su - asha; whoami')).toBe('student\n');
  });

  test('switching is refused without sudo, or for accounts that may not log in', () => {
    expect(out('su - root')).toContain('Authentication failure');
    expect(out('sudo su - sshd')).toContain('not available');
    expect(out('sudo su - nobody-here')).toContain('does not exist');
    expect(out(...asAsha(), 'sudo whoami')).toContain('asha is not in the sudoers file');
  });
});

describe('sudoers decides what sudo allows', () => {
  test('a rule may name one exact command', () => {
    const lab = asAsha(rule('asha ALL=(root) NOPASSWD: /usr/bin/cat /etc/shadow'));
    expect(out(...lab, 'sudo cat /etc/shadow')).toContain('root:');
    expect(out(...lab, 'sudo cat /etc/gshadow')).toContain("not allowed to execute 'cat'");
    expect(out(...lab, 'sudo -i')).toContain('not allowed');
    expect(out(...lab, 'sudo -l')).toContain('(root) NOPASSWD: /usr/bin/cat /etc/shadow');
  });

  test('group rules and runas lists apply', () => {
    const lab = asAsha(
      'sudo groupadd ops',
      'sudo gpasswd -a asha ops',
      rule('%ops ALL=(sshd) ALL')
    );
    expect(out(...lab, 'sudo -u sshd whoami')).toBe('sshd\n');
    expect(out(...lab, 'sudo whoami')).toContain('not allowed');
    expect(out('sudo -l')).toContain('(ALL) ALL');
  });

  test('a broken file stops sudo, and drop-in names with a dot are ignored', () => {
    expect(out(rule('nonsense'), 'sudo whoami')).toContain('parse error in /etc/sudoers.d/rule');
    expect(out('echo nonsense | sudo tee /etc/sudoers.d/a.bak', 'sudo whoami')).toContain('root');
  });

  test('visudo checks files and refuses to save a bad one', () => {
    expect(out('sudo visudo -c')).toBe('/etc/sudoers: parsed OK\n');
    const opened = run(initial(), 'sudo visudo -f /etc/sudoers.d/x');
    expect(opened.state.edit).toMatchObject({ check: 'sudoers', root: true });
    const bad = save(opened.state, opened.state.edit!.path, 'oops\n', true, 'sudoers');
    expect(bad.error).toContain('syntax error near line 1');
    const good = save(
      opened.state,
      opened.state.edit!.path,
      'asha ALL=(ALL) ALL\n',
      true,
      'sudoers'
    );
    expect(good.error).toBe('');
  });

  test('the parser and matcher', () => {
    expect(parseSudoers('# c\nDefaults x\n%wheel  ALL=(ALL)  ALL\n').rules).toHaveLength(1);
    expect(parseSudoers('a ALL=(ALL) tar\n').badLine).toBe(1);
    const [tar] = parseSudoers('a ALL=/usr/bin/tar\n').rules;
    expect(allows(tar, 'root', 'tar', ['-c'])).toBe(true);
    expect(allows(tar, 'sshd', 'tar', [])).toBe(false);
    expect(allows(tar, 'root', 'cat', [])).toBe(false);
  });
});

describe('groups', () => {
  test('gpasswd keeps group and gshadow in step', () => {
    const lab = ['sudo groupadd audit', 'sudo gpasswd -a student audit'];
    expect(out(...lab, 'getent group audit')).toContain(':student\n');
    expect(out(...lab, 'sudo getent gshadow audit')).toBe('audit:!::student\n');
    expect(out(...lab, 'sudo gpasswd -d student audit', 'sudo getent gshadow audit')).toBe(
      'audit:!::\n'
    );
    expect(out('getent gshadow')).toContain('Permission denied');
    expect(play('sudo gpasswd -d student sshd').status).toBe(1);
  });
});
