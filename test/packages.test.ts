import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
test('packages', () => {
  expect(out('dnf install -y nginx')).toContain('superuser');
  expect(out('sudo dnf install -y report-agent')).toContain('nothing provides');
  expect(out('sudo dnf install -y htop')).toContain('Unable to find');
  expect(out('dnf check-update; echo $?')).toContain('100');
  expect(out('sudo dnf reinstall -y coreutils; rpm -V coreutils; echo $?')).toBe('Complete!\n0\n');
});
