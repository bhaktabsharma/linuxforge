import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
const set =
  'sudo nmcli con mod ens3 ipv4.gateway 192.168.56.1; sudo nmcli con mod ens3 ipv4.dns 192.168.56.2';
test('networking', () => {
  expect(out('ping -c 1 example.com')).toContain('Name or service not known');
  expect(out(set + '; ping -c 1 198.51.100.10')).toContain('Unreachable');
  expect(out(set + '; sudo nmcli con up ens3; ping -c 1 example.com')).toContain('0% packet loss');
  expect(out('nmcli con up ens3')).toContain('Insufficient');
});
