import type { State } from './core/types';
import { fileText as data } from './check';
import type { Lesson } from './curriculum';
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
      'A command ending in & runs in the background; jobs, fg and bg manage it (Phase 02). nice starts a command at a lower priority, and killall signals every process with that exact name.',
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
  {
    id: 'p08-monitor',
    group,
    title: 'Watching memory and load',
    text: [
      'vmstat prints one line of figures: r is the number of processes wanting the CPU, si and so show swapping, us, sy, id and wa split CPU time into user, system, idle and waiting for disk. On a real system the first line is an average since boot, so read the later ones.',
      'htop is a friendlier, interactive version of top. Debian and Ubuntu often include it; RHEL does not, and takes it from the extra EPEL repository. Here the forge-extras repository stands in for EPEL.',
    ],
    commands: [
      'vmstat 1 5: five samples, one second apart.',
      'sudo dnf install -y htop: once its repository is enabled.',
      'free -h and uptime: memory and load averages.',
    ],
    task: 'Enable the forge-extras repository, install htop and run it, then save three vmstat samples to ~/vmstat.txt.',
    hint: 'sudo sed -i s/enabled=0/enabled=1/ /etc/yum.repos.d/forge-extras.repo; sudo dnf install -y htop; htop; vmstat 1 3 > ~/vmstat.txt',
    check: (s) =>
      !!s.pkgs?.htop &&
      data(s, '~/vmstat.txt')
        .split('\n')
        .filter((l) => /^\s*\d/.test(l)).length >= 3,
    quiz: {
      q: 'si and so stay high in vmstat. What does that suggest?',
      options: [
        'The disk is full',
        'The system is short of memory and swapping',
        'The CPU is idle',
      ],
      answer: 1,
      why: 'Pages are being moved to and from swap.',
    },
  },
  {
    id: 'p08-lsof',
    group,
    title: 'Which process has it open?',
    text: [
      'lsof lists open files, including network sockets. It answers two common questions: which program owns this port, and what is this process using?',
      'Without root you only see your own processes, so an empty answer does not prove a port is free. A minimal RHEL install may need sudo dnf install lsof first.',
    ],
    commands: [
      'sudo lsof -i :22: who uses port 22.',
      'lsof -p PID: everything one process has open.',
      'sudo lsof /tmp/.x/kworkerd: who is running or holding a file.',
    ],
    task: 'Find which program listens on port 22 and save the output to ~/port22.txt.',
    hint: 'sudo lsof -i :22 > ~/port22.txt',
    check: (s) => /^sshd .*LISTEN/m.test(data(s, '~/port22.txt')),
    quiz: {
      q: 'As a normal user, lsof -i :22 prints nothing. What does that show?',
      options: [
        'Nothing uses port 22',
        'Only that none of your own processes use it',
        'The network is down',
      ],
      answer: 1,
      why: 'Other users’ files are hidden from you.',
    },
  },
];
