// sudo: run one command as root, if the user belongs to the wheel group.
import { asRoot, credentials, isRoot } from '../core/permissions';
import type { Cmd } from '../core/types';
import { docs } from '../docs';

export const sudoCommand =
  (lookup: (name: string) => Cmd | undefined): Cmd =>
  (s, [name, ...args], stdin) => {
    if (!name) throw 'usage: sudo COMMAND';
    // Shell built-ins have no program file, so sudo cannot start them.
    const handler = docs.get(name)?.builtin === 'shell-only' ? undefined : lookup(name);
    if (!handler) throw `${name}: command not found`;
    if (!isRoot(s) && !credentials(s).groups.includes('wheel'))
      throw 'student is not in the sudoers file';
    s.program = name;
    return asRoot(s, () => handler(s, args, stdin));
  };
