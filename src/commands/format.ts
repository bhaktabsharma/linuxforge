// printf and cal.
import { warn } from '../core/report';
import type { Cmd, State } from '../core/types';

const ESCAPES: Record<string, string> = {
  n: '\n',
  t: '\t',
  r: '\r',
  a: '\x07',
  '\\': '\\',
  '"': '"',
};
const escape = (text: string) => text.replace(/\\([ntra\\"])/g, (_, c: string) => ESCAPES[c]);
const CONVERSION = /%(%|([-+ 0]*)(\d{0,3})(?:\.(\d{0,3}))?([sbdiuxXoc]))/g;

function convert(s: State, value: string | undefined, spec: RegExpExecArray) {
  const [, , flags, width, precision, type] = spec;
  let text = value ?? '';
  let sign = '';
  if (type === 'b') text = escape(text);
  else if (type === 'c') text = text.slice(0, 1);
  else if (type !== 's') {
    let n = Number(text || 0);
    if (!Number.isInteger(n)) {
      warn(s, `${text}: invalid number`);
      n = 0;
    }
    const radix = { x: 16, X: 16, o: 8 }[type] ?? 10;
    text = Math.abs(n)
      .toString(radix)
      .padStart(Number(precision ?? 0), '0');
    if (type === 'X') text = text.toUpperCase();
    sign = n < 0 ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '';
  }
  if ('sb'.includes(type) && precision !== undefined) text = text.slice(0, Number(precision));
  const size = Number(width);
  if (flags.includes('-')) return (sign + text).padEnd(size);
  if (flags.includes('0') && !'sbc'.includes(type))
    return sign + text.padStart(size - sign.length, '0');
  return (sign + text).padStart(size);
}

const printf: Cmd = (s, args) => {
  const [format, ...values] = args[0] === '--' ? args.slice(1) : args;
  if (format === undefined) throw 'usage: printf FORMAT [ARGUMENTS]';
  if (format === '-v') throw '-v is not simulated';
  const template = escape(format);
  let next = 0;
  let output = '';
  // Like Bash, repeat the format until every argument has been used.
  do {
    const before = next;
    let last = 0;
    for (const match of template.matchAll(CONVERSION)) {
      output += template.slice(last, match.index);
      output += match[1] === '%' ? '%' : convert(s, values[next++], match);
      last = match.index + match[0].length;
    }
    output += template.slice(last);
    if (next === before) break;
  } while (next < values.length && output.length < 100_000);
  return output;
};

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = 'Su Mo Tu We Th Fr Sa';

const centre = (text: string, width: number) =>
  text.padStart(Math.floor((width + text.length) / 2)).padEnd(width);

/** One month as lines of equal width: title, weekdays and six weeks. */
function month(year: number, index: number, title: string) {
  const first = new Date(Date.UTC(year, index, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const cells = [...Array(first).fill(''), ...Array.from({ length: days }, (_, i) => `${i + 1}`)];
  const weeks = Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => (cells[week * 7 + day] ?? '').padStart(2)).join(' ')
  );
  return [centre(title, WEEKDAYS.length), WEEKDAYS, ...weeks];
}

const trimmed = (lines: string[]) =>
  lines
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n+$/, '') + '\n';

const cal: Cmd = (_, args) => {
  const now = new Date();
  const numbers = args.map(Number);
  if (args.length > 2 || numbers.some((n) => !Number.isInteger(n)))
    throw 'usage: cal [[MONTH] YEAR]';
  const year = numbers.at(-1) ?? now.getFullYear();
  // Before 1753 real cal switches to the Julian calendar, which is not simulated.
  if (year < 1753 || year > 9999) throw 'year must be 1753 to 9999';
  if (args.length !== 1) {
    const m = args.length ? numbers[0] : now.getMonth() + 1;
    if (m < 1 || m > 12) throw `illegal month value: use 1-12`;
    return trimmed(month(year, m - 1, `${MONTHS[m - 1]} ${year}`));
  }
  const all = MONTHS.map((name, i) => month(year, i, name));
  const rows = [0, 3, 6, 9].map((start) =>
    all[start].map((_, line) => [0, 1, 2].map((i) => all[start + i][line]).join('  '))
  );
  return trimmed([centre(`${year}`, 64), '', ...rows.flat()]);
};

export const formatCommands: Record<string, Cmd> = { printf, cal };
