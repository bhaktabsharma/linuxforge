// Which user the shell belongs to, and switching with su, sudo -i and exit.
import { variable } from './expand';
import type { State } from './types';

export const LOGIN_USER = 'student';
export const loginUser = (s: State) => s.logins?.at(-1)?.user ?? LOGIN_USER;

export const account = (s: State, user: string) =>
  (s.root.kids.etc?.kids.passwd?.data ?? '')
    .split('\n')
    .map((line) => line.split(':'))
    .find((fields) => fields[0] === user && fields.length === 7);

const exported = (values: Record<string, string>) =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { v, x: true }]));

/** Start or leave a nested shell. Done after the line, as the new shell reads the next one. */
export function applySwitch(s: State) {
  const change = s.switchTo;
  delete s.switchTo;
  if (!change) return;
  if ('leave' in change) {
    const top = s.logins?.at(-1);
    if (!top) return;
    s.logins = s.logins!.slice(0, -1);
    s.cwd = top.cwd;
    s.vars = top.vars;
    return;
  }
  const { user, full } = change;
  const home = account(s, user)?.[5] ?? '/';
  s.logins = [...(s.logins ?? []), { user, cwd: s.cwd, vars: s.vars }];
  const identity = { HOME: home, USER: user, SHELL: '/bin/bash' };
  if (!full) {
    s.vars = { ...s.vars, ...exported(identity) };
    return;
  }
  const path = home.split('/').filter(Boolean);
  let node = s.root;
  for (const part of path) node = node?.kids[part];
  s.cwd = node?.dir ? path : [];
  s.vars = exported({
    ...identity,
    PATH:
      user === 'root'
        ? '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin'
        : '/usr/local/bin:/usr/bin',
    PWD: `/${s.cwd.join('/')}`,
  });
}

/** The prompt, ending in # for root as Bash does. */
export const promptOf = (s: State) =>
  `${loginUser(s)}@forge:/${s.cwd.join('/')}${loginUser(s) === 'root' ? '#' : '$'}`;

export const homeOf = (s: State) => variable(s, 'HOME') || '/';
