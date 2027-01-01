// Runs a parsed command line: redirections, pipelines, chaining and substitution.
import { notInstalled } from '../commands/packages';
import { registry } from '../commands/registry';
import { expandValue, expandWord, variable } from './expand';
import { get, read, relink, write, writeNode } from './filesystem';
import { parse, type List, type Redirect, type SimpleCommand, type Word } from './parser';
import { applySwitch } from './login';
import { can, credentials, rootCredentials } from './permissions';
import { SERVER_COMMANDS, serverView } from './remote';
import { parseSudoers } from './sudoers';
import type { Chunk, Node, State } from './types';

/** Where standard output or standard error goes. */
type Target = { sink: Chunk[] } | { file: Node };
/** `screen` is the terminal; `out` and `err` differ from it inside $( ). */
type Streams = { out: Chunk[]; err: Chunk[]; screen: Chunk[] };

const ASSIGNMENT = /^([A-Za-z_]\w*)=/;

function send(target: Target, text: string, stream: Chunk['stream']) {
  if (!text) return;
  if ('file' in target) writeNode(target.file, text, true);
  else target.sink.push({ text, stream });
}

const joined = (chunks: Chunk[]) => chunks.map((c) => c.text).join('');

/** Variable, directory, umask and alias changes made inside do not reach the caller. */
function inSubshell<T>(s: State, action: () => T): T {
  const { vars, cwd, umask, aliases } = s;
  s.vars = structuredClone(vars);
  s.cwd = [...cwd];
  s.aliases = { ...aliases };
  try {
    return action();
  } finally {
    Object.assign(s, { vars, cwd, umask, aliases });
  }
}

/** Replace an alias in command position with its text, as Bash does before parsing. */
function expandAliases(line: string, aliases: Record<string, string>, seen: string[] = []) {
  const heads = parse(line)
    .flatMap((item) => item.pipeline)
    .map((command) => command.words[0])
    // A quoted or escaped name is not an alias; `seen` stops alias ls='ls -l' repeating.
    .filter((w) => w && Object.hasOwn(aliases, w.source) && !seen.includes(w.source));
  let result = line;
  for (const word of heads.reverse())
    result =
      result.slice(0, word.start) +
      expandAliases(aliases[word.source], aliases, [...seen, word.source]) +
      result.slice(word.start + word.source.length);
  return result;
}

function runList(s: State, list: List, streams: Streams) {
  for (const { join, pipeline, background } of list) {
    if ((join === '&&' && s.status) || (join === '||' && !s.status)) continue;
    if (background !== undefined) s.background = { command: background };
    let stdin = s.stdin ?? '';
    pipeline.forEach((command, i) => {
      const piped: Chunk[] = [];
      const stdout = { sink: i === pipeline.length - 1 ? streams.out : piped };
      const execute = () => runCommand(s, command, stdin, stdout, streams);
      if (pipeline.length > 1) inSubshell(s, execute);
      else execute();
      stdin = joined(piped);
    });
    if (background !== undefined) finishBackground(s, streams);
  }
}

/** Run the line ssh was given on web01 and bring its output and errors back. */
function runOnServer(s: State, stdin: string) {
  const line = s.remoteLine!;
  delete s.remoteLine;
  const result = run({ ...serverView(s), allowed: SERVER_COMMANDS, stdin }, line);
  s.remote = result.state.root;
  s.exit = result.state.status;
  const text = (stream: Chunk['stream']) =>
    joined(result.chunks.filter((c) => c.stream === stream));
  s.stderr = (s.stderr ?? '') + text('err');
  return text('out');
}

/** Report a job that was started, or that finished at once as most simulated commands do. */
function finishBackground(s: State, streams: Streams) {
  const { command, pid } = s.background!;
  delete s.background;
  const job = s.jobs?.find((j) => j.pid === pid);
  const report = job ? `[${job.id}] ${job.pid}\n` : `[1]+  Done                    ${command}\n`;
  streams.screen.push({ text: report, stream: 'out' });
  s.status = 0;
}

/** Split leading NAME=value words from the command and its arguments. */
function splitAssignments(words: Word[]) {
  const assignments: { name: string; value: Word }[] = [];
  let i = 0;
  for (; i < words.length; i++) {
    const [first, ...rest] = words[i].parts;
    const match = first?.type === 'text' && !first.quoted && first.text.match(ASSIGNMENT);
    if (!match) break;
    const head = { ...first, text: first.text.slice(match[0].length) };
    assignments.push({ name: match[1], value: { ...words[i], parts: [head, ...rest] } });
  }
  return { assignments, words: words.slice(i) };
}

function assign(s: State, name: string, value: string, exported?: boolean) {
  const x = exported ?? (Object.hasOwn(s.vars, name) && s.vars[name].x);
  s.vars[name] = { v: value, x };
}

