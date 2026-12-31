// Word expansion: ~, variables, $( ), word splitting and wildcards, as Bash orders them.
import { get } from './filesystem';
import type { List, Part, Word } from './parser';
import { can } from './permissions';
import type { State } from './types';

/** Runs the commands inside $( ) and returns their standard output. */
export type Substitute = (list: List) => string;
/** `pattern` is `text` with every literal wildcard character escaped. */
type Field = { text: string; pattern: string };

/** PID of the simulated login shell. */
const SHELL_PID = '1200';

export const variable = (s: State, name: string) =>
  Object.hasOwn(s.vars, name) ? s.vars[name].v : '';

function lookup(s: State, name: string) {
  if (name === '?') return String(s.status);
  if (name === '#') return '0';
  if (name === '$') return SHELL_PID;
  if (name === '!') return String(s.lastJob ?? '');
  if (name === '0') return 'bash';
  return /^[\d@*]$/.test(name) ? '' : variable(s, name);
}

const valueOf = (s: State, part: Exclude<Part, { type: 'text' }>, substitute: Substitute) =>
  part.type === 'var' ? lookup(s, part.name) : substitute(part.list).replace(/\n+$/, '');

const startsWithTilde = (word: Word) => {
  const first = word.parts[0];
  return (
    first?.type === 'text' &&
    !first.quoted &&
    (first.text.startsWith('~/') || (first.text === '~' && word.parts.length === 1))
  );
};

/** Expand one word into zero or more arguments. */
export function expandWord(s: State, word: Word, substitute: Substitute): string[] {
  const fields: Field[] = [];
  let field: Field | undefined;
  const add = (text: string, quoted: boolean) => {
    field ??= { text: '', pattern: '' };
    field.text += text;
    field.pattern += text.replace(quoted ? /[*?\\]/g : /\\/g, '\\$&');
  };
  const split = () => {
    if (field) fields.push(field);
    field = undefined;
  };

  word.parts.forEach((part, i) => {
    if (part.type === 'text') {
      let text = part.text;
      if (i === 0 && startsWithTilde(word)) {
        add(variable(s, 'HOME'), true);
        text = text.slice(1);
      }
      add(text, part.quoted);
      return;
    }
    const value = valueOf(s, part, substitute);
    if (part.quoted) add(value, true);
    else
      value.split(/([ \t\n]+)/).forEach((piece, n) => {
        if (n % 2) split();
        else if (piece) add(piece, false);
      });
  });
  split();
  return fields.flatMap((f) => glob(s, f));
}

/** The value in NAME=value: expanded, but never split or matched against files. */
export function expandValue(s: State, word: Word, substitute: Substitute): string {
  return word.parts
    .map((part, i) => {
      if (part.type !== 'text') return valueOf(s, part, substitute);
      return !i && !part.quoted && /^~(\/|$)/.test(part.text)
        ? variable(s, 'HOME') + part.text.slice(1)
        : part.text;
    })
    .join('');
}

const hasWildcard = (pattern: string) => /[*?]/.test(pattern.replace(/\\./g, ''));

export function globToRegExp(pattern: string) {
  const source = pattern.replace(/\\(.)|([*?])|([.+^${}()|[\]\\])/g, (_, literal, wild, other) => {
    if (wild) return wild === '*' ? '.*' : '.';
    return (literal ?? other).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  });
  return new RegExp(`^${source}$`);
}

/** Wildcards are matched in the last part of a path only. */
function glob(s: State, { text, pattern }: Field): string[] {
  const cut = pattern.lastIndexOf('/') + 1;
  const name = pattern.slice(cut);
  if (!hasWildcard(name) || hasWildcard(pattern.slice(0, cut))) return [text];
  const dir = text.slice(0, text.lastIndexOf('/') + 1);
  try {
    const n = get(s, dir || '.');
    if (!n.dir || !can(s, n, 4)) return [text];
    const matcher = globToRegExp(name);
    const hits = Object.keys(n.kids)
      .filter((k) => matcher.test(k) && (name.startsWith('.') || !k.startsWith('.')))
      .sort();
    return hits.length ? hits.map((k) => dir + k) : [text];
  } catch {
    return [text];
  }
}
