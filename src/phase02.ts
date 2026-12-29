import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const data = (s: State, p: string) => {
  try {
    return get(s, p).data;
  } catch {
    return '';
  }
};
const group = 'Phase 02: the command line';
export const phase02: Lesson[] = [
  {
    id: 'p02-streams',
    group,
    title: 'Input, output and errors',
    text: [
      'Every command has three standard streams: input (0), output (1) and error (2). By default you type the input and see both outputs on screen.',
      'Redirection points a stream at a file. A pipe, |, sends one command’s output to the next command’s input.',
    ],
    commands: [
      '> replaces a file with output; >> appends.',
      '2> saves error messages.',
      '< reads input from a file, as in cat < /etc/hosts.',
    ],
    task: 'List the missing path /nope and save the error into ~/errors.txt.',
    hint: 'ls /nope 2> ~/errors.txt',
    check: (s) => data(s, '~/errors.txt').includes('No such file'),
    quiz: {
      q: 'Which operator redirects errors?',
      options: ['>', '2>', '<'],
      answer: 1,
      why: '2 is the error stream.',
    },
  },
  {
    id: 'p02-status',
    group,
    title: 'Chaining and exit status',
    text: [
      'A command returns 0 for success and another number for failure. $? holds the status of the last one. 127 means the command was not found.',
    ],
    commands: [
      'a ; b runs both.',
      'a && b runs b only if a succeeds.',
      'a || b runs b only if a fails.',
    ],
    task: 'Run the command false, then save its exit status into ~/status.txt.',
    hint: 'false; echo $? > ~/status.txt',
    check: (s) => data(s, '~/status.txt') === '1\n',
    quiz: {
      q: 'In a && b, when does b run?',
      options: ['When a succeeds', 'When a fails', 'Always'],
      answer: 0,
      why: '&& continues only on success.',
    },
  },
  {
    id: 'p02-glob',
    group,
    title: 'Wildcards and escaping',
    text: [
      'The shell expands wildcards before the command runs. * matches any run of characters and ? matches one. Hidden files are skipped unless the pattern starts with a dot.',
      'Quotes or a backslash keep a wildcard literal. Preview a pattern with echo before using it with rm.',
    ],
    commands: [
      'echo *.log: shows what the pattern matches. If nothing matches, the pattern stays as typed.',
    ],
    task: 'Create a.log, b.log and c.txt in your home, then save a listing of only the .log files into ~/logs.txt.',
    hint: 'touch ~/a.log ~/b.log ~/c.txt; ls ~/*.log > ~/logs.txt',
    check: (s) => {
      const t = data(s, '~/logs.txt');
      return t.includes('a.log') && t.includes('b.log') && !t.includes('c.txt');
    },
    quiz: {
      q: 'What does ? match?',
      options: ['Any run of characters', 'Only digits', 'Exactly one character'],
      answer: 2,
      why: 'Use * for any number of characters.',
    },
  },
  {
    id: 'p02-info',
    group,
    title: 'Who and where you are',
    text: [
      'Check your identity and machine before changing anything, especially when you work over SSH on several systems.',
    ],
    commands: [
      'id: user and group IDs.',
      'hostname: machine name.',
      'date: current date and time.',
      'which NAME: path of a program.',
    ],
    task: 'Save your identity details into ~/id.txt.',
    hint: 'id > ~/id.txt',
    check: (s) => data(s, '~/id.txt').includes('uid=1000'),
    quiz: {
      q: 'What is the user ID of root?',
      options: ['0', '1', '1000'],
      answer: 0,
      why: 'UID 0 is the superuser.',
    },
  },
];
