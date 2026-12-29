import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const data = (s: State, p: string) => {
  try {
    return get(s, '~/' + p).data;
  } catch {
    return '';
  }
};
const help = 'Phase 04: getting help',
  text = 'Phase 05: working with text';
export const phase04_05: Lesson[] = [
  {
    id: 'p04-man',
    group: help,
    title: 'Manual pages',
    text: [
      'Linux documents itself. A manual page gives a name, a synopsis and details. In the synopsis, [ ] marks optional parts and ... means repeatable.',
      'Real manuals have numbered sections: 1 user commands, 5 file formats, 8 administration. Press q to leave the viewer.',
    ],
    commands: [
      'man NAME: opens a manual page.',
      'man 5 passwd: picks a section on real systems (not simulated).',
    ],
    task: 'Save the manual page for ls into ~/ls-help.txt.',
    hint: 'man ls > ~/ls-help.txt',
    check: (s) => data(s, 'ls-help.txt').includes('SYNOPSIS'),
    quiz: {
      q: 'Which section describes file formats?',
      options: ['1', '5', '8'],
      answer: 1,
      why: 'For example, man 5 passwd describes /etc/passwd.',
    },
  },
  {
    id: 'p04-search',
    group: help,
    title: 'Finding the right command',
    text: ['When you know the task but not the command, search the short descriptions by keyword.'],
    commands: ['apropos WORD: searches descriptions.', 'whatis NAME: describes one command.'],
    task: 'Find commands related to links and save the list into ~/links.txt.',
    hint: 'apropos link > ~/links.txt',
    check: (s) => data(s, 'links.txt').includes('ln (1)'),
    quiz: {
      q: 'Which searches descriptions by keyword?',
      options: ['apropos', 'whatis', 'which'],
      answer: 0,
      why: 'whatis needs the command name.',
    },
  },
  {
    id: 'p04-help',
    group: help,
    title: 'Built-in help and error messages',
    text: [
      'Built-ins are documented by help. Many programs also accept --help on real systems.',
      'Read errors from left to right: the program, the item and the reason. "command not found" points to spelling or PATH.',
    ],
    commands: [
      'help cd: help for a built-in.',
      'whereis NAME: program and manual locations.',
      'command -v NAME: how a name resolves.',
    ],
    task: 'Save the built-in help for cd into ~/cd-help.txt.',
    hint: 'help cd > ~/cd-help.txt',
    check: (s) => data(s, 'cd-help.txt').includes('cd [DIR]'),
    quiz: {
      q: 'What does "Permission denied" mean?',
      options: [
        'The file is missing',
        'The command is misspelled',
        'Your user lacks a needed right',
      ],
      answer: 2,
      why: 'Check ownership and mode with ls -l.',
    },
  },
  {
    id: 'p05-view',
    group: text,
    title: 'Viewing parts of a file',
    text: ['Logs can be huge, so read the part you need. New entries are appended at the end.'],
    commands: [
      'head -n 5 FILE: first five lines.',
      'tail -n 5 FILE: last five lines.',
      'wc -l FILE: counts lines.',
    ],
    task: 'Save the last two lines of /var/log/auth.log into ~/recent.txt.',
    hint: 'tail -n 2 /var/log/auth.log > ~/recent.txt',
    check: (s) => {
      const t = data(s, 'recent.txt').trim().split('\n');
      return t.length === 2 && t[1].includes('09:15');
    },
    quiz: {
      q: 'Which shows the newest entries in a log?',
      options: ['head', 'tail', 'wc'],
      answer: 1,
      why: 'Logs grow at the end.',
    },
  },
  {
    id: 'p05-filter',
    group: text,
    title: 'Counting events with pipelines',
    text: [
      'Small tools combine into an analysis: select lines, cut out a field, sort, then count. In this log the source address is field 10. Check the layout before trusting a field number.',
    ],
    commands: [
      'cut -d " " -f10: takes field 10, split on spaces.',
      'sort | uniq -c: counts identical lines.',
    ],
    task: 'Count failed logins per source address and save the result into ~/sources.txt.',
    hint: 'grep Failed /var/log/auth.log | cut -d " " -f10 | sort | uniq -c > ~/sources.txt',
    check: (s) => /^\s*3 203\.0\.113\.9\n$/.test(data(s, 'sources.txt')),
    quiz: {
      q: 'Why sort before uniq?',
      options: [
        'uniq only merges adjacent lines',
        'uniq reads only numbers',
        'sort removes errors',
      ],
      answer: 0,
      why: 'Sorting puts identical lines together.',
    },
  },
];
