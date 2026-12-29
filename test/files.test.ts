import { test, expect } from 'vitest';
import { initial, run, relink } from '../src/engine';
const out = (l: string) => run(initial(), l).output;
test('links, moves and copies', () => {
  expect(out('echo x > a; ln a h; ln -s a s; rm a; cat h')).toBe('x\n');
  expect(out('echo x > a; ln -s a s; rm a; cat s')).toContain('No such file');
  expect(out('ln -s l l; cat l')).toContain('Too many levels');
  expect(out('mkdir d; mv d d/e')).toContain('into itself');
  expect(out('mkdir -p d/e; echo y > d/e/f; cp -r d c; cat c/e/f')).toBe('y\n');
  expect(out('ln /etc/hosts h')).toContain('Operation not permitted');
  expect(out('mkdir d; touch d/f; rmdir d')).toContain('not empty');
  expect(out('mv /etc/hosts .')).toContain('Permission denied');
});
test('hard links survive saving', () => {
  const s = relink(JSON.parse(JSON.stringify(run(initial(), 'echo x > a; ln a h').state)));
  expect(run(s, 'echo z >> h; cat a').output).toBe('x\nz\n');
});
