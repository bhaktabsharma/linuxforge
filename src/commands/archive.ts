// Archives, compression and checksums. Archive formats are simulated.
import { get, read, write } from '../core/filesystem';
import { can } from '../core/permissions';
import { warn } from '../core/report';
import type { Cmd, State } from '../core/types';
import { sha256 } from '../sha256';
import { sha512 } from '../sha512';
import { fileCommands } from './files';

type Entry = { p: string; d?: boolean; x?: string; m: number };

/** Gather a tree for an archive, skipping (and reporting) what cannot be read. */
function collect(s: State, path: string, name: string, status: number): Entry[] {
  const n = get(s, path, false);
  if (n.link !== undefined) return [];
  if (!can(s, n, 4) || (n.dir && !can(s, n, 1))) {
    warn(s, `${path}: Cannot open: Permission denied`, status);
    return [];
  }
  if (!n.dir) return [{ p: name, x: n.data, m: n.mode }];
  return [
    { p: name, d: true, m: n.mode },
    ...Object.keys(n.kids).flatMap((k) => collect(s, `${path}/${k}`, `${name}/${k}`, status)),
  ];
}

/** sha256sum and sha512sum differ only in the hash they use. */
const checksum =
  (hash: (text: string) => string): Cmd =>
  (s, a) => {
    if (a[0] === '-c')
      return read(s, a[1])
        .split('\n')
        .filter(Boolean)
        .map((l) => {
          const [expected, f] = l.split(/\s+/);
          let ok = false;
          try {
            ok = hash(read(s, f)) === expected;
          } catch {
            // A file that cannot be read counts as FAILED.
          }
          if (!ok) s.exit = 1;
          return `${f}: ${ok ? 'OK' : 'FAILED'}\n`;
        })
        .join('');
    if (!a.length) throw 'missing file';
    return a.map((f) => `${hash(read(s, f))}  ${f}\n`).join('');
  };

function build(): Record<string, Cmd> {
  const load = (text: string, magic: string): Entry[] => {
    if (!text.startsWith(magic + '\n'))
      throw `this does not look like a ${magic.toLowerCase()} archive`;
    return JSON.parse(text.slice(magic.length + 1));
  };
  const unpack = (s: State, list: Entry[], base: string) => {
    for (const e of list) {
      if (e.p.split('/').includes('..')) throw `refusing unsafe path ${e.p}`;
      const to = base + e.p;
      if (e.d) fileCommands.mkdir(s, ['-p', to], '');
      else {
        write(s, to, e.x!);
        get(s, to).mode = e.m;
      }
    }
  };
  const names = (l: Entry[]) => l.map((e) => e.p + (e.d ? '/' : '') + '\n').join('');
  const pair = (magic: string, ext: string): [Cmd, Cmd] => [
    (s, [f]) => {
      if (!f) throw 'missing file';
      write(s, f + ext, magic + '\n' + read(s, f));
      fileCommands.rm(s, ['--', f], '');
      return '';
    },
    (s, [f]) => {
      if (!f?.endsWith(ext)) throw 'unknown suffix';
      const d = read(s, f);
      if (!d.startsWith(magic + '\n')) throw 'not in the expected format';
      write(s, f.slice(0, -ext.length), d.slice(magic.length + 1));
      fileCommands.rm(s, ['--', f], '');
      return '';
    },
  ];
  const [gzip, gunzip] = pair('GZ', '.gz'),
    [bzip2, bunzip2] = pair('BZ2', '.bz2'),
    [xz, unxz] = pair('XZ', '.xz');
  return {
    gzip,
    gunzip,
    bzip2,
    bunzip2,
    xz,
    unxz,
    tar: (s, a) => {
      const [flags = '', file, ...rest] = a,
        fl = flags.replace('-', ''),
        mode = fl.match(/[cxt]/g);
      if (!/^[cxtzvf]+$/.test(fl) || !fl.includes('f') || mode?.length !== 1 || !file)
        throw 'supported: tar -c|-x|-t[zv]f FILE [-C DIR] [PATH...]';
      const i = rest.indexOf('-C'),
        base = i < 0 ? '' : rest.splice(i, 2)[1] + '/',
        z = fl.includes('z');
      if (mode[0] === 'c') {
        if (!rest.length) throw 'refusing to create an empty archive';
        const list = rest.flatMap((p) =>
          collect(s, p.startsWith('/') ? p : base + p, p.replace(/^\/+|\/+$/g, ''), 2)
        );
        write(s, file, (z ? 'GZ\n' : '') + 'TAR\n' + JSON.stringify(list));
        return fl.includes('v') ? names(list) : '';
      }
      let text = read(s, file);
      if (text.startsWith('GZ\n')) text = text.slice(3);
      else if (z) throw 'not in gzip format';
      const list = load(text, 'TAR');
      if (mode[0] === 't') return names(list);
      unpack(s, list, base);
      return fl.includes('v') ? names(list) : '';
    },
    zip: (s, a) => {
      const deep = a[0] === '-r',
        [out, ...paths] = deep ? a.slice(1) : a;
      if (!paths.length) throw 'usage: zip [-r] ARCHIVE PATH...';
      const list = paths.flatMap((p) => {
        const l = collect(s, p, p.replace(/^\/+|\/+$/g, ''), 1);
        return deep ? l : l.slice(0, 1);
      });
      write(s, out, 'ZIP\n' + JSON.stringify(list));
      return names(list);
    },
    unzip: (s, [file, flag, dir]) => {
      if (!file || (flag && (flag !== '-d' || !dir))) throw 'usage: unzip ARCHIVE [-d DIR]';
      const list = load(read(s, file), 'ZIP');
      if (dir) fileCommands.mkdir(s, ['-p', dir], '');
      unpack(s, list, dir ? dir + '/' : '');
      return names(list);
    },
    sha256sum: checksum(sha256),
    sha512sum: checksum(sha512),
  };
}

export const archiveCommands = build();
