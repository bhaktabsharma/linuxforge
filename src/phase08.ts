import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const data = (s: State, p: string) => {
  try {
    return get(s, p).data;
  } catch {
    return '';
  }
};
const proc = (s: State, pid: number) => s.procs?.find((p) => p.pid === pid);
const group = 'Phase 08: processes';
export const phase08: Lesson[] = [
  {
    id: 'p08-view',
    group,
    title: 'Seeing what is running',
    text: [
      'A process is a running program with a process ID (PID) and a parent (PPID). Common states: R running, S sleeping, T stopped, Z zombie.',
    ],
    commands: [
      'ps aux: every process with CPU use.',
      'ps -ef: includes parent IDs.',
      'pstree: parent and child view.',
      'top, free, uptime: load and memory.',
    ],
    task: 'Save the full process list into ~/procs.txt.',
    hint: 'ps aux > ~/procs.txt',
    check: (s) => data(s, '~/procs.txt').includes('kworkerd'),
    quiz: {
      q: 'What is a zombie process?',
      options: [
        'Finished but not yet collected by its parent',
        'Using all the memory',
        'Running as root',
      ],
      answer: 0,
      why: 'Only its process table entry remains.',
    },
  },
  {
    id: 'p08-investigate',
    group,
    title: 'Investigating a suspicious process',
    text: [
      'Look at CPU use, the path, the user and the parent. A program in a hidden /tmp directory with a name like a kernel worker deserves investigation, but is not proof by itself.',
      'Record it first. Suspending it keeps it available for examination.',
    ],
    commands: ['kill -STOP PID: suspends.', 'kill -CONT PID: resumes.'],
    task: 'Save ps -ef output to ~/evidence-ps.txt, then suspend the suspicious process.',
    hint: 'ps -ef > ~/evidence-ps.txt; kill -STOP 1666',
    check: (s) =>
      data(s, '~/evidence-ps.txt').includes('/tmp/.x/kworkerd') && proc(s, 1666)?.stat === 'T',
    quiz: {
      q: 'Why suspend before killing?',
      options: ['To save disk space', 'To keep it available for examination', 'To delete its file'],
      answer: 1,
      why: 'Killing loses its memory and state.',
    },
  },
  {
    id: 'p08-control',
    group,
    title: 'Signals and priority',
    text: [
      'TERM asks a process to exit cleanly. KILL forces it and cannot be handled, so use it last. A higher nice value means lower priority.',
      'Background jobs (&, jobs, fg, bg) are not simulated yet.',
    ],
    commands: [
      'kill PID: sends TERM.',
      'pkill NAME: signals by name.',
      'renice 10 PID: lowers priority.',
    ],
    task: 'End the sleep process (PID 1450) and set your bash (PID 1200) to nice value 10.',
    hint: 'kill 1450; renice 10 1200',
    check: (s) => !!s.procs && !proc(s, 1450) && proc(s, 1200)?.ni === 10,
    quiz: {
      q: 'Which signal cannot be caught or ignored?',
      options: ['TERM', 'HUP', 'KILL'],
      answer: 2,
      why: 'The kernel enforces it.',
    },
  },
];
