import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const data = (s: State, p: string) => {
  try {
    return get(s, p).data;
  } catch {
    return '';
  }
};
const group = 'Phase 01: getting started with RHEL';
export const phase01: Lesson[] = [
  {
    id: 'p01-boot',
    group,
    title: 'Installing and booting RHEL',
    text: [
      'The RHEL installer (Anaconda) asks where to install, how to partition the disk, which software to include and which accounts to create.',
      'At boot, GRUB2 loads the kernel and an initramfs, a small temporary filesystem with what is needed to reach the real root filesystem. The kernel then starts systemd, which brings up services until it reaches a target such as multi-user.target (text) or graphical.target, where you log in.',
    ],
    commands: [
      'grep TEXT FILE: prints matching lines. /etc/default/grub holds GRUB2 settings; on real systems the menu must be regenerated after editing it.',
    ],
    task: 'Save the GRUB_TIMEOUT line from /etc/default/grub into ~/timeout.txt.',
    hint: 'grep GRUB_TIMEOUT /etc/default/grub > ~/timeout.txt',
    check: (s) => data(s, '~/timeout.txt') === 'GRUB_TIMEOUT=5\n',
    quiz: {
      q: 'What is process 1 on RHEL?',
      options: ['Bash', 'systemd', 'GRUB2'],
      answer: 1,
      why: 'The kernel starts systemd first.',
    },
  },
  {
    id: 'p01-shell',
    group,
    title: 'Bash, prompts and command syntax',
    text: [
      'You can reach a shell from a virtual console, a terminal window or an SSH session. A prompt ending in $ normally means a regular user; # normally means root.',
      'Commands usually read: command, options, arguments. In ls -l /etc, ls is the command, -l an option and /etc the argument.',
    ],
    commands: ['echo $SHELL: prints the value of SHELL, your login shell. Output: /bin/bash'],
    task: 'Save the path of your login shell into ~/shell.txt.',
    hint: 'echo $SHELL > ~/shell.txt',
    check: (s) => data(s, '~/shell.txt') === '/bin/bash\n',
    quiz: {
      q: 'In ls -l /etc, what is -l?',
      options: ['An option', 'An argument', 'A directory'],
      answer: 0,
      why: 'Options change how a command behaves.',
    },
  },
  {
    id: 'p01-vars',
    group,
    title: 'Variables and quoting',
    text: [
      'NAME=value creates a shell variable, with no spaces around =. export makes it an environment variable, which programs you start can inherit. Never put secrets in variables you print or share.',
      'Double quotes allow $NAME to expand. Single quotes keep it as literal text.',
    ],
    commands: [
      'export NAME=value: sets and exports a variable.',
      'env or printenv NAME: shows exported variables.',
    ],
    task: 'Create an environment variable CASE with the value 42.',
    hint: 'export CASE=42',
    check: (s) => s.vars.CASE?.x === true && s.vars.CASE.v === '42',
    quiz: {
      q: 'Which quotes stop $HOME from expanding?',
      options: ['Double quotes', 'Neither kind', 'Single quotes'],
      answer: 2,
      why: 'Single quotes keep every character literal.',
    },
  },
  {
    id: 'p01-paths',
    group,
    title: 'Built-ins, PATH, paths and shortcuts',
    text: [
      'Built-ins such as cd are part of the shell. Other commands are program files that the shell finds by searching the directories in PATH. A broken PATH causes "command not found".',
      'Absolute paths start at /. Relative paths start from your current directory; .. means the parent.',
      'Press Tab to complete names, the up and down arrows to recall commands, and Ctrl+L to clear the screen.',
    ],
    commands: [
      'type NAME: says whether NAME is a built-in or a program.',
      'history: lists earlier commands.',
    ],
    task: 'Record what kind of command cd is in ~/kind.txt.',
    hint: 'type cd > ~/kind.txt',
    check: (s) => data(s, '~/kind.txt').includes('builtin'),
    quiz: {
      q: 'Which path is absolute?',
      options: ['logs/auth.log', '../etc', '/var/log'],
      answer: 2,
      why: 'It starts at /.',
    },
  },
  {
    id: 'p01-sudo',
    group,
    title: 'Switching users and sudo',
    text: [
      'su - starts a root login shell and asks for the root password. sudo runs one command with raised privileges and normally asks for your own password. On RHEL, members of the wheel group are usually allowed to use it.',
      'This simulator has sudo only, lets student use it and asks for no password. Real systems are stricter.',
    ],
    commands: [
      'sudo COMMAND: runs one command as root. A redirect such as > is still done by your own shell, without root rights.',
    ],
    task: 'Create the root-owned file /etc/motd.',
    hint: 'sudo touch /etc/motd',
    check: (s) => {
      try {
        return get(s, '/etc/motd').owner === 'root';
      } catch {
        return false;
      }
    },
    quiz: {
      q: 'Why can sudo echo hi > /etc/motd fail?',
      options: [
        'echo cannot run with sudo',
        'Your own shell opens the file',
        'root cannot write in /etc',
      ],
      answer: 1,
      why: 'The redirect happens without root rights.',
    },
  },
];
