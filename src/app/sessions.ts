// Terminal tabs: each has its own directory, variables and history on one shared machine.
import { complete, initial, run, type State } from '../engine';

export type Session = Pick<
  State,
  'cwd' | 'vars' | 'history' | 'status' | 'umask' | 'aliases' | 'jobs' | 'lastJob' | 'logins'
>;

export const sessionOf = (s: State): Session => ({
  cwd: s.cwd,
  vars: s.vars,
  history: s.history,
  status: s.status,
  umask: s.umask,
  aliases: s.aliases,
  jobs: s.jobs,
  lastJob: s.lastJob,
  logins: s.logins,
});

/** A new tab is a fresh login shell. */
export const newSession = () => sessionOf(initial());

/**
 * Run a line. The first tab's session lives in the saved state; other tabs pass their own.
 * `after` is the machine as this tab now sees it, which lesson checks read.
 */
export function runInSession(shared: State, session: Session | undefined, line: string) {
  const result = run({ ...shared, ...session }, line);
  const { edit, ...after } = result.state;
  return {
    after: after as State,
    shared: (session ? { ...after, ...sessionOf(shared) } : after) as State,
    session: session && sessionOf(after),
    chunks: result.chunks,
    edit,
  };
}

export const completeInSession = (shared: State, session: Session | undefined, line: string) =>
  complete({ ...shared, ...session }, line);

/** Replace the partial name at the end of a line with a suggestion. */
export function applySuggestion(line: string, name: string) {
  const word = /[^\s|>;&<()]*$/.exec(line)![0];
  const stem = word.slice(word.lastIndexOf('/') + 1);
  return line.slice(0, line.length - stem.length) + name + (name.endsWith('/') ? '' : ' ');
}

export function suggestions(shared: State, session: Session | undefined, line: string) {
  if (!/[^\s|>;&<()]$/.test(line)) return [];
  const completion = completeInSession(shared, session, line);
  if (completion.list.length) return completion.list.slice(0, 8);
  if (completion.line === line) return [];
  return [
    completion.line
      .trimEnd()
      .split(/[\s|>;&<()/]+(?!$)/)
      .pop()!,
  ];
}
