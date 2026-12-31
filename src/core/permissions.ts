// Unix permission checks. Owner bits apply to the owner, group bits to members of
// the file's group, "other" bits to everyone else.
import { account, loginUser } from './login';
import type { Acl, Cred, Node, State } from './types';

const ROOT: Cred = { user: 'root', groups: ['root'] };

/** A user's identity, including supplementary groups from /etc/group. */
export function credentials(s: State, user = loginUser(s)): Cred {
  if (user === 'root') return rootCredentials();
  const groups = (s.root.kids.etc?.kids.group?.data ?? '')
    .split('\n')
    .map((line) => line.split(':'));
  const gid = account(s, user)?.[3];
  const primary = groups.find((fields) => fields[2] === gid)?.[0] ?? user;
  const supplementary = groups
    .filter((fields) => fields[0] !== primary && fields[3]?.split(',').includes(user))
    .map((fields) => fields[0]);
  return { user, groups: [primary, ...supplementary] };
}

export const currentUser = (s: State) => s.cred?.user ?? loginUser(s);
export const isRoot = (s: State) => currentUser(s) === 'root';
export const rootCredentials = (): Cred => ({ ...ROOT });

export function asUser<T>(s: State, user: string, action: () => T): T {
  const before = s.cred;
  s.cred = credentials(s, user);
  try {
    return action();
  } finally {
    s.cred = before;
  }
}

export const asRoot = <T>(s: State, action: () => T): T => asUser(s, 'root', action);

/** bit: 4 = read, 2 = write, 1 = execute or search. */
export function can(s: State, n: Node, bit: number): boolean {
  const cred = s.cred ?? credentials(s);
  if (cred.user === 'root') return true;
  if (n.acl) return aclAllows(n, n.acl, cred, bit);
  const shift = n.owner === cred.user ? 6 : cred.groups.includes(n.group ?? n.owner) ? 3 : 0;
  return ((n.mode >> shift) & bit) !== 0;
}

/** The POSIX order: owner, named user, any matching group, then others. */
function aclAllows(n: Node, acl: Acl, cred: Cred, bit: number) {
  const mask = (n.mode >> 3) & 7;
  if (n.owner === cred.user) return ((n.mode >> 6) & bit) !== 0;
  if (Object.hasOwn(acl.users, cred.user)) return (acl.users[cred.user] & mask & bit) !== 0;
  const matches = Object.entries(acl.groups)
    .filter(([name]) => cred.groups.includes(name))
    .map(([, bits]) => bits);
  if (cred.groups.includes(n.group ?? n.owner)) matches.push(acl.group);
  if (matches.length) return matches.some((bits) => (bits & mask & bit) !== 0);
  return (n.mode & bit) !== 0;
}

/** In a sticky directory only the owner of the entry or directory may remove it. */
export function checkSticky(s: State, dir: Node, n: Node) {
  const user = currentUser(s);
  if (!isRoot(s) && dir.mode & 0o1000 && n.owner !== user && dir.owner !== user)
    throw 'Operation not permitted';
}

export function typeChar(n: Node) {
  if (n.dir) return 'd';
  if (n.link !== undefined) return 'l';
  return n.device ? 'c' : '-';
}

/** The ten-character mode string shown by ls and stat. */
export function modeString(n: Node) {
  const triples = [6, 3, 0].map((shift) =>
    ['r', 'w', 'x'].map((letter, i) => ((n.mode >> shift) & (4 >> i) ? letter : '-'))
  );
  [0o4000, 0o2000, 0o1000].forEach((bit, i) => {
    if (!(n.mode & bit)) return;
    const letter = i < 2 ? 's' : 't';
    triples[i][2] = triples[i][2] === 'x' ? letter : letter.toUpperCase();
  });
  return typeChar(n) + triples.flat().join('');
}

/** Apply an octal or symbolic chmod argument to an existing mode. */
export function applyMode(spec: string, old: number): number {
  if (/^[0-7]{3,4}$/.test(spec)) return parseInt(spec, 8);
  let mode = old;
  for (const clause of spec.split(',')) {
    const match = clause.match(/^([ugoa]*)([+=-])([rwxst]*)$/);
    if (!match) throw `invalid mode: '${spec}'`;
    const [, who, op, perms] = match;
    let bits = 0;
    for (const w of who && !who.includes('a') ? who : 'ugo') {
      const shift = w === 'u' ? 6 : w === 'g' ? 3 : 0;
      for (const p of perms) {
        if (p === 'r') bits |= 4 << shift;
        if (p === 'w') bits |= 2 << shift;
        if (p === 'x') bits |= 1 << shift;
        if (p === 's' && w !== 'o') bits |= w === 'u' ? 0o4000 : 0o2000;
        if (p === 't' && w === 'o') bits |= 0o1000;
      }
      if (op === '=') mode &= ~(w === 'u' ? 0o4700 : w === 'g' ? 0o2070 : 0o1007);
    }
    mode = op === '-' ? mode & ~bits : mode | bits;
  }
  return mode;
}
