// Identity, host, environment and the editor.
import { parent, parts, read } from '../core/filesystem';
import { currentUser, isRoot } from '../core/permissions';
import type { Cmd, State } from '../core/types';
import { docs } from '../docs';
import { notInstalled } from './packages';

const exported = (s: State) =>
  Object.entries(s.vars)
    .filter(([, variable]) => variable.x)
    .map(([name, variable]) => `${name}=${variable.v}\n`)
    .join('');

/** Ask the UI to open the editor on a file. A file that does not exist yet starts empty. */
export function openEditor(s: State, path: string) {
  let text = '';
  try {
    text = read(s, path);
  } catch (e) {
    if (e !== 'No such file or directory') throw e;
    parent(s, path);
  }
  s.edit = { path: `/${parts(s, path).join('/')}`, root: isRoot(s), text };
}

export const systemCommands: Record<string, Cmd> = {
  whoami: (s) => `${currentUser(s)}\n`,
  hostname: (s) => `${s.hostname ?? 'forge'}\n`,
  date: () => `${new Date().toUTCString()}\n`,
  uname: (_, [flag]) => (flag === '-r' ? '0.0-simulated\n' : 'Linux\n'),
  which: (s, names) =>
    names
      .map((name) => {
        const doc = docs.get(name);
        if (doc && doc.builtin !== 'shell-only' && !notInstalled(s, name))
          return `/usr/bin/${name}\n`;
        s.exit = 1;
        return '';
      })
      .join(''),
  env: (s) => exported(s),
  printenv: (s, names) =>
    names.length
      ? names
          .filter((name) => Object.hasOwn(s.vars, name) && s.vars[name].x)
          .map((name) => `${s.vars[name].v}\n`)
          .join('')
      : exported(s),
  clear: () => '',
  nano: (s, [path]) => {
    if (!path) throw 'usage: nano FILE';
    openEditor(s, path);
    return '';
  },
};
