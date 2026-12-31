// sudo: run one command as another user, if a rule in sudoers allows it.
import { asUser, credentials, currentUser, isRoot } from '../core/permissions';
import { allows, rulesFor, type Rule } from '../core/sudoers';
import type { Cmd, State } from '../core/types';
import { docs } from '../docs';
import { startShell } from './identity';

const describe = (rule: Rule) =>
  `    (${rule.runas}) ${rule.nopasswd ? 'NOPASSWD: ' : ''}${rule.commands.join(', ')}\n`;

function rules(s: State) {
  const { user, groups } = credentials(s, currentUser(s));
  const found = rulesFor(s, user, groups);
  if (!found.length) throw `${user} is not in the sudoers file`;
  return found;
}

export const sudoCommand =
  (lookup: (name: string) => Cmd | undefined): Cmd =>
  (s, args, stdin) => {
    let target = 'root';
    let rest = args;
    if (rest[0] === '-l') {
      const list = rules(s).map(describe).join('');
      return `User ${currentUser(s)} may run the following commands on forge:\n${list}`;
    }
    if (rest[0] === '-u') {
      target = rest[1] ?? '';
      rest = rest.slice(2);
    }
    const shell = rest[0] === '-i' || rest[0] === '-s';
    const [name, ...commandArgs] = shell ? ['su', ...rest.slice(1)] : rest;
    if (!name) throw 'usage: sudo [-u USER] COMMAND, sudo -i, sudo -l';
    // Shell built-ins have no program file, so sudo cannot start them.
    const handler = docs.get(name)?.builtin === 'shell-only' ? undefined : lookup(name);
    if (!handler) throw `${name}: command not found`;
    if (!isRoot(s) && !rules(s).some((r) => allows(r, target, name, commandArgs)))
      throw `Sorry, user ${currentUser(s)} is not allowed to execute '${name}' as ${target} on forge.`;
    if (shell) return startShell(s, target, rest[0] === '-i');
    s.program = name;
    return asUser(s, target, () => handler(s, commandArgs, stdin));
  };
