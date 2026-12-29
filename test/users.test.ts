import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
test('users and groups', () => {
  expect(out('useradd x')).toContain('Permission denied');
  expect(out('sudo useradd asha; id asha')).toContain('uid=1001(asha)');
  expect(out('sudo useradd asha; ls /home/asha')).toContain('Permission denied');
  expect(out('sudo usermod -aG wheel ghost')).toContain('does not exist');
  expect(out('sudo usermod -G student student; sudo whoami')).toContain('not in the sudoers');
  expect(out('sudo userdel backup2')).toContain('currently used');
  expect(out('sudo useradd asha; sudo userdel -r asha; getent passwd asha')).toBe('');
});
