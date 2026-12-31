// Splits a command line into coloured pieces. The pieces always join back to the input.
export type Kind =
  'command' | 'unknown' | 'option' | 'string' | 'variable' | 'operator' | 'comment' | 'plain';
export type Token = { text: string; kind: Kind };

const PATTERN =
  /(\s+)|('[^']*'?|"(?:\\.|[^"\\])*"?)|(\$\{\w*\}?|\$\w+|\$[?!])|(\$\(|2>&1|1>&2|>&2|&>>|&>|2>>|2>|>>|&&|\|\||[|;<>()&])|((?<!\S)#.*)|((?:\\.|[^\s'"$|;&<>()\\])+)|(.)/g;

/** Operators after which the next word is a command name. */
const STARTS_COMMAND = new Set(['|', '||', '&&', ';', '(', '$(', '&']);

export function highlight(line: string, isCommand: (name: string) => boolean): Token[] {
  let expectCommand = true;
  return [...line.matchAll(PATTERN)].map(
    ([text, space, string, variable, operator, comment, word]) => {
      let kind: Kind = 'plain';
      if (space) return { text, kind };
      if (comment) kind = 'comment';
      else if (operator) {
        kind = 'operator';
        expectCommand = STARTS_COMMAND.has(operator);
      } else if (variable) {
        kind = 'variable';
        expectCommand = false;
      } else if (string) {
        kind = 'string';
        expectCommand = false;
      } else if (word && expectCommand && !/^\w+=/.test(word)) {
        kind = isCommand(word) ? 'command' : 'unknown';
        expectCommand = word === 'sudo';
      } else if (word?.startsWith('-')) kind = 'option';
      return { text, kind };
    }
  );
}
