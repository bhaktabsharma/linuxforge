// Commands that open a file on screen (less, more, vi) or join files (paste).
import { parseArgs } from '../core/args';
import { parts, read } from '../core/filesystem';
import { isRoot } from '../core/permissions';
import type { Cmd, State } from '../core/types';
import { openEditor } from './system';

/** less and more show one screen at a time, but act like cat inside a pipe. */
function pager(name: string): Cmd {
  return (s: State, args, stdin) => {
    const { o, files } = parseArgs(args, 'N');
    if (!files.length && !stdin) throw `missing filename (usage: ${name} FILE)`;
    let text = files.length ? files.map((f) => read(s, f)).join('') : stdin;
    if ('N' in o)
      text = text
        .replace(/\n$/, '')
        .split('\n')
        .map((line, i) => `${String(i + 1).padStart(6)}  ${line}\n`)
        .join('');
    if (!s.tty) return text;
    const path = files.length
      ? files.map((f) => `/${parts(s, f).join('/')}`).join(', ')
      : '(standard input)';
    s.edit = { path, root: isRoot(s), text, mode: 'view' };
    return '';
  };
}

const vi: Cmd = (s, [path]) => {
  if (!path) throw 'usage: vi FILE';
  openEditor(s, path);
  s.edit!.mode = 'vi';
  return '';
};

const DELIMITERS: Record<string, string> = { t: '\t', n: '\n', '0': '', '\\': '\\' };

const paste: Cmd = (s, args, stdin) => {
  const { o, files } = parseArgs(args, 's', 'd');
  const delimiters = (o.d ?? '\t').match(/\\.|[^]/g) ?? ['\t'];
  const delimiter = (i: number) => {
    const d = delimiters[i % delimiters.length];
    return d.length > 1 ? (DELIMITERS[d[1]] ?? d[1]) : d;
  };
  const join = (fields: string[]) =>
    fields.reduce((line, field, i) => (i ? line + delimiter(i - 1) + field : field), '');
  const lines = (text: string) => (text ? text.replace(/\n$/, '').split('\n') : []);

  // Every "-" takes the next line of the same input in turn.
  const input = lines(stdin);
  const names = files.length ? files : ['-'];
  const columns = names.map((f) => (f === '-' ? undefined : lines(read(s, f))));
  if ('s' in o) return columns.map((column) => `${join(column ?? input)}\n`).join('');

  let output = '';
  const at = columns.map(() => 0);
  for (;;) {
    let more = false;
    const row = columns.map((column, i) => {
      const value = column ? column[at[i]++] : input.shift();
      if (value !== undefined) more = true;
      return value ?? '';
    });
    if (!more) return output;
    output += `${join(row)}\n`;
  }
};

export const viewerCommands: Record<string, Cmd> = {
  less: pager('less'),
  more: pager('more'),
  vi,
  vim: vi,
  paste,
};
