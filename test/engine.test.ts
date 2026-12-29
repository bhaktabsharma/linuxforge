import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
import { missions } from '../src/missions';
const play = (...l: string[]) =>
  l.reduce(
    (a, c) => {
      const r = run(a.state, c);
      return { state: r.state, output: r.output };
    },
    { state: initial(), output: '' }
  );
test('hints solve every mission', () => {
  const { state } = play(
    'mkdir ~/evidence',
    'touch ~/evidence/report.txt',
    ...missions.slice(1).map((m) => m.hint)
  );
  expect(missions.every((m) => m.check(state))).toBe(true);
});
test('permissions, pipes, redirects, errors', () => {
  expect(play('cat /etc/shadow').output).toContain('Permission denied');
  expect(play('touch /etc/x').output).toContain('Permission denied');
  expect(play('echo hi > a', 'chmod 000 a', 'cat a').output).toContain('Permission denied');
  expect(play('echo "a | b" >> n', 'cat n | grep a').output).toBe('a | b\n');
  expect(play('constructor').output).toContain('command not found');
  expect(play('rm -r /home').output).toContain('Permission denied');
});
