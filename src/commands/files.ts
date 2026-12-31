// Listing, creating, copying, moving and describing files.
import { parseArgs } from '../core/args';
import {
  attach,
  detach,
  dirNode,
  fileNode,
  get,
  linkCounts,
  linkNode,
  modifiedAt,
  parent,
  parts,
  read,
  realPath,
  relink,
  sizeOf,
  writable,
  write,
} from '../core/filesystem';
import { can, checkSticky, currentUser, isRoot, modeString } from '../core/permissions';
import { each, warn } from '../core/report';
import type { Cmd, Node, State } from '../core/types';

/** True when `ancestor` is `path` itself or a directory above it. */
const contains = (ancestor: string[], path: string[]) => ancestor.every((x, i) => path[i] === x);
const byName = <T>([a]: [string, T], [b]: [string, T]) => (a < b ? -1 : 1);
const hasEntry = (dir: Node, name: string) => Object.hasOwn(dir.kids, name);

function find(s: State, path: string) {
  try {
    return get(s, path);
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------- ls

type Row = { name: string; node: Node };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SIX_MONTHS = 182 * 24 * 60 * 60 * 1000;

/** ls shows the time for recent files and the year for older ones. Times are UTC. */
function formatTime(time: number) {
  const d = new Date(time);
  const day = `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)}`;
  const two = (n: number) => String(n).padStart(2, '0');
  const age = Date.now() - time;
  return age >= 0 && age < SIX_MONTHS
    ? `${day} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`
    : `${day}  ${d.getUTCFullYear()}`;
}

/** Disk usage in 1K blocks, assuming 4K filesystem blocks. */
const blocks = (n: Node) => {
  if (n.dir) return 4;
  return n.link !== undefined || n.device ? 0 : Math.ceil(sizeOf(n) / 4096) * 4;
};

function longFormat(rows: Row[], counts: Map<Node, number>, inode: boolean) {
  const cells = rows.map(({ name, node }) => ({
    inode: String(node.ino),
    // A + marks an entry that has an ACL.
    mode: modeString(node) + (node.acl || node.defaultAcl ? '+' : ''),
    links: String(counts.get(node) ?? 1),
    owner: node.owner,
    group: node.group ?? node.owner,
    size: node.device ? '1, 3' : String(sizeOf(node)),
    time: formatTime(modifiedAt(node)),
    name: node.link !== undefined ? `${name} -> ${node.link}` : name,
  }));
  const width = (key: keyof (typeof cells)[number]) => Math.max(...cells.map((c) => c[key].length));
  return cells
    .map((c) =>
      [
        ...(inode ? [c.inode.padStart(width('inode'))] : []),
        c.mode,
        c.links.padStart(width('links')),
        c.owner.padEnd(width('owner')),
        c.group.padEnd(width('group')),
        c.size.padStart(width('size')),
        c.time,
        c.name,
      ].join(' ')
    )
    .map((line) => `${line}\n`)
    .join('');
}

const ls: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 'ali');
  const long = 'l' in o;
  const inode = 'i' in o;
  const all = 'a' in o;
  relink(s);
  const counts = linkCounts(s.root);
  const render = (rows: Row[]) => {
    if (long) return longFormat(rows, counts, inode);
    const names = rows.map(({ name, node }) => (inode ? `${node.ino} ${name}` : name));
    // As GNU ls does: columns on a terminal, one name per line into a file or pipe.
    return names.length ? `${names.join(s.tty === false ? '\n' : '  ')}\n` : '';
  };

  const loose: Row[] = [];
  const directories: Row[] = [];
  for (const path of files.length ? files : ['.']) {
    try {
      let node = get(s, path, false);
      // Without -l a link is listed as what it points to, if that exists.
      if (node.link !== undefined && !long) node = find(s, path) ?? node;
      (node.dir ? directories : loose).push({ name: path, node });
    } catch (e) {
      warn(s, `cannot access '${path}': ${e}`, 2);
    }
  }

  const order = (a: Row, b: Row) => (a.name < b.name ? -1 : 1);
  const sections = loose.length ? [render(loose.sort(order))] : [];
  for (const { name: path, node } of directories.sort(order)) {
    if (!can(s, node, 4)) {
      warn(s, `cannot open directory '${path}': Permission denied`, 2);
      continue;
    }
    const rows: Row[] = Object.entries(node.kids)
      .filter(([name]) => all || !name.startsWith('.'))
      .sort(byName)
      .map(([name, child]) => ({ name, node: child }));
    if (all) {
      const above = realPath(s, parts(s, path)).slice(0, -1);
      rows.unshift({ name: '.', node }, { name: '..', node: get(s, above) });
    }
    const header = files.length > 1 ? `${path}:\n` : '';
    const total = long ? `total ${rows.reduce((sum, r) => sum + blocks(r.node), 0)}\n` : '';
    sections.push(header + total + render(rows));
  }
  return sections.join('\n');
};

