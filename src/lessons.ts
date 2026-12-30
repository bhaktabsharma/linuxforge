// Every lesson and mission, in course order.
import { lessons, type Lesson } from './curriculum';
import { missions } from './missions';
import { phase01 } from './phase01';
import { phase02 } from './phase02';
import { phase03 } from './phase03';
import { phase04_05 } from './phase04-05';
import { phase05 } from './phase05';
import { phase06 } from './phase06';
import { phase07 } from './phase07';
import { phase08 } from './phase08';
import { phase09 } from './phase09';
import { phase10 } from './phase10';
import { phase11 } from './phase11';
import { phase12 } from './phase12';
import { phase13 } from './phase13';
import { phase14 } from './phase14';

export type { Lesson };

export const allLessons: Lesson[] = [
  ...lessons,
  ...phase01,
  ...phase02,
  ...phase03,
  ...phase04_05,
  ...phase05,
  ...phase06,
  ...phase07,
  ...phase08,
  ...phase09,
  ...phase10,
  ...phase11,
  ...phase12,
  ...phase13,
  ...phase14,
  ...missions.map((m) => ({ ...m, group: 'Practice missions', text: [m.learn] })),
];

/** Split a "syntax: meaning" entry. Colons inside a command (/etc/passwd, 0:0) are kept. */
export function parseCommandEntry(raw: string) {
  const separator = /: (?=[A-Za-z-])/.exec(raw);
  if (!separator) return { cmd: raw, desc: '' };
  return { cmd: raw.slice(0, separator.index).trim(), desc: raw.slice(separator.index + 2).trim() };
}
