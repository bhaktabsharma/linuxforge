import { test, expect } from 'vitest';
import { initial, run, upgrade } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
test('services and cron', () => {
  expect(out('systemctl stop sshd')).toContain('authentication required');
  expect(out('sudo systemctl start httpd')).toContain('failed');
  expect(out('sudo systemctl disable --now updater; ps -ef')).not.toContain('kworkerd');
  expect(out('cat /var/spool/cron/root')).toContain('Permission denied');
});
test('old saves gain the new files', () => {
  const s = initial();
  delete s.v;
  delete s.services;
  delete s.root.kids.var.kids.spool;
  upgrade(s);
  expect(run(s, 'crontab -l').output).toContain('kworkerd');
});
