import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
test('processes', () => {
  expect(out('kill 640')).toContain('not permitted');
  expect(out('sudo kill 1; ps -ef')).toContain('systemd');
  expect(out('kill 1666; ps -ef')).toMatch(/1702\s+1\s/);
  expect(out('renice -5 1200')).toContain('Permission denied');
});
