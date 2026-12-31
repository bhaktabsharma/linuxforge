// The normal and command-line modes of vi. Insert mode is ordinary typing in a text box,
// so it works with every keyboard, and only these two modes are modelled here.

export type Vim = {
  lines: string[];
  row: number;
  col: number;
  mode: 'normal' | 'insert' | 'command';
  /** Text typed after : or / while in command mode, including that character. */
  command: string;
  /** First key of a two-key command such as dd. */
  pending: string;
  register: string[];
  undo: { lines: string[]; row: number; col: number }[];
  search: string;
  /** The text as last written, to refuse :q with unsaved changes. */
  written: string;
  message: string;
};

export type Action = 'write' | 'quit' | 'write-quit' | undefined;

/** The file contents for a list of lines: every line ends in a newline. */
export const toText = (lines: string[]) =>
  lines.length === 1 && !lines[0] ? '' : `${lines.join('\n')}\n`;
export const toLines = (text: string) => text.replace(/\n$/, '').split('\n');

export const openVim = (text: string): Vim => ({
  lines: toLines(text),
  row: 0,
  col: 0,
  mode: 'normal',
  command: '',
  pending: '',
  register: [],
  undo: [],
  search: '',
  written: toText(toLines(text)),
  message: 'NORMAL — press i to type, :wq to save and quit',
});

const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));

/** Keep the cursor on a character, as normal mode does. */
function place(vim: Vim, row: number, col: number): Vim {
  const r = clamp(row, vim.lines.length - 1);
  return { ...vim, row: r, col: clamp(col, Math.max(0, vim.lines[r].length - 1)) };
}

/** Save an undo point, then change the lines. */
function change(vim: Vim, lines: string[], row: number, col: number): Vim {
  const undo = [...vim.undo, { lines: vim.lines, row: vim.row, col: vim.col }].slice(-100);
  return place({ ...vim, lines: lines.length ? lines : [''], undo }, row, col);
}

function insert(vim: Vim, lines: string[], row: number, col: number): Vim {
  const changed = change(vim, lines, row, col);
  // In insert mode the cursor may sit just past the last character.
  return {
    ...changed,
    col: clamp(col, lines[row].length),
    mode: 'insert',
    message: '-- INSERT --',
  };
}

function find(vim: Vim): Vim {
  if (!vim.search) return vim;
  for (let step = 0; step <= vim.lines.length; step++) {
    const row = (vim.row + step) % vim.lines.length;
    const col = vim.lines[row].indexOf(vim.search, step === 0 ? vim.col + 1 : 0);
    if (col >= 0) return place({ ...vim, message: `/${vim.search}` }, row, col);
  }
  return { ...vim, message: `E486: Pattern not found: ${vim.search}` };
}

function execute(vim: Vim, typed: string): { vim: Vim; action?: Action } {
  const done = { ...vim, mode: 'normal' as const, command: '', message: '' };
  if (typed[0] === '/') return { vim: find({ ...done, search: typed.slice(1) || vim.search }) };
  const command = typed.slice(1).trim();
  const modified = toText(vim.lines) !== vim.written;
  if (/^\d+$/.test(command)) return { vim: place(done, Number(command) - 1, 0) };
  if (command === 'w')
    return { vim: { ...done, written: toText(vim.lines), message: 'written' }, action: 'write' };
  if (command === 'wq' || command === 'x' || command === 'wq!')
    return { vim: { ...done, written: toText(vim.lines) }, action: 'write-quit' };
  if (command === 'q!') return { vim: done, action: 'quit' };
  if (command === 'q')
    return modified
      ? { vim: { ...done, message: 'E37: No write since last change (add ! to override)' } }
      : { vim: done, action: 'quit' };
  return { vim: { ...done, message: `E492: Not an editor command: ${command}` } };
}

