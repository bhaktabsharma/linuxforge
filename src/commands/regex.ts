// Translates GNU grep patterns (basic and extended) into JavaScript regular expressions.

const CLASSES: Record<string, string> = {
  alnum: 'A-Za-z0-9',
  alpha: 'A-Za-z',
  blank: ' \\t',
  cntrl: '\\x00-\\x1f\\x7f',
  digit: '0-9',
  graph: '!-~',
  lower: 'a-z',
  print: ' -~',
  punct: '!-\\/:-@\\[-`{-~',
  space: '\\s',
  upper: 'A-Z',
  xdigit: '0-9A-Fa-f',
};

const literal = (c: string) => c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** Read a [...] expression starting at `start`; backslash is literal inside it. */
function bracket(pattern: string, start: number) {
  let i = start + 1;
  let out = '[';
  if (pattern[i] === '^') {
    out += '^';
    i++;
  }
  for (let first = true; i < pattern.length; first = false) {
    if (pattern[i] === ']' && !first) return { source: `${out}]`, end: i };
    const named = /^\[:([a-z]+):\]/.exec(pattern.slice(i));
    if (named) {
      if (!Object.hasOwn(CLASSES, named[1])) throw `invalid character class: ${named[1]}`;
      out += CLASSES[named[1]];
      i += named[0].length;
      continue;
    }
    const c = pattern[i++];
    out += c === '\\' || c === ']' || c === '[' || (c === '^' && first) ? `\\${c}` : c;
  }
  throw 'Unmatched [';
}

export function toRegExpSource(pattern: string, extended: boolean): string {
  const out: string[] = [];
  const groups: number[] = [];
  /** Where the last repeatable item starts in `out`; -1 when there is none. */
  let atom = -1;
  let repeated = false;

  const push = (source: string) => {
    atom = out.length;
    repeated = false;
    out.push(source);
  };
  const boundary = (source: string) => {
    atom = -1;
    out.push(source);
  };
  const repeat = (quantifier: string, written: string) => {
    if (atom < 0) {
      // With nothing to repeat, GNU grep ignores it in -E and matches it literally otherwise.
      if (!extended) push(literal(written));
      return;
    }
    // Stacked repeats (a**) are valid in grep but not in JavaScript.
    if (repeated) out.splice(atom, out.length - atom, `(?:${out.slice(atom).join('')})`);
    out.push(quantifier);
    repeated = true;
  };

  for (let i = 0; i < pattern.length; i++) {
    let c = pattern[i];
    let special = extended && '+?{(|)'.includes(c);
    if (c === '\\') {
      const next = pattern[++i];
      if (next === undefined) throw 'Trailing backslash';
      if ('+?{(|)}'.includes(next)) {
        c = next;
        special = !extended;
        if (!special) {
          push(literal(c));
          continue;
        }
      } else {
        if (next === '<') boundary('\\b(?=\\w)');
        else if (next === '>') boundary('\\b(?<=\\w)');
        else if (next === 'b' || next === 'B') boundary(`\\${next}`);
        else if (/[wWsS1-9]/.test(next)) push(`\\${next}`);
        else push(literal(next));
        continue;
      }
    }

    if (c === '.') push('.');
    else if (c === '[') {
      const { source, end } = bracket(pattern, i);
      push(source);
      i = end;
    } else if (c === '*') repeat('*', '*');
    else if (c === '^') {
      const anchor = extended || !out.length || /^(\(|\|)$/.test(out.at(-1)!);
      if (anchor) boundary('^');
      else push('\\^');
    } else if (c === '$') {
      const rest = pattern.slice(i + 1);
      if (extended || !rest || rest.startsWith('\\)') || rest.startsWith('\\|')) boundary('$');
      else push('\\$');
    } else if (special && (c === '+' || c === '?')) repeat(c, c);
    else if (special && c === '{') {
      const close = extended ? '}' : '\\}';
      const end = pattern.indexOf(close, i + 1);
      const body = end < 0 ? '' : pattern.slice(i + 1, end);
      const counts = /^(\d*)(,?)(\d*)$/.exec(body);
      if (counts && (counts[1] || counts[3]) && atom >= 0) {
        const [, min, comma, max] = counts;
        repeat(`{${min || 0}${comma}${max}}`, '{');
        i = end + close.length - 1;
      } else if (extended) push('\\{');
      else throw 'Invalid content of \\{\\}';
    } else if (special && c === '(') {
      groups.push(out.length);
      boundary('(');
    } else if (special && c === ')') {
      const start = groups.pop();
      if (start === undefined) {
        if (!extended) throw 'Unmatched ) or \\)';
        push('\\)');
        continue;
      }
      out.push(')');
      atom = start;
      repeated = false;
    } else if (special && c === '|') boundary('|');
    else push(literal(c));
  }
  if (groups.length) throw 'Unmatched ( or \\(';
  return out.join('');
}
