import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
test('ssh', () => {
  expect(out('ssh student@web01')).toContain('Permission denied');
  expect(
    out('ssh-keygen; ssh-copy-id student@web01; chmod 644 ~/.ssh/id_ed25519; ssh student@web01')
  ).toContain('UNPROTECTED');
  expect(
    out('sudo sed -i s/Port/Prot/ /etc/ssh/sshd_config; sudo systemctl restart sshd')
  ).toContain('failed');
  expect(out('cat /var/log/secure')).toContain('Permission denied');
});
