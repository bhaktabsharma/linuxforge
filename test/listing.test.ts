import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { out } from './helpers';

beforeAll(() => vi.useFakeTimers({ now: Date.UTC(2026, 11, 29, 10, 0) }));
afterAll(() => vi.useRealTimers());

test('ls -l shows mode, links, owner, group, size, date and name', () => {
  expect(out('echo hello > a; ln a b; ln -s a s', 'ls -l')).toBe(
    [
      'total 8',
      '-rw-r--r-- 2 student student 6 Dec 29 10:00 a',
      '-rw-r--r-- 2 student student 6 Dec 29 10:00 b',
      'lrwxrwxrwx 1 student student 1 Dec 29 10:00 s -> a',
      '',
    ].join('\n')
  );
});

test('old files show the year instead of the time', () => {
  vi.setSystemTime(Date.UTC(2027, 11, 1));
  expect(out('ls -l /etc/hosts')).toBe('-rw-r--r-- 1 root root 20 Dec 28  2026 /etc/hosts\n');
  vi.setSystemTime(Date.UTC(2026, 11, 29, 10, 0));
});

test('ls prints columns on the terminal and one name per line elsewhere', () => {
  expect(out('ls /srv')).toBe('capture.pcap  data\n');
  expect(out('ls /srv | wc -l')).toBe('2\n');
  expect(out('ls /srv > o', 'cat o')).toBe('capture.pcap\ndata\n');
});

test('several operands get headings, and a missing one does not stop the rest', () => {
  expect(out('ls /nope /etc/hosts /srv')).toBe(
    "ls: cannot access '/nope': No such file or directory\n/etc/hosts\n\n/srv:\ncapture.pcap  data\n"
  );
});
