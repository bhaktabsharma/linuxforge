// man, help and the other commands that explain commands.
import type { Cmd } from '../core/types';
import { docs, type CommandDoc, type Safety } from '../docs';
import { allLessons } from '../lessons';

const SAFETY: Record<Safety, string> = {
  read: 'Read only: changes nothing.',
  change: 'Changes the lab: files, settings or processes.',
  destructive: 'Can delete or overwrite. Check the target before you press Enter.',
};
const OPERATORS = '|  >  >>  2>  2>&1  <  ;  &&  ||  $( )  ${VAR}';

function entry(name = ''): CommandDoc {
  const doc = docs.get(name);
  if (!doc) throw `No manual entry for ${name}`;
  return doc;
}

/** Manual section: 8 holds the administration commands. */
const section = (name: string) => (/^(sudo|(user|group)(add|mod|del))$/.test(name) ? 8 : 1);
const summary = (name: string) => `${name} (${section(name)}) - ${entry(name).description}\n`;

const block = (title: string, lines: string[]) =>
  lines.length ? `${title}\n${lines.map((l) => `    ${l}\n`).join('')}` : '';

function manual(name: string) {
  const doc = entry(name);
  const lesson = allLessons.find((l) => l.id === doc.lesson);
  return [
    block('NAME', [`${name} - ${doc.description}`]),
    block('SYNOPSIS', [doc.syntax]),
    block(
      'OPTIONS',
      Object.entries(doc.options ?? {}).map(([option, meaning]) => `${option}  ${meaning}`)
    ),
    block('EXAMPLES', doc.examples),
    block('SAFETY', [SAFETY[doc.safety]]),
    block('RELATED LESSON', lesson ? [`${lesson.title} (${lesson.group})`] : []),
    block('NOTE', ['Simulator page: only the options shown are supported.']),
  ].join('');
}

const man: Cmd = (_, [name]) => {
  if (!name) throw 'What manual page do you want?';
  return manual(name);
};

export const helpCommands: Record<string, Cmd> = {
  man,
  info: man,
  help: (_, [name]) => {
    if (!name) return `${[...docs.keys()].sort().join('  ')}\nAlso: ${OPERATORS}\n`;
    const doc = docs.get(name);
    if (!doc?.builtin) throw `no help topics match ${name}; try man ${name}`;
    return `${doc.syntax}: ${doc.description}\n`;
  },
  whatis: (_, names) => names.map(summary).join(''),
  apropos: (_, [word]) => {
    if (!word) throw 'usage: apropos WORD';
    const hits = [...docs].filter(([name, doc]) =>
      `${name} ${doc.description}`.toLowerCase().includes(word.toLowerCase())
    );
    if (!hits.length) throw `${word}: nothing appropriate`;
    return hits.map(([name]) => summary(name)).join('');
  },
  whereis: (_, names) =>
    names
      .map((name) => {
        const doc = docs.get(name);
        if (!doc || doc.builtin === 'shell-only') return `${name}:\n`;
        const s = section(name);
        return `${name}: /usr/bin/${name} /usr/share/man/man${s}/${name}.${s}.gz\n`;
      })
      .join(''),
  command: (_, [flag, name]) => {
    if (flag !== '-v' || !name) throw 'supported: command -v NAME';
    const doc = docs.get(name);
    if (!doc) throw '';
    return `${doc.builtin ? name : `/usr/bin/${name}`}\n`;
  },
};
