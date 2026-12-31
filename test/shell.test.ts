import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
import { play } from './helpers';
const out = (...l: string[]) =>
  l.reduce((a, c) => run(a.state, c), { state: initial(), output: '' }).output;
test('variables, PATH and sudo', () => {
  expect(out(`echo "$USER" '$USER'`)).toBe('student $USER\n');
  expect(out('A=1', 'printenv A')).toBe('');
  expect(out('A=1', 'export A', 'printenv A')).toBe('1\n');
  expect(out('PATH=/x', 'ls')).toContain('command not found');
  expect(out('sudo cat /etc/shadow')).toContain('root:');
  expect(out('sudo whoami', 'whoami')).toBe('student\n');
  expect(out('sudo echo hi > /etc/motd')).toContain('Permission denied');
});
test('chaining, status, globs, streams', () => {
  expect(out('false && echo no || echo yes')).toBe('yes\n');
  expect(out('nope', 'echo $?')).toBe('127\n');
  expect(out('A=1; echo "$A"')).toBe('1\n');
  expect(out('touch a.log b.log; echo *.log "*.log"')).toBe('a.log b.log *.log\n');
  expect(out('cat < /etc/hosts')).toContain('localhost');
  expect(out('ls /x 2> e')).toBe('');
  expect(out('echo a &')).toContain('syntax error');
});

test('cd keeps PWD and OLDPWD, and cd - goes back', () => {
  expect(out('echo $PWD')).toBe('/home/student\n');
  expect(out('cd /tmp', 'echo "$PWD $OLDPWD"')).toBe('/tmp /home/student\n');
  expect(out('cd /tmp', 'cd -')).toBe('/home/student\n');
  expect(out('cd /tmp', 'cd -', 'pwd')).toBe('/home/student\n');
  expect(play('cd -').status).toBe(1);
  expect(play('cd -').output).toContain('OLDPWD not set');
  expect(out('echo $(cd /var; pwd)', 'echo $PWD')).toBe('/home/student\n');
});
