// grep, with the options -i -v -n -c -r -R -E.
import { parseArgs } from '../core/args';
import { get, read } from '../core/filesystem';
import { can } from '../core/permissions';
import { warn } from '../core/report';
import type { Cmd, Node, State } from '../core/types';
import { toRegExpSource } from './regex';

type Source = { label: string; text: string };

const lines = (text: string) => (text ? text.replace(/\n$/, '').split('\n') : []);

/** Every readable file under a directory, in name order. Symbolic links are skipped. */
function filesUnder(s: State, n: Node, label: string, found: Source[]) {
  if (!can(s, n, 4) || (n.dir && !can(s, n, 1))) {
    warn(s, `${label || '.'}: Permission denied`, 2);
    return;
  }
  if (!n.dir) {
    found.push({ label, text: n.data });
    return;
  }
  const base = label && label.replace(/\/?$/, '/');
  for (const [name, child] of Object.entries(n.kids).sort(([a], [b]) => (a < b ? -1 : 1)))
    if (child.link === undefined) filesUnder(s, child, base + name, found);
}

function gather(s: State, paths: string[], recursive: boolean, stdin: string) {
  const sources: Source[] = [];
  let directory = false;
  const fromStdin = { label: '(standard input)', text: stdin };
  if (!paths.length && !recursive) return { sources: [fromStdin], named: false };

  for (const path of paths.length ? paths : ['']) {
    try {
      if (path === '-') sources.push(fromStdin);
      else if (recursive && get(s, path || '.').dir) {
        directory = true;
        filesUnder(s, get(s, path || '.'), path, sources);
      } else sources.push({ label: path, text: read(s, path) });
    } catch (e) {
      warn(s, `${path}: ${e}`, 2);
    }
  }
  return { sources, named: paths.length > 1 || (recursive && (!paths.length || directory)) };
}

function compile(args: string[]) {
  const { o, files } = parseArgs(args, 'ivncrRE');
  const [pattern, ...paths] = files;
  if (pattern === undefined) throw 'usage: grep [-ivncrE] PATTERN [FILE...]';
  const regex = new RegExp(toRegExpSource(pattern, 'E' in o), 'i' in o ? 'is' : 's');
  return { o, paths, regex };
}

export const grepCommands: Record<string, Cmd> = {
  grep: (s, args, stdin) => {
    let compiled: ReturnType<typeof compile>;
    try {
      compiled = compile(args);
    } catch (e) {
      s.exit = 2;
      throw e instanceof Error ? 'invalid regular expression' : e;
    }
    const { o, paths, regex } = compiled;
    const { sources, named } = gather(s, paths, 'r' in o || 'R' in o, stdin);
    let matched = false;
    let out = '';
    for (const { label, text } of sources) {
      const selected = lines(text)
        .map((line, i) => ({ line, number: i + 1 }))
        .filter(({ line }) => regex.test(line) !== 'v' in o);
      matched ||= selected.length > 0;
      const prefix = named ? `${label}:` : '';
      if ('c' in o) out += `${prefix}${selected.length}\n`;
      else
        for (const { line, number } of selected)
          out += `${prefix}${'n' in o ? `${number}:` : ''}${line}\n`;
    }
    // Status 2 (an error was reported) takes priority over 1 (nothing matched).
    if (!matched) s.exit ??= 1;
    return out;
  },
};
