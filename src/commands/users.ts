// Users and groups. /etc/passwd, /etc/group and /etc/shadow are the source of truth.
import { parseArgs } from '../core/args';
import { detach, dirNode, get, read, write } from '../core/filesystem';
import { currentUser, isRoot } from '../core/permissions';
import type { Cmd, State } from '../core/types';

function build(): Record<string, Cmd> {
  const rows = (s: State, f: string) =>
    read(s, '/etc/' + f)
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split(':'));
  const put = (s: State, f: string, r: string[][]) =>
    write(s, '/etc/' + f, r.map((x) => x.join(':') + '\n').join(''));
  /** /etc/group and /etc/gshadow must list the same groups and members. */
  const putGroups = (s: State, groups: string[][]) => {
    put(s, 'group', groups);
    const old = s.root.kids.etc?.kids.gshadow ? rows(s, 'gshadow') : undefined;
    if (!old) return;
    put(
      s,
      'gshadow',
      groups.map(([name, , , members]) => {
        const before = old.find((r) => r[0] === name);
        return [name, before?.[1] ?? '!', before?.[2] ?? '', members];
      })
    );
  };
  const user = (s: State, n: string) => {
    const u = rows(s, 'passwd').find((r) => r[0] === n);
    if (!u) throw `user '${n}' does not exist`;
    return u;
  };
  const groupsOf = (s: State, n: string) => {
    const u = user(s, n),
      g = rows(s, 'group');
    return [
      ...g.filter((x) => x[2] === u[3]),
      ...g.filter((x) => x[2] !== u[3] && x[3].split(',').includes(n)),
    ];
  };
  const admin =
    (fn: Cmd): Cmd =>
    (s, a, i) => {
      if (!isRoot(s)) throw 'Permission denied';
      return fn(s, a, i);
    };
  const valid = (n = '') => {
    if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(n)) throw `invalid name '${n}'`;
    return n;
  };
  const nextId = (r: string[][]) =>
    Math.max(999, ...r.map((x) => Number(x[2])).filter((n) => n < 60000)) + 1;
  const exist = (g: string[][], list: string[]) => {
    for (const x of list) if (!g.some((r) => r[0] === x)) throw `group '${x}' does not exist`;
  };
  const members = (s: State, list: string[], name: string, replace: boolean) => {
    const g = rows(s, 'group');
    exist(g, list);
    for (const r of g) {
      let m = r[3].split(',').filter(Boolean);
      if (replace) m = m.filter((x) => x !== name);
      if (list.includes(r[0]) && !m.includes(name)) m.push(name);
      r[3] = m.join(',');
    }
    putGroups(s, g);
  };
  const shadow = (s: State, n: string, fn: (r: string[]) => void) => {
    user(s, n);
    const all = rows(s, 'shadow');
    let r = all.find((x) => x[0] === n);
    if (!r) all.push((r = [n, '!!', '20450', '0', '99999', '7', '', '', '']));
    fn(r);
    put(s, 'shadow', all);
  };
  const lock = (s: State, n: string, on: boolean) =>
    shadow(s, n, (r) => {
      if (on) {
        if (r[1][0] !== '!') r[1] = '!' + r[1];
      } else {
        if (/^!+$/.test(r[1])) throw 'unlocking would leave an empty password';
        r[1] = r[1].replace(/^!/, '');
      }
    });
  const addGroup = (s: State, n: string) => {
    const g = rows(s, 'group');
    if (g.some((r) => r[0] === n)) throw `group '${n}' already exists`;
    const id = String(nextId(g));
    g.push([n, 'x', id, '']);
    putGroups(s, g);
    return id;
  };
  return {
    id: (s, [n = currentUser(s)]) => {
      const u = user(s, n),
        g = groupsOf(s, n),
        tag = (x: string[]) => `${x[2]}(${x[0]})`;
      return `uid=${u[2]}(${n}) gid=${g[0] ? tag(g[0]) : u[3]} groups=${g.map(tag).join(',')}\n`;
    },
    groups: (s, [n]) => {
      const l = groupsOf(s, n ?? currentUser(s))
        .map((x) => x[0])
        .join(' ');
      return n ? `${n} : ${l}\n` : l + '\n';
    },
    getent: (s, [db, key]) => {
      if (!['passwd', 'group', 'shadow', 'gshadow'].includes(db))
        throw 'supported: getent passwd|group|shadow|gshadow [NAME]';
      const hit = rows(s, db).filter((r) => !key || r[0] === key);
      if (!hit.length) throw '';
      return hit.map((r) => r.join(':') + '\n').join('');
    },
    gpasswd: admin((s, [flag, name, group]) => {
      if (!['-a', '-d'].includes(flag) || !group) throw 'supported: gpasswd -a|-d USER GROUP';
      user(s, name);
      const groups = rows(s, 'group');
      const row = groups.find((r) => r[0] === group);
      if (!row) throw `group '${group}' does not exist`;
      const others = row[3].split(',').filter((m) => m && m !== name);
      if (flag === '-d' && others.length === row[3].split(',').filter(Boolean).length)
        throw `user '${name}' is not a member of '${group}'`;
      row[3] = (flag === '-a' ? [...others, name] : others).join(',');
      putGroups(s, groups);
      return `${flag === '-a' ? 'Adding' : 'Removing'} user ${name} ${flag === '-a' ? 'to' : 'from'} group ${group}\n`;
    }),
    groupadd: admin((s, [n]) => {
      addGroup(s, valid(n));
      return '';
    }),
    groupmod: admin((s, [flag, name, old]) => {
      if (flag !== '-n' || !old) throw 'supported: groupmod -n NEW OLD';
      valid(name);
      const g = rows(s, 'group'),
        r = g.find((x) => x[0] === old);
      if (!r) throw `group '${old}' does not exist`;
      if (g.some((x) => x[0] === name)) throw `group '${name}' already exists`;
      r[0] = name;
      putGroups(s, g);
      return '';
    }),
    groupdel: admin((s, [n]) => {
      const g = rows(s, 'group'),
        r = g.find((x) => x[0] === n);
      if (!r) throw `group '${n}' does not exist`;
      if (rows(s, 'passwd').some((u) => u[3] === r[2]))
        throw 'cannot remove the primary group of a user';
      putGroups(
        s,
        g.filter((x) => x !== r)
      );
      return '';
    }),
    useradd: admin((s, a) => {
      const {
        o,
        files: [name],
      } = parseArgs(a, '', 'Gsc');
      valid(name);
      const p = rows(s, 'passwd'),
        extra = o.G?.split(',') ?? [];
      if (p.some((r) => r[0] === name)) throw `user '${name}' already exists`;
      exist(rows(s, 'group'), extra);
      const gid = addGroup(s, name);
      p.push([name, 'x', String(nextId(p)), gid, o.c ?? '', `/home/${name}`, o.s ?? '/bin/bash']);
      put(s, 'passwd', p);
      shadow(s, name, () => {});
      members(s, extra, name, false);
      // An existing home directory is kept, never replaced.
      get(s, '/home').kids[name] ??= { ...dirNode(name, 0o700), mtime: Date.now() };
      return '';
    }),
    usermod: admin((s, a) => {
      const {
        o,
        files: [name],
      } = parseArgs(a, 'aLU', 'Gs');
      user(s, name);
      if ('G' in o) members(s, o.G.split(','), name, !('a' in o));
      if (o.s) {
        const p = rows(s, 'passwd');
        p.find((r) => r[0] === name)![6] = o.s;
        put(s, 'passwd', p);
      }
      if ('L' in o) lock(s, name, true);
      if ('U' in o) lock(s, name, false);
      return '';
    }),
    userdel: admin((s, a) => {
      const {
          o,
          files: [name],
        } = parseArgs(a, 'r', ''),
        u = user(s, name);
      if (u[2] === '0' || name === 'student') throw `user ${name} is currently used by a process`;
      members(s, [], name, true);
      for (const f of ['passwd', 'shadow'])
        put(
          s,
          f,
          rows(s, f).filter((r) => r[0] !== name)
        );
      putGroups(
        s,
        rows(s, 'group').filter((r) => !(r[0] === name && r[2] === u[3] && !r[3]))
      );
      if ('r' in o) detach(get(s, '/home'), name);
      return '';
    }),
    passwd: admin((s, a) => {
      const {
        o,
        files: [name = currentUser(s)],
      } = parseArgs(a, 'lu', '');
      if ('l' in o) {
        lock(s, name, true);
        return '';
      }
      if ('u' in o) {
        lock(s, name, false);
        return '';
      }
      shadow(s, name, (r) => {
        r[1] = '$6$simulated$hash';
      });
      return `Simulated password set for ${name}; nothing was typed or stored.\n`;
    }),
    chage: admin((s, a) => {
      const {
        o,
        files: [name],
      } = parseArgs(a, 'l', 'M');
      if ('M' in o) {
        if (!/^\d+$/.test(o.M)) throw 'invalid number of days';
        shadow(s, name, (r) => {
          r[4] = o.M;
        });
      }
      let out = '';
      if ('l' in o)
        shadow(s, name, (r) => {
          out = `Maximum number of days between password change : ${r[4]}\n`;
        });
      return out;
    }),
  };
}

export const userCommands = build();