function runCommand(
  s: State,
  command: SimpleCommand,
  stdin: string,
  stdout: Target,
  streams: Streams
) {
  const { err: errorSink, screen } = streams;
  let stderr: Target = { sink: errorSink };
  let substitutionStatus = 0;
  const substitute = (list: List) => {
    const captured: Chunk[] = [];
    inSubshell(s, () => runList(s, list, { out: captured, err: errorSink, screen }));
    substitutionStatus = s.status;
    return joined(captured);
  };

  // Prefix for error messages: the shell itself until the command starts.
  let program = 'bash';
  let output = '';
  let status = 0;
  const messages: string[] = [];

  const redirect = (r: Redirect) => {
    if (r.type === 'dup') {
      const source = r.to === 1 ? stdout : stderr;
      if (r.fd === 1) stdout = source;
      else stderr = source;
      return;
    }
    const paths = expandWord(s, r.target, substitute);
    program = `bash: ${paths.length === 1 ? paths[0] : r.target.source}`;
    if (paths.length !== 1) throw 'ambiguous redirect';
    if (r.type === 'read') stdin = read(s, paths[0]);
    else {
      const file = write(s, paths[0], '', r.append);
      if (r.fd !== 2) stdout = { file };
      if (r.fd !== 1) stderr = { file };
    }
    program = 'bash';
  };

  try {
    const { assignments, words } = splitAssignments(command.words);
    const [name, ...args] = words.flatMap((w) => expandWord(s, w, substitute));
    command.redirects.forEach(redirect);
    const values = () =>
      assignments.map((a) => ({ name: a.name, value: expandValue(s, a.value, substitute) }));

    if (name === undefined) {
      for (const a of values()) assign(s, a.name, a.value);
      status = substitutionStatus;
    } else {
      // Assignments before a command apply to that command only.
      const temporary = values();
      const saved = temporary.map((a) => [a.name, s.vars[a.name]] as const);
      for (const a of temporary) assign(s, a.name, a.value, true);
      try {
        program = name;
        const spec = registry.get(name);
        const onPath = variable(s, 'PATH').split(':').includes('/usr/bin');
        if (!spec || (!spec.builtin && !onPath) || notInstalled(s, name)) {
          status = 127;
          throw 'command not found';
        }
        if (s.allowed && !s.allowed.includes(name)) {
          status = 127;
          throw `not available on the practice server`;
        }
        s.tty = 'sink' in stdout && stdout.sink === screen;
        output = spec.handler(s, args, stdin);
        if (s.remoteLine !== undefined) output += runOnServer(s, stdin);
        status = s.exit ?? 0;
      } finally {
        for (const [key, before] of saved)
          if (before) s.vars[key] = before;
          else delete s.vars[key];
      }
    }
  } catch (e) {
    status ||= s.exit || 1;
    if (e !== '') messages.push(String(e));
  }

  const prefix = s.program ?? program;
  const errors =
    (s.stderr ?? '') + [...(s.errors ?? []), ...messages].map((m) => `${prefix}: ${m}\n`).join('');
  delete s.stderr;
  delete s.exit;
  delete s.errors;
  delete s.program;
  s.status = status;
  send(stderr, errors, 'err');
  send(stdout, output, 'out');
}

function finish(s: State) {
  applySwitch(s);
  delete s.cred;
  delete s.exit;
  delete s.errors;
  delete s.program;
  delete s.tty;
  delete s.background;
  delete s.niceness;
  return relink(s);
}

export function run(previous: State, line: string) {
  const s = structuredClone(previous);
  delete s.edit;
  s.cred = credentials(s);
  if (line.trim()) s.history = [...s.history, line].slice(-200);
  const screen: Chunk[] = [];
  try {
    const expanded = s.aliases ? expandAliases(line, s.aliases) : line;
    runList(s, parse(expanded), { out: screen, err: screen, screen });
  } catch (e) {
    screen.push({ text: `bash: ${e}\n`, stream: 'err' });
    s.status = 2;
  }
  return { state: finish(s), output: joined(screen), chunks: screen };
}

/** Save from the editor, with the rights the editor was opened with. */
export function save(
  previous: State,
  path: string,
  data: string,
  root: boolean,
  check?: 'sudoers'
) {
  const s = structuredClone(previous);
  const badLine = check && parseSudoers(data).badLine;
  if (badLine) return { state: previous, error: `syntax error near line ${badLine}` };
  s.cred = root ? rootCredentials() : credentials(s);
  try {
    write(s, path, data);
    return { state: finish(s), error: '' };
  } catch (e) {
    return { state: previous, error: String(e) };
  }
}

/** Tab completion for command names and paths. */
export function complete(s: State, line: string) {
  const word = /[^\s|>;&<()]*$/.exec(line)![0];
  const head = line.slice(0, line.length - word.length);
  const cut = word.lastIndexOf('/') + 1;
  const dir = word.slice(0, cut);
  const stem = word.slice(cut);
  let names: string[] = [];
  if (/(^|[;&|(])\s*$/.test(head) && !dir)
    names = [...registry.keys()].filter((c) => c.startsWith(stem)).map((c) => c + ' ');
  else
    try {
      const n = get(s, dir || '.');
      if (n.dir && can(s, n, 4))
        names = Object.entries(n.kids)
          .filter(([k]) => k.startsWith(stem) && (stem.startsWith('.') || !k.startsWith('.')))
          .map(([k, v]) => k + (v.dir ? '/' : ' '));
    } catch {
      // Nothing to complete inside a path that cannot be opened.
    }
  if (!names.length) return { line, list: [] as string[] };
  let common = names[0];
  for (const n of names) while (!n.startsWith(common)) common = common.slice(0, -1);
  const list = names.length > 1 ? names.map((x) => x.trim()).sort() : [];
  return { line: head + dir + common, list };
}
