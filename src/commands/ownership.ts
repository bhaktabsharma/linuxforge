// chmod, chown and chgrp.
import { get } from '../core/filesystem';
import { applyMode, credentials, currentUser, isRoot } from '../core/permissions';
import { each } from '../core/report';
import type { Cmd, State } from '../core/types';

/** Is there a user or group with this name? */
const known = (s: State, file: 'passwd' | 'group', name: string) =>
  (s.root.kids.etc.kids[file]?.data ?? '').split('\n').some((l) => l.split(':')[0] === name);

export const ownershipCommands: Record<string, Cmd> = {
  chmod: (s, [mode, ...paths]) => {
    if (!mode) throw 'missing operand';
    applyMode(mode, 0); // reject a bad mode once, before touching any file
    return each(s, paths, (path) => {
      const n = get(s, path);
      if (!isRoot(s) && n.owner !== currentUser(s)) throw 'Operation not permitted';
      n.mode = applyMode(mode, n.mode);
    });
  },
  chown: (s, [spec = '', ...paths]) => {
    const [user, group] = spec.split(':');
    if (!isRoot(s)) throw 'Operation not permitted';
    if (user && !known(s, 'passwd', user)) throw `invalid user: '${user}'`;
    if (group && !known(s, 'group', group)) throw `invalid group: '${group}'`;
    return each(s, paths, (path) => {
      const n = get(s, path);
      n.group = group || (n.group ?? n.owner);
      if (user) n.owner = user;
      // Changing ownership clears SUID and SGID on files.
      if (!n.dir) {
        n.mode &= ~0o6000;
        delete n.caps;
      }
    });
  },
  chgrp: (s, [group = '', ...paths]) => {
    if (!known(s, 'group', group)) throw `invalid group: '${group}'`;
    const member = (s.cred ?? credentials(s)).groups.includes(group);
    return each(s, paths, (path) => {
      const n = get(s, path);
      if (!isRoot(s) && (n.owner !== currentUser(s) || !member)) throw 'Operation not permitted';
      n.group = group;
    });
  },
};
