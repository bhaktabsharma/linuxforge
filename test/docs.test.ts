import { test, expect } from 'vitest';
import { initial, run, commands } from '../src/engine';
import { docs } from '../src/docs';
const out = (l: string) => run(initial(), l).output;
test('every command has a manual entry', () =>
  expect(Object.keys(commands).filter((c) => !docs.has(c))).toEqual([]));
test('text and help tools', () => {
  expect(out('grep Failed /var/log/auth.log | cut -d " " -f10 | sort | uniq -c')).toBe(
    '      3 203.0.113.9\n'
  );
  expect(out('wc -l /var/log/auth.log')).toBe('4 /var/log/auth.log\n');
  expect(out('head -n1 /etc/hosts')).toBe('127.0.0.1 localhost\n');
  expect(out('head /etc/shadow')).toContain('Permission denied');
  expect(out('help ls')).toContain('man ls');
  expect(out('command -v cd')).toBe('cd\n');
});
