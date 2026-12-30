// find and locate.
import { globToRegExp } from '../core/expand';
import { get, modifiedAt, sizeOf, walk } from '../core/filesystem';
import { warn } from '../core/report';
import type { Cmd, Node } from '../core/types';

type Test = (name: string, n: Node) => boolean;

function parseTests(args: string[]): Test[] {
  const tests: Test[] = [];
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    const value = args[i + 1] ?? '';
    const amount = parseInt(value.slice(1));
    if (key === '-name') {
      const pattern = globToRegExp(value);
      tests.push((name) => pattern.test(name));
    } else if (key === '-type' && /^[fdl]$/.test(value))
      tests.push((_, n) => value === (n.dir ? 'd' : n.link !== undefined ? 'l' : 'f'));
    else if (key === '-size' && /^[+-]\d+c$/.test(value))
      tests.push((_, n) => (value[0] === '+' ? sizeOf(n) > amount : sizeOf(n) < amount));
    else if (key === '-perm' && /^-[0-7]{3,4}$/.test(value)) {
      const mask = parseInt(value.slice(1), 8);
      tests.push((_, n) => (n.mode & mask) === mask);
    } else if (key === '-mmin' && /^-\d+$/.test(value))
      tests.push((_, n) => Date.now() - modifiedAt(n) < amount * 60_000);
    else throw 'supported: -name PATTERN, -type f|d|l, -size +Nc|-Nc, -perm -MODE, -mmin -N';
  }
  return tests;
}

export const searchCommands: Record<string, Cmd> = {
  find: (s, args) => {
    const hasStart = Boolean(args[0]) && !args[0].startsWith('-');
    const start = hasStart ? args[0] : '.';
    const tests = parseTests(args.slice(hasStart ? 1 : 0));
    let root: Node;
    try {
      root = get(s, start, false);
    } catch (e) {
      throw `'${start}': ${e}`;
    }
    let out = '';
    walk(
      s,
      root,
      start,
      (path, name, n) => {
        if (tests.every((test) => test(name, n))) out += `${path}\n`;
      },
      (path) => warn(s, `'${path}': Permission denied`)
    );
    return out;
  },
  locate: (s, [query]) => {
    if (!query) throw 'usage: locate TEXT';
    let out = '';
    walk(s, s.root, '/', (path) => {
      if (path.includes(query)) out += `${path}\n`;
    });
    if (!out) throw '';
    return out;
  },
};