// ---------------------------------------------------------------- create and remove

const mkdir: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 'p');
  const parentsToo = 'p' in o;
  return each(s, files, (path) => {
    const names = parts(s, path);
    for (let depth = parentsToo ? 1 : names.length; depth <= names.length; depth++) {
      const step = `/${names.slice(0, depth).join('/')}`;
      const existing = find(s, step);
      if (existing) {
        if (!parentsToo) throw 'File exists';
        if (!existing.dir) throw 'Not a directory';
        continue;
      }
      const { dir, name } = writable(s, step);
      if (hasEntry(dir, name)) throw 'File exists';
      attach(s, dir, name, dirNode(currentUser(s), 0o777));
    }
  });
};

const rmdir: Cmd = (s, args) =>
  each(s, args, (path) => {
    const { dir, name, full } = writable(s, path);
    const n = get(s, full, false);
    checkSticky(s, dir, n);
    if (!n.dir) throw 'Not a directory';
    if (Object.keys(n.kids).length) throw 'Directory not empty';
    if (contains(full, s.cwd)) throw 'cannot remove the current directory';
    detach(dir, name);
  });

const touch: Cmd = (s, args) =>
  each(s, args, (path) => {
    const n = find(s, path);
    if (!n) {
      write(s, path, '', true);
      return;
    }
    if (!isRoot(s) && n.owner !== currentUser(s) && !can(s, n, 2)) throw 'Permission denied';
    n.mtime = Date.now();
  });

/**
 * Remove one entry, contents first. Every directory on the way is checked, so a
 * protected file deep in a tree survives, along with the directories above it.
 */
function removeTree(s: State, dir: Node, name: string, path: string): boolean {
  const n = dir.kids[name];
  if (n.dir && Object.keys(n.kids).length) {
    if (!can(s, n, 4) || !can(s, n, 1)) {
      warn(s, `cannot remove '${path}': Permission denied`);
      return false;
    }
    let emptied = true;
    for (const child of Object.keys(n.kids).sort())
      emptied = removeTree(s, n, child, `${path}/${child}`) && emptied;
    if (!emptied) return false;
  }
  try {
    if (!can(s, dir, 2) || !can(s, dir, 1)) throw 'Permission denied';
    checkSticky(s, dir, n);
  } catch (e) {
    warn(s, `cannot remove '${path}': ${e}`);
    return false;
  }
  detach(dir, name);
  return true;
}

const rm: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 'rRf');
  const force = 'f' in o;
  const recursive = 'r' in o || 'R' in o;
  if (!files.length) {
    if (force) return '';
    throw 'missing operand';
  }
  for (const path of files) {
    try {
      const { dir, name, full } = parent(s, path);
      if (!hasEntry(dir, name)) throw 'No such file or directory';
      const n = dir.kids[name];
      if (n.dir && !recursive) throw 'Is a directory';
      if (contains(full, s.cwd)) {
        writable(s, path);
        throw 'cannot remove the current directory or its parent';
      }
      removeTree(s, dir, name, path.replace(/(?<=.)\/+$/, ''));
    } catch (e) {
      if (!(force && e === 'No such file or directory')) warn(s, `cannot remove '${path}': ${e}`);
    }
  }
  return '';
};

