import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
import { sha256 } from '../src/sha256';
const out = (l: string) => run(initial(), l).output;
test('archives and checksums', () => {
  expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const v = out('cd /srv/data; sha256sum -c SHA256SUMS && echo good');
  expect(v).toContain('config.ini: FAILED');
  expect(v).not.toContain('good');
  expect(out('echo hi > a; gzip a; gunzip a.gz; cat a')).toBe('hi\n');
  expect(out('echo hi > a; tar -cf t.tar a; rm a; tar -xf t.tar; cat a')).toBe('hi\n');
  expect(out('scp /etc/hosts student@web01:h')).toContain('Permission denied');
});
