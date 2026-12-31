// The virtual filesystem: path resolution, reading, writing and tree traversal.
import { can, currentUser, isRoot } from './permissions';
import type { DefaultAcl, Node, State } from './types';

export const HOME = ['home', 'student'];
/** Modification time of files that ship with the lab (UTC). */
export const SEED_TIME = Date.UTC(2026, 11, 28, 9, 0);

export const dirNode = (owner = 'root', mode = 0o755, kids: Record<string, Node> = {}): Node => ({
  dir: true,
  mode,
  owner,
  data: '',
  kids,
});
export const fileNode = (data = '', owner = 'student', mode = 0o644): Node => ({
  dir: false,
  mode,
  owner,
  data,
  kids: {},
});
export const linkNode = (target: string, owner: string): Node => ({
  ...fileNode('', owner, 0o777),
  link: target,
});

/** Turn a path into the list of names from the root. */
export function parts(s: State, path: string) {
  const fromHome = path === '~' || path.startsWith('~/');
  const out = path.startsWith('/') ? [] : fromHome ? [...HOME] : [...s.cwd];
  for (const name of path.replace(/^~/, '').split('/')) {
    if (name === '..') out.pop();
    else if (name && name !== '.') out.push(name);
  }
  return out;
}

/** Follow symbolic links and check search permission on every directory passed. */
export function realPath(s: State, names: string[], follow = true, depth = 0): string[] {
  let n = s.root;
  const out: string[] = [];
  for (let i = 0; i < names.length; i++) {
    if (!n.dir) throw 'Not a directory';
    if (!can(s, n, 1)) throw 'Permission denied';
    if (!Object.hasOwn(n.kids, names[i])) throw 'No such file or directory';
    n = n.kids[names[i]];
    if (n.link !== undefined && (follow || i < names.length - 1)) {
      if (depth > 8) throw 'Too many levels of symbolic links';
      const target = parts({ ...s, cwd: out }, n.link);
      return realPath(s, [...target, ...names.slice(i + 1)], follow, depth + 1);
    }
    out.push(names[i]);
  }
  return out;
}

export function get(s: State, path: string | string[], follow = true): Node {
  let n = s.root;
  const names = typeof path === 'string' ? parts(s, path) : path;
  for (const name of realPath(s, names, follow)) n = n.kids[name];
  return n;
}

/** The directory that holds (or would hold) a path, and the final name. */
export function parent(s: State, path: string) {
  const full = parts(s, path);
  const name = full.at(-1);
  if (!name) throw 'Operation not permitted';
  const dir = get(s, full.slice(0, -1));
  if (!dir.dir) throw 'Not a directory';
  return { dir, name, full };
}

/** Like parent, but also require permission to change the directory. */
export function writable(s: State, path: string) {
  const result = parent(s, path);
  if (!can(s, result.dir, 2) || !can(s, result.dir, 1)) throw 'Permission denied';
  return result;
}

/** A default ACL takes the place of the umask for entries created in its directory. */
function inherit(n: Node, from: DefaultAcl) {
  const group = (n.mode >> 3) & (from.mask ?? from.group);
  const user = (n.mode >> 6) & from.user;
  n.mode = (n.mode & 0o7000) | (user << 6) | (group << 3) | (n.mode & from.other);
  if (from.mask !== undefined)
    n.acl = { group: from.group, users: { ...from.users }, groups: { ...from.groups } };
  if (n.dir) n.defaultAcl = structuredClone(from);
}

/** Add a newly created entry, applying the umask or default ACL, and SGID inheritance. */
export function attach(s: State, dir: Node, name: string, n: Node): Node {
  if (n.link === undefined) {
    if (dir.defaultAcl) inherit(n, dir.defaultAcl);
    else n.mode &= ~(isRoot(s) ? 0o22 : (s.umask ?? 0o22));
  }
  if (dir.mode & 0o2000) {
    n.group = dir.group ?? dir.owner;
    if (n.dir) n.mode |= 0o2000;
  }
  n.mtime = dir.mtime = Date.now();
  dir.kids[name] = n;
  return n;
}

export function detach(dir: Node, name: string) {
  delete dir.kids[name];
  dir.mtime = Date.now();
}

export function read(s: State, path: string) {
  const n = get(s, path);
  if (n.dir) throw 'Is a directory';
  if (!can(s, n, 4)) throw 'Permission denied';
  return n.data;
}

/** Create or update a file, following symbolic links, and return its node. */
export function write(s: State, path: string, data: string, append = false, depth = 0): Node {
  const { dir, name, full } = parent(s, path);
  let n = Object.hasOwn(dir.kids, name) ? dir.kids[name] : undefined;
  if (n?.link !== undefined) {
    if (depth > 8) throw 'Too many levels of symbolic links';
    const cwd = realPath(s, full.slice(0, -1));
    const target = '/' + parts({ ...s, cwd }, n.link).join('/');
    return write(s, target, data, append, depth + 1);
  }
  if (!n) {
    writable(s, path);
    n = attach(s, dir, name, fileNode('', currentUser(s), 0o666));
  }
  if (n.dir) throw 'Is a directory';
  if (!can(s, n, 2)) throw 'Permission denied';
  writeNode(n, data, append);
  return n;
}

/** Write through an already opened file, as a shell redirection does. */
export function writeNode(n: Node, data: string, append: boolean) {
  if (n.device) return;
  n.data = append ? n.data + data : data;
  // As on Linux, changing a file removes its capabilities.
  delete n.caps;
  n.mtime = Date.now();
}

/** Give every node an inode number, and join nodes that share one after loading. */
export function relink(s: State) {
  const seen = new Map<number, Node>();
  const fresh: Node[] = [];
  let max = 0;
  const visit = (n: Node) => {
    if (n.ino) max = Math.max(max, n.ino);
    else fresh.push(n);
    for (const [name, child] of Object.entries(n.kids)) {
      if (child.ino) {
        const first = seen.get(child.ino);
        if (first) {
          n.kids[name] = first;
          continue;
        }
        seen.set(child.ino, child);
      }
      visit(child);
    }
  };
  visit(s.root);
  for (const n of fresh) n.ino ??= ++max;
  return s;
}

/** Visit a tree in name order. Unreadable directories are reported, not entered. */
export function walk(
  s: State,
  n: Node,
  path: string,
  visit: (path: string, name: string, n: Node) => void,
  denied?: (path: string) => void
) {
  const base = path.replace(/\/$/, '');
  visit(path, base.split('/').pop() || '/', n);
  if (!n.dir) return;
  if (!can(s, n, 4) || !can(s, n, 1)) {
    denied?.(path);
    return;
  }
  for (const [name, child] of Object.entries(n.kids).sort())
    walk(s, child, `${base}/${name}`, visit, denied);
}

/** Hard link count of every node, regardless of who is asking. */
export function linkCounts(root: Node) {
  const counts = new Map<Node, number>();
  const visit = (n: Node) => {
    const seen = counts.get(n) ?? 0;
    if (n.dir) {
      const subdirectories = Object.values(n.kids).filter((c) => c.dir).length;
      counts.set(n, 2 + subdirectories);
      Object.values(n.kids).forEach(visit);
    } else counts.set(n, seen + 1);
  };
  visit(root);
  return counts;
}

export const byteLength = (text: string) => new TextEncoder().encode(text).length;
export const sizeOf = (n: Node) =>
  n.dir ? 4096 : byteLength(n.link !== undefined ? n.link : n.data);
export const modifiedAt = (n: Node) => n.mtime ?? SEED_TIME;
