// su, exit, who and visudo.
import { parseArgs } from '../core/args';
import { account } from '../core/login';
import { isRoot } from '../core/permissions';
import { parseSudoers, sudoersFiles } from '../core/sudoers';
import type { Cmd, State } from '../core/types';
import { openEditor } from './system';

/** Queue a new shell for `user`, after checking that the account may have one. */
export function startShell(s: State, user: string, full: boolean) {
  const found = account(s, user);
  if (!found) throw `user ${user} does not exist`;
  if (/\/(nologin|false)$/.test(found[6])) throw 'This account is currently not available.';
  s.switchTo = { user, full };
  return '';
}

const leave: Cmd = (s) => {
  if (!s.logins?.length) return 'This is the login shell; the simulator keeps it open.\n';
  s.switchTo = { leave: true };
  return 'logout\n';
};

export const identityCommands: Record<string, Cmd> = {
  su: (s, args) => {
    const full = args[0] === '-' || args[0] === '-l';
    const [user = 'root', ...extra] = full ? args.slice(1) : args;
    if (extra.length || user.startsWith('-')) throw 'supported: su [-] [USER]';
    // Real su asks for that user's password, which the simulator does not have.
    if (!isRoot(s)) throw `Authentication failure (no passwords here; use sudo su - ${user})`;
    return startShell(s, user, full);
  },
  exit: leave,
  logout: leave,
  who: () => 'student  pts/0        2026-12-28 09:01 (10.0.0.5)\n',
  visudo: (s, args) => {
    const { o, files } = parseArgs(args, 'c', 'f');
    if (files.length) throw 'usage: visudo [-c] [-f FILE]';
    if (!isRoot(s)) throw 'Permission denied';
    if ('c' in o) {
      const targets = o.f
        ? [[o.f, sudoersFiles(s).find(([p]) => p === o.f)?.[1]]]
        : sudoersFiles(s);
      return targets
        .map(([path, text]) => {
          if (text === undefined) throw `${path}: No such file or directory`;
          const { badLine } = parseSudoers(text!);
          if (badLine) throw `${path}: syntax error near line ${badLine}`;
          return `${path}: parsed OK\n`;
        })
        .join('');
    }
    openEditor(s, o.f ?? '/etc/sudoers');
    s.edit!.check = 'sudoers';
    return '';
  },
};
