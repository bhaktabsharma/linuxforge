// Commands that are part of the shell itself.
import { variable } from '../core/expand';
import { get, parts } from '../core/filesystem';
import { can } from '../core/permissions';
import { each, warn } from '../core/report';
import type { Cmd } from '../core/types';
import { docs } from '../docs';
import { notInstalled } from './packages';

export const builtinCommands: Record<string, Cmd> = {
  cd: (s, [target = variable(s, 'HOME')]) => {
    const path = target === '-' ? variable(s, 'OLDPWD') : target;
    if (!path) throw 'OLDPWD not set';
    const n = get(s, path);
    if (!n.dir) throw `${path}: Not a directory`;
    if (!can(s, n, 1)) throw `${path}: Permission denied`;
    const from = `/${s.cwd.join('/')}`;
    s.cwd = parts(s, path);
    const to = `/${s.cwd.join('/')}`;
    s.vars.OLDPWD = { v: from, x: true };
    s.vars.PWD = { v: to, x: true };
    // Bash names the directory when it was not typed out.
    return target === '-' ? `${to}\n` : '';
  },
  pwd: (s) => `/${s.cwd.join('/')}\n`,
  export: (s, args) =>
    each(s, args, (arg) => {
      const match = arg.match(/^([A-Za-z_]\w*)(=(.*))?$/s);
      if (!match) throw 'not a valid identifier';
      const [, name, assigned, value] = match;
      s.vars[name] = { v: assigned ? value : variable(s, name), x: true };
    }),
  history: (s) => s.history.map((line, i) => `${i + 1}  ${line}\n`).join(''),
  type: (s, names) =>
    names
      .map((name) => {
        if (s.aliases && Object.hasOwn(s.aliases, name))
          return `${name} is aliased to \`${s.aliases[name]}'\n`;
        const doc = docs.get(name);
        if (!doc || notInstalled(s, name)) {
          warn(s, `${name}: not found`);
          return '';
        }
        return doc.builtin ? `${name} is a shell builtin\n` : `${name} is /usr/bin/${name}\n`;
      })
      .join(''),
  echo: (_, args) => `${args.join(' ')}\n`,
  true: () => '',
  false: () => {
    throw '';
  },
  umask: (s, [mask]) => {
    if (mask === undefined) return `${(s.umask ?? 0o22).toString(8).padStart(4, '0')}\n`;
    if (!/^0?[0-7]{3}$/.test(mask)) throw 'use an octal mask, e.g. 027';
    s.umask = parseInt(mask, 8);
    return '';
  },
};