// ---------------------------------------------------------------- copy, move, link

/** Where cp and mv put SOURCE: inside DEST when DEST is a directory. */
function destination(s: State, from: string, to: string) {
  const path = find(s, to)?.dir ? `${to.replace(/\/?$/, '/')}${parts(s, from).at(-1)}` : to;
  const { dir, name, full } = parent(s, path);
  return { dir, name, path, real: [...realPath(s, full.slice(0, -1)), name] };
}

function copyTree(s: State, source: Node, dir: Node, name: string, path: string) {
  const owner = currentUser(s);
  if (source.link !== undefined) {
    attach(s, dir, name, linkNode(source.link, owner));
    return;
  }
  if (!source.dir) {
    if (!can(s, source, 4)) warn(s, `cannot open '${path}' for reading: Permission denied`);
    else attach(s, dir, name, fileNode(source.data, owner, source.mode & 0o777));
    return;
  }
  const copy = attach(s, dir, name, dirNode(owner, source.mode & 0o777));
  if (!can(s, source, 4) || !can(s, source, 1)) {
    warn(s, `cannot access '${path}': Permission denied`);
    return;
  }
  for (const [child, node] of Object.entries(source.kids).sort(byName))
    copyTree(s, node, copy, child, `${path}/${child}`);
}

const cp: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 'rR');
  if (files.length !== 2) throw 'usage: cp [-r] SOURCE DEST';
  const [from, to] = files;
  const source = get(s, from);
  if (source.dir && !('r' in o) && !('R' in o))
    throw `${from}: -r not specified; omitting directory`;
  const target = destination(s, from, to);

  if (source.dir) {
    if (contains(realPath(s, parts(s, from)), target.real))
      throw 'cannot copy a directory into itself';
    if (hasEntry(target.dir, target.name)) throw 'destination already exists';
    writable(s, target.path);
    copyTree(s, source, target.dir, target.name, from.replace(/(?<=.)\/+$/, ''));
    return '';
  }
  if (find(s, target.path) === source) throw 'are the same file';
  if (!can(s, source, 4)) throw `cannot open '${from}' for reading: Permission denied`;
  const data = read(s, from);
  // An existing destination keeps its mode; a new one takes the source's, less the umask.
  if (hasEntry(target.dir, target.name)) write(s, target.path, data);
  else {
    writable(s, target.path);
    attach(s, target.dir, target.name, fileNode(data, currentUser(s), source.mode & 0o777));
  }
  return '';
};

const mv: Cmd = (s, args) => {
  const [from, to] = args;
  if (!to || args.length > 2) throw 'usage: mv SOURCE DEST';
  const source = writable(s, from);
  const n = get(s, source.full, false);
  const target = destination(s, from, to);
  writable(s, target.path);
  const old = hasEntry(target.dir, target.name) ? target.dir.kids[target.name] : undefined;
  checkSticky(s, source.dir, n);
  if (old) checkSticky(s, target.dir, old);
  if (old === n) throw 'are the same file';
  if (contains(source.full, s.cwd)) throw 'cannot move the current directory or its parent';
  if (n.dir && contains(realPath(s, parts(s, from), false), target.real))
    throw 'cannot move a directory into itself';
  if (old && (old.dir || n.dir)) throw 'destination already exists';
  detach(source.dir, source.name);
  target.dir.kids[target.name] = n;
  target.dir.mtime = Date.now();
  return '';
};

