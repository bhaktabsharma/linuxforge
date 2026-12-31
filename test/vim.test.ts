import { describe, expect, test } from 'vitest';
import { leaveInsert, openVim, positionOf, press, toText, type Vim } from '../src/app/vim';
import { out, play } from './helpers';

/** Press each key; names in <> are special keys. */
function keys(text: string, input: string) {
  let vim: Vim = openVim(text);
  let action: string | undefined;
  for (const [key, name] of input.matchAll(/<(\w+)>|[^]/g))
    ({ vim, action } = press(vim, name ?? key));
  return { vim, action, text: toText(vim.lines) };
}

describe('vi normal and command modes', () => {
  test('moving, deleting, copying, pasting and undo', () => {
    expect(keys('one\ntwo\n', 'x').text).toBe('ne\ntwo\n');
    expect(keys('one\ntwo\n', 'dd').text).toBe('two\n');
    expect(keys('one\ntwo\n', 'yyp').text).toBe('one\none\ntwo\n');
    expect(keys('one\ntwo\n', 'ddp').text).toBe('two\none\n');
    expect(keys('one\ntwo\n', 'ddu').text).toBe('one\ntwo\n');
    expect(keys('one\ntwo\n', 'dd' + 'dd').text).toBe('');
    expect(keys('ab cd\nef\n', 'G').vim).toMatchObject({ row: 1, col: 0 });
    expect(keys('ab cd\nef\n', '$').vim.col).toBe(4);
    expect(keys('ab cd\nef\n', 'w').vim.col).toBe(3);
    expect(keys('ab\ncd\n', '/cd<Enter>').vim).toMatchObject({ row: 1, col: 0 });
  });

  test('insert commands place the cursor', () => {
    expect(keys('abc\n', 'A').vim).toMatchObject({ mode: 'insert', col: 3 });
    expect(keys('abc\n', 'o').vim).toMatchObject({ mode: 'insert', row: 1, col: 0 });
    expect(keys('abc\n', 'O').text).toBe('\nabc\n');
    expect(leaveInsert(keys('abc\n', 'A').vim)).toMatchObject({ mode: 'normal', col: 2 });
    expect(positionOf('ab\ncd', 4)).toEqual({ row: 1, col: 1 });
  });

  test('write and quit commands', () => {
    expect(keys('a\n', ':q<Enter>').action).toBe('quit');
    expect(keys('a\n', 'x:q<Enter>').action).toBeUndefined();
    expect(keys('a\n', 'x:q<Enter>').vim.message).toContain('E37');
    expect(keys('a\n', 'x:q!<Enter>').action).toBe('quit');
    expect(keys('a\n', 'x:wq<Enter>').action).toBe('write-quit');
    expect(keys('a\n', 'x:w<Enter>:q<Enter>').action).toBe('quit');
    expect(keys('a\n', ':nope<Enter>').vim.message).toContain('E492');
    expect(keys('a\n', ':w<Escape>').vim.mode).toBe('normal');
  });
});

describe('pagers and paste', () => {
  test('less opens a viewer on screen and passes text through a pipe', () => {
    expect(play('less /etc/hosts').state.edit).toMatchObject({ mode: 'view' });
    expect(out('less /etc/hosts | grep -c localhost')).toBe('1\n');
    expect(out('echo a | more -N > f', 'cat f')).toBe('     1  a\n');
    expect(play('less').status).toBe(1);
    expect(play('vi ~/x').state.edit).toMatchObject({ mode: 'vi', path: '/home/student/x' });
  });

  test('paste joins columns and lines', () => {
    const setup = ["printf 'a\\nb\\nc\\n' > x", "printf '1\\n2\\n' > y"];
    expect(out(...setup, 'paste x y')).toBe('a\t1\nb\t2\nc\t\n');
    expect(out(...setup, 'paste -d: x y')).toBe('a:1\nb:2\nc:\n');
    expect(out(...setup, 'paste -s -d, x')).toBe('a,b,c\n');
    expect(out(...setup, 'cat x | paste - -')).toBe('a\tb\nc\t\n');
  });
});
