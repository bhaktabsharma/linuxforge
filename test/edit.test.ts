import { test, expect } from 'vitest';
import { initial, run, save } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
test('tr, sed, tee and saving', () => {
  expect(out('echo ab | tr a-z A-Z')).toBe('AB\n');
  expect(out('sed s/localhost/x/ /etc/hosts')).toBe('127.0.0.1 x\n');
  expect(out('sed -i s/localhost/x/ /etc/hosts')).toContain('Permission denied');
  expect(out('echo hi | sudo tee /etc/motd; cat /etc/motd')).toBe('hi\nhi\n');
  expect(save(initial(), '/etc/hosts', 'x\n', false).error).toBe('Permission denied');
  expect(save(initial(), '/etc/hosts', 'x\n', true).error).toBe('');
});