const ln: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 's');
  const [target, linkName] = files;
  if (!linkName) throw 'usage: ln [-s] TARGET NAME';
  const { dir, name } = writable(s, linkName);
  if (hasEntry(dir, name)) throw 'File exists';
  if ('s' in o) {
    attach(s, dir, name, linkNode(target, currentUser(s)));
    return '';
  }
  const n = get(s, target, false);
  if (n.dir) throw 'hard link not allowed for directory';
  if (!isRoot(s) && n.owner !== currentUser(s)) throw 'Operation not permitted';
  dir.kids[name] = n;
  dir.mtime = Date.now();
  return '';
};

// ---------------------------------------------------------------- describe

const readlink: Cmd = (s, [first = '', second = '.']) => {
  if (first === '-f') return `/${realPath(s, parts(s, second)).join('/')}\n`;
  const n = get(s, first, false);
  if (n.link === undefined) throw '';
  return `${n.link}\n`;
};

function kindOf(n: Node) {
  if (n.dir) return 'directory';
  if (n.link !== undefined) return 'symbolic link';
  return n.device ? 'character special file' : 'regular file';
}

const stat: Cmd = (s, args) => {
  relink(s);
  const counts = linkCounts(s.root);
  let out = '';
  each(s, args, (path) => {
    const n = get(s, path, false);
    const octal = n.mode.toString(8).padStart(4, '0');
    out +=
      `  File: ${path}\n` +
      `  Size: ${sizeOf(n)}  Inode: ${n.ino}  Links: ${counts.get(n)}  Type: ${kindOf(n)}\n` +
      `Access: (${octal}/${modeString(n)})  Owner: ${n.owner}  Group: ${n.group ?? n.owner}\n` +
      `Modify: ${new Date(modifiedAt(n)).toUTCString()}\n`;
  });
  return out;
};

function contentType(s: State, n: Node) {
  if (n.dir) return 'directory';
  if (n.link !== undefined) return `symbolic link to ${n.link}`;
  if (n.device) return 'character special (1/3)';
  if (!can(s, n, 4)) return 'regular file, no read permission';
  if (!n.data) return 'empty';
  return n.data.startsWith('#!') ? 'script text' : 'ASCII text';
}

const file: Cmd = (s, args) => {
  let out = '';
  each(s, args, (path) => {
    out += `${path}: ${contentType(s, get(s, path, false))}\n`;
  });
  return out;
};

const cat: Cmd = (s, args, stdin) => {
  if (!args.length) return stdin;
  return args
    .map((path) => {
      if (path === '-') return stdin;
      try {
        return read(s, path);
      } catch (e) {
        warn(s, `${path}: ${e}`);
        return '';
      }
    })
    .join('');
};

const tree: Cmd = (s, [path = '.']) => {
  let out = `${path}\n`;
  const draw = (n: Node, indent: string) => {
    const entries = Object.entries(n.kids)
      .filter(([name]) => !name.startsWith('.'))
      .sort(byName);
    entries.forEach(([name, child], i) => {
      const last = i === entries.length - 1;
      const target = child.link !== undefined ? ` -> ${child.link}` : '';
      out += `${indent}${last ? '└── ' : '├── '}${name}${target}\n`;
      if (child.dir && can(s, child, 4)) draw(child, indent + (last ? '    ' : '│   '));
    });
  };
  const n = get(s, path);
  if (n.dir && can(s, n, 4)) draw(n, '');
  return out;
};

export const fileCommands: Record<string, Cmd> = {
  ls,
  tree,
  mkdir,
  rmdir,
  touch,
  cat,
  cp,
  mv,
  rm,
  ln,
  readlink,
  stat,
  file,
  basename: (_, [path = '', suffix = '']) => {
    const base = path.replace(/\/+$/, '').split('/').pop() || '/';
    const trim = suffix && base !== suffix && base.endsWith(suffix);
    return `${trim ? base.slice(0, -suffix.length) : base}\n`;
  },
  dirname: (_, [path = '']) => {
    const trimmed = path.replace(/\/+$/, '');
    const cut = trimmed.lastIndexOf('/');
    if (cut < 0) return path.startsWith('/') ? '/\n' : '.\n';
    return `${trimmed.slice(0, cut) || '/'}\n`;
  },
};
