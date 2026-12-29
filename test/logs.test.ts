import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
test('logs and awk', () => {
  expect(out(`sudo awk '/Failed/ {print $9}' /var/log/secure | sort | uniq -c`)).toBe(
    '      2 backup2\n      1 root\n'
  );
  expect(out(`echo a:b | awk -F: '{print $NF}'`)).toBe('b\n');
  expect(out('ausearch -k persist')).toContain('Permission denied');
  expect(out('logger -t x hi; journalctl -t x')).toContain('hi');
});
