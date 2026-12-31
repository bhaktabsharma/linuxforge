// Turns a command line into a syntax tree. Nothing is executed here.

export type Part =
  | { type: 'text'; text: string; quoted: boolean }
  | { type: 'var'; name: string; quoted: boolean }
  | { type: 'sub'; list: List; quoted: boolean };
export type Word = { parts: Part[]; source: string; start: number };
export type Redirect =
  | { type: 'read'; target: Word }
  | { type: 'write'; fd: 1 | 2 | 'both'; append: boolean; target: Word }
  | { type: 'dup'; fd: 1 | 2; to: 1 | 2 };
export type SimpleCommand = { words: Word[]; redirects: Redirect[] };
export type Join = ';' | '&&' | '||';
export type List = {
  join: Join;
  pipeline: SimpleCommand[];
  /** Ends in &; `source` is then the text that was typed. */
  background?: string;
}[];

const MAX_DEPTH = 16;
const WORD_END = /[\s|&;<>()]/;
const REDIRECT = /&>>|&>|[012]?>&[12]|[012]?>>|[012]?>|<<|0?</y;
const OPERATOR = /&&|\|\||;|\||&/y;
const VARIABLE = /\$([A-Za-z_]\w*|[?#@*$!0-9])/y;
const BRACED = /\$\{([A-Za-z_]\w*|[?0-9])\}/y;

export function parse(source: string): List {
  let at = 0;

  const fail = (why: string): never => {
    throw `syntax error: ${why}`;
  };
  const match = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const found = pattern.exec(source);
    if (found) at += found[0].length;
    return found;
  };
  const skipBlanks = () => {
    while (/\s/.test(source[at] ?? '')) at++;
  };

  /** A sequence of pipelines; inside $( ) it ends at the closing parenthesis. */
  function list(depth: number): List {
    const result: List = [];
    let join: Join = ';';
    let pipeline: SimpleCommand[] = [];
    let command: SimpleCommand = { words: [], redirects: [] };
    const isEmpty = () => !command.words.length && !command.redirects.length;
    let start = at;
    const endCommand = (before: string) => {
      if (isEmpty()) fail(`unexpected '${before}'`);
      pipeline.push(command);
      command = { words: [], redirects: [] };
    };

    for (;;) {
      skipBlanks();
      if (at >= source.length) {
        if (depth) fail("missing ')'");
        break;
      }
      if (source[at] === ')') {
        if (!depth) fail("unexpected ')'");
        at++;
        break;
      }
      if (source[at] === '#') {
        at = source.length;
        continue;
      }
      const redirection = match(REDIRECT);
      if (redirection) {
        command.redirects.push(redirect(redirection[0], depth));
        continue;
      }
      const operator = match(OPERATOR)?.[0];
      if (operator === '|') endCommand('|');
      else if (operator) {
        endCommand(operator);
        const item: List[number] = { join, pipeline };
        if (operator === '&') item.background = source.slice(start, at - 1).trim();
        result.push(item);
        pipeline = [];
        join = operator === '&' ? ';' : (operator as Join);
        start = at;
      } else if (source[at] === '(') fail('subshells and arrays are not simulated yet');
      else command.words.push(word(depth));
    }

    if (!isEmpty()) pipeline.push(command);
    else if (pipeline.length) fail("missing command after '|'");
    else if (join !== ';') fail(`missing command after '${join}'`);
    if (pipeline.length) result.push({ join, pipeline });
    return result;
  }

  function redirect(op: string, depth: number): Redirect {
    if (op === '<<') fail('here-documents (<<) are not simulated yet');
    const dup = op.match(/^([012]?)>&([12])$/);
    if (dup) {
      if (dup[1] === '0') fail(`unsupported redirection '${op}'`);
      return { type: 'dup', fd: dup[1] === '2' ? 2 : 1, to: dup[2] === '2' ? 2 : 1 };
    }
    skipBlanks();
    if (at >= source.length || WORD_END.test(source[at])) fail(`missing file name after '${op}'`);
    const target = word(depth);
    if (op.endsWith('<')) return { type: 'read', target };
    if (op.startsWith('0')) fail(`unsupported redirection '${op}'`);
    const fd = op.startsWith('&') ? 'both' : op.startsWith('2') ? 2 : 1;
    return { type: 'write', fd, append: op.endsWith('>>'), target };
  }

  function word(depth: number): Word {
    const start = at;
    const parts: Part[] = [];
    const text = (value: string, quoted: boolean) => {
      const last = parts.at(-1);
      if (last?.type === 'text' && last.quoted === quoted) last.text += value;
      else parts.push({ type: 'text', text: value, quoted });
    };
    while (at < source.length && !WORD_END.test(source[at])) {
      const c = source[at];
      if (c === '\\') {
        if (at + 1 >= source.length) fail('trailing backslash');
        text(source[at + 1], true);
        at += 2;
      } else if (c === "'") {
        const end = source.indexOf("'", at + 1);
        if (end < 0) fail("unterminated '");
        text(source.slice(at + 1, end), true);
        at = end + 1;
      } else if (c === '"') doubleQuoted(parts, text, depth);
      else if (c === '$') dollar(parts, text, false, depth);
      else if (c === '`') fail('backticks are not supported; use $( )');
      else {
        text(c, false);
        at++;
      }
    }
    return { parts, source: source.slice(start, at), start };
  }

  function doubleQuoted(parts: Part[], text: (v: string, q: boolean) => void, depth: number) {
    at++;
    text('', true); // so that "" still counts as an argument
    while (at < source.length && source[at] !== '"') {
      const c = source[at];
      if (c === '\\' && '$`"\\'.includes(source[at + 1] ?? ' ')) {
        text(source[at + 1], true);
        at += 2;
      } else if (c === '$') dollar(parts, text, true, depth);
      else if (c === '`') fail('backticks are not supported; use $( )');
      else {
        text(c, true);
        at++;
      }
    }
    if (at >= source.length) fail('unterminated "');
    at++;
  }

  function dollar(
    parts: Part[],
    text: (v: string, q: boolean) => void,
    quoted: boolean,
    depth: number
  ) {
    if (source.startsWith('$((', at)) fail('arithmetic $(( )) is not simulated yet');
    if (source.startsWith('$(', at)) {
      if (depth >= MAX_DEPTH) fail('substitutions nested too deeply');
      at += 2;
      parts.push({ type: 'sub', list: list(depth + 1), quoted });
      return;
    }
    if (source.startsWith('${', at)) {
      const braced = match(BRACED) ?? fail('only the ${NAME} form is supported');
      parts.push({ type: 'var', name: braced[1], quoted });
      return;
    }
    const variable = match(VARIABLE);
    if (variable) parts.push({ type: 'var', name: variable[1], quoted });
    else {
      text('$', quoted);
      at++;
    }
  }

  return list(0);
}
