import { describe, expect, test } from 'vitest';
import { out, play } from './helpers';

const lines = [
  "echo alpha > top; echo Beta >> top; echo 'gamma delta' >> top; echo a.b >> top; echo 'x|y' >> top",
  'mkdir d; echo alpha2 > d/f; echo nothing > d/g; ln -s top link',
];
const grep = (command: string) => play(...lines, command);

describe('grep options', () => {
  test.each([
    ['grep -i beta top', 'Beta\n'],
    ['grep -v a top', 'x|y\n'],
    ['grep -n mm top', '3:gamma delta\n'],
    ['grep -c a top', '4\n'],
    ['grep -vc a top', '1\n'],
    ['grep -r alpha', 'd/f:alpha2\ntop:alpha\n'],
    ['grep -rn alpha .', './d/f:1:alpha2\n./top:1:alpha\n'],
    ['grep -R alpha d/', 'd/f:alpha2\n'],
    ['grep -r alpha top', 'alpha\n'],
    ['cat top | grep -in BETA', '2:Beta\n'],
  ])('%s', (command, expected) => expect(grep(command).output).toBe(expected));
});

describe('grep patterns follow GNU basic and extended syntax', () => {
  test.each([
    ["grep 'a.b' top", 'a.b\n'],
    ["grep 'a\\.b' top", 'a.b\n'],
    ["grep 'x|y' top", 'x|y\n'],
    ["grep -E 'alph|delt' top", 'alpha\ngamma delta\n'],
    ["grep 'alph\\|delt' top", 'alpha\ngamma delta\n'],
    ["grep -E 'm{2}' top", 'gamma delta\n'],
    ["grep 'm\\{2\\}' top", 'gamma delta\n'],
    ["grep '^[[:upper:]]' top", 'Beta\n'],
    ["grep 'a$' top", 'alpha\nBeta\ngamma delta\n'],
    ["grep '\\<delta\\>' top", 'gamma delta\n'],
    ["grep -E '(m)\\1a' top", 'gamma delta\n'],
    ["grep -E '*Bet' top", 'Beta\n'],
  ])('%s', (command, expected) => expect(grep(command).output).toBe(expected));
});

describe('grep exit status', () => {
  test.each([
    ['grep alpha top', 0],
    ['grep zzz top', 1],
    ['grep alpha nofile', 2],
    ['grep alpha top nofile', 2],
    ["grep '[' top", 2],
    ["grep -E '(' top", 2],
    ['grep -z alpha top', 2],
    ['grep', 2],
  ])('%s', (command, status) => expect(grep(command).status).toBe(status));
});

test('unreadable files are reported and the search continues', () => {
  const r = play('mkdir -p p/q; echo key > p/q/s; echo key > p/r; chmod 000 p/q', 'grep -r key p');
  expect(r.output).toBe('grep: p/q: Permission denied\np/r:key\n');
  expect(r.status).toBe(2);
  expect(out('grep root /etc/shadow')).toBe('grep: /etc/shadow: Permission denied\n');
});