function normal(vim: Vim, key: string): Vim {
  const { lines, row, col } = vim;
  const line = lines[row];
  const pending = vim.pending + key;
  const state = { ...vim, pending: '', message: '' };
  const splice = (at: number, remove: number, ...add: string[]) => [
    ...lines.slice(0, at),
    ...add,
    ...lines.slice(at + remove),
  ];

  if (vim.pending) {
    if (pending === 'gg') return place(state, 0, 0);
    if (pending === 'dd') return change({ ...state, register: [line] }, splice(row, 1), row, 0);
    if (pending === 'yy') return { ...state, register: [line], message: '1 line yanked' };
    return state;
  }
  switch (key) {
    case 'h':
    case 'ArrowLeft':
    case 'Backspace':
      return place(state, row, col - 1);
    case 'l':
    case 'ArrowRight':
    case ' ':
      return place(state, row, col + 1);
    case 'j':
    case 'ArrowDown':
    case 'Enter':
      return place(state, row + 1, col);
    case 'k':
    case 'ArrowUp':
      return place(state, row - 1, col);
    case '0':
      return place(state, row, 0);
    case '$':
      return place(state, row, line.length);
    case 'w': {
      const next = /\s\S/.exec(line.slice(col));
      return next ? place(state, row, col + next.index + 1) : place(state, row + 1, 0);
    }
    case 'b': {
      const before = line.slice(0, col).trimEnd();
      return col ? place(state, row, before.lastIndexOf(' ') + 1) : place(state, row - 1, Infinity);
    }
    case 'G':
      return place(state, lines.length - 1, 0);
    case 'g':
    case 'd':
    case 'y':
      return { ...state, pending: key };
    case 'x':
      return line
        ? change(state, splice(row, 1, line.slice(0, col) + line.slice(col + 1)), row, col)
        : state;
    case 'p':
    case 'P': {
      if (!vim.register.length) return state;
      const at = key === 'p' ? row + 1 : row;
      return change(state, splice(at, 0, ...vim.register), at, 0);
    }
    case 'u': {
      const last = vim.undo.at(-1);
      if (!last) return { ...state, message: 'Already at oldest change' };
      return { ...state, ...last, undo: vim.undo.slice(0, -1) };
    }
    case 'n':
      return find(state);
    case ':':
    case '/':
      return { ...state, mode: 'command', command: key, message: key };
    case 'i':
      return insert(state, lines, row, col);
    case 'a':
      return insert(state, lines, row, line ? col + 1 : 0);
    case 'I':
      return insert(state, lines, row, line.length - line.trimStart().length);
    case 'A':
      return insert(state, lines, row, line.length);
    case 'o':
      return insert(state, splice(row + 1, 0, ''), row + 1, 0);
    case 'O':
      return insert(state, splice(row, 0, ''), row, 0);
    default:
      return state;
  }
}

/** Apply one key in normal or command mode. `key` is a KeyboardEvent.key value. */
export function press(vim: Vim, key: string): { vim: Vim; action?: Action } {
  if (vim.mode === 'command') {
    if (key === 'Enter') return execute(vim, vim.command);
    if (key === 'Escape') return { vim: { ...vim, mode: 'normal', command: '', message: '' } };
    const command =
      key === 'Backspace'
        ? vim.command.slice(0, -1)
        : key.length === 1
          ? vim.command + key
          : vim.command;
    return { vim: { ...vim, command, message: command, mode: command ? 'command' : 'normal' } };
  }
  if (key === 'Escape') return { vim: { ...vim, pending: '', message: '' } };
  return { vim: normal(vim, key) };
}

/** Leave insert mode, stepping the cursor back onto a character. */
export const leaveInsert = (vim: Vim): Vim =>
  place({ ...vim, mode: 'normal', message: '' }, vim.row, vim.col - 1);

/** Positions in the whole text, for the text box cursor. */
export const offsetOf = (lines: string[], row: number, col: number) =>
  lines.slice(0, row).reduce((n, line) => n + line.length + 1, 0) + col;

export function positionOf(text: string, offset: number) {
  const before = text.slice(0, offset).split('\n');
  return { row: before.length - 1, col: before.at(-1)!.length };
}
