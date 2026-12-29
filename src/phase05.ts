import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const data = (s: State, p: string) => {
  try {
    return get(s, p).data;
  } catch {
    return '';
  }
};
const group = 'Phase 05: working with text';
export const phase05: Lesson[] = [
  {
    id: 'p05-edit',
    group,
    title: 'Editing files',
    text: [
      'nano is a simple editor. vi and vim have modes: press i to type, Esc to stop, :wq to save and quit, or :q! to quit without saving. Vim modes are not simulated here.',
      'Back up important configuration files before you edit them.',
    ],
    commands: ['sudo nano FILE: edits a root-owned file. Use the Save and Close buttons here.'],
    task: 'Add the line 10.0.0.20 web01 to /etc/hosts.',
    hint: 'Run sudo nano /etc/hosts, add the line, then Save.',
    solution: 'echo "10.0.0.20 web01" | sudo tee -a /etc/hosts',
    check: (s) => /^10\.0\.0\.20\s+web01\s*$/m.test(data(s, '/etc/hosts')),
    quiz: {
      q: 'In vim, which quits without saving?',
      options: [':wq', ':q!', 'i'],
      answer: 1,
      why: 'The ! discards your changes.',
    },
  },
  {
    id: 'p05-tee',
    group,
    title: 'Writing protected files with tee',
    text: [
      'A redirect is opened by your own shell, so sudo does not apply to it. Piping into sudo tee lets the command that writes the file run as root.',
    ],
    commands: [
      'tee FILE: writes input to FILE and the screen, replacing the file.',
      'tee -a FILE: appends.',
    ],
    task: 'Set the login message in /etc/motd to Authorized use only.',
    hint: 'echo "Authorized use only" | sudo tee /etc/motd',
    check: (s) => data(s, '/etc/motd').trim() === 'Authorized use only',
    quiz: {
      q: 'Which option makes tee append?',
      options: ['-a', '-i', '-r'],
      answer: 0,
      why: 'Without -a, tee replaces the content.',
    },
  },
  {
    id: 'p05-sed',
    group,
    title: 'Changing text with sed and tr',
    text: [
      'sed edits text line by line and tr swaps or deletes characters. Preview a sed change without -i first.',
      'Disabling direct root login over SSH is common hardening. On a real server, test with sudo sshd -t, reload the service, and keep your current session open until a new login works.',
    ],
    commands: [
      'sed "s/old/new/" FILE: prints the changed text.',
      'sed -i: changes the file itself.',
      'tr a-z A-Z: converts input to upper case.',
    ],
    task: 'Disable root login in /etc/ssh/sshd_config.',
    hint: 'sudo sed -i "s/PermitRootLogin yes/PermitRootLogin no/" /etc/ssh/sshd_config',
    check: (s) => /^PermitRootLogin no$/m.test(data(s, '/etc/ssh/sshd_config')),
    quiz: {
      q: 'Without -i, what happens to the file?',
      options: ['It is overwritten', 'It is deleted', 'It stays unchanged'],
      answer: 2,
      why: 'The result is only printed.',
    },
  },
];
