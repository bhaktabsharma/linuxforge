import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
test('permissions', () => {
  expect(out('chmod 4755 /etc/hosts')).toContain('Operation not permitted');
  expect(out('umask 077; touch a; ls -l a')).toContain('-rw------- student');
  expect(out('sudo touch /tmp/r; rm /tmp/r')).toContain('Operation not permitted');
  expect(
    out(
      'sudo touch /srv/g; sudo chown root:wheel /srv/g; sudo chmod 640 /srv/g; cat /srv/g; echo $?'
    )
  ).toBe('0\n');
  expect(out('chown root /home/student')).toContain('Operation not permitted');
  expect(out('sudo chmod u+s,o+t /srv; ls -l /')).toContain('drwsr-xr-t root root srv');
});
