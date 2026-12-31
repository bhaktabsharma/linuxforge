import { fileText as data } from './check';
import type { Lesson } from './curriculum';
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
  {
    id: 'p02-alias',
    group,
    title: 'Aliases',
    text: [
      'An alias is a short name that the shell replaces with a longer command before running it. It only applies to the first word of a command, and it takes effect from the next line.',
      'Aliases last as long as the shell. On a real system you add them to ~/.bashrc to keep them; this simulator does not read that file.',
    ],
    commands: [
      "alias NAME='COMMAND': creates one. Quote a command that has spaces.",
      'alias: lists every alias.',
      'type NAME: tells you whether a name is an alias, a built-in or a program.',
      'unalias NAME: removes one.',
    ],
    task: 'Create an alias named ll that runs ls -l.',
    hint: "alias ll='ls -l'",
    check: (s) => s.aliases?.ll === 'ls -l',
    quiz: {
      q: 'How do you run the real rm when rm is an alias?',
      options: ['\\rm', 'alias rm', 'rm --alias'],
      answer: 0,
      why: 'Quoting or escaping any part of the name stops alias replacement.',
    },
  },
  {
    id: 'p02-format',
    group,
    title: 'Formatted output and the calendar',
    text: [
      'printf writes text in a layout you describe. %s takes the next argument as text and %d as a whole number. Unlike echo, it adds no newline unless you write \\n.',
      'If there are more arguments than the format uses, printf repeats the format. This is useful for turning a list into lines.',
    ],
    commands: [
      "printf '%s\\n' a b c: one argument on each line.",
      "printf '%-10s%5d\\n' disk 42: left and right aligned columns.",
      'cal: this month. cal 1 2027 shows one month and cal 2027 a whole year.',
    ],
    task: 'Save the calendar for January 2027 into ~/cal.txt.',
    hint: 'cal 1 2027 > ~/cal.txt',
    check: (s) => data(s, '~/cal.txt').includes('January 2027'),
    quiz: {
      q: 'What does printf print for: printf "%s-" a b',
      options: ['a-b', 'a-b-', 'a b-'],
      answer: 1,
      why: 'The format is applied once for each argument, including the dash.',
    },
  },
  {
    id: 'p02-jobs',
    group,
    title: 'Background jobs',
    text: [
      'A command ending in & runs in the background, so the shell takes your next command at once. The shell calls it a job and gives it a job number as well as a process ID.',
      'Ctrl+Z stops the foreground job on a real terminal. Here, stop a job with kill -STOP %1. Time does not pass in the simulator, so fg finishes a job at once.',
    ],
    commands: [
      'sleep 300 &: starts a job. $! holds its process ID.',
      'jobs: lists the jobs of this shell.',
      'bg %1: continues a stopped job. fg %1 brings it to the foreground.',
      'kill %1: ends a job by its job number.',
    ],
    task: 'Start sleep 300 in the background and leave it running.',
    hint: 'sleep 300 &',
    check: (s) => Boolean(s.jobs?.some((j) => s.procs?.some((p) => p.pid === j.pid))),
    quiz: {
      q: 'What does & at the end of a command do?',
      options: ['Runs it as root', 'Runs it in the background', 'Appends its output to a file'],
      answer: 1,
      why: 'The shell does not wait for a background job.',
    },
  },
];
