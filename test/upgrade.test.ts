import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { relink, run, upgrade, type State } from '../src/engine';

/** A lab saved by v0.16.0, as it sat in localStorage. */
function load(): State {
  const file = new URL('./fixtures/lab-saved-by-v0.16.json', import.meta.url);
  const state = JSON.parse(readFileSync(file, 'utf8')) as State;
  relink(state);
  upgrade(state);
  return state;
}

test('a lab saved by v0.16 keeps its work and gains the new files', () => {
  const state = load();
  const output = (line: string) => run(state, line).output;
  expect(output('cat keep.txt hard soft')).toBe('keep\nkeep\nkeep\n');
  expect(output('echo more >> hard; cat keep.txt')).toBe('keep\nmore\n');
  expect(output('umask')).toBe('0027\n');
  expect(output('printenv CASE')).toBe('42\n');
  expect(output('id asha')).toContain('asha');
  expect(output('systemctl is-enabled updater')).toBe('disabled\n');
  expect(output('rpm -q nginx-core')).toContain('nginx-core');
  expect(output('ls ~/nope 2>/dev/null')).toBe('');
  expect(output('ls -l keep.txt')).toContain('2 student student');
});
