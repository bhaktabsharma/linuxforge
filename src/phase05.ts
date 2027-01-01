import { fileText as data } from './check';
import type { Lesson } from './curriculum';
const group = 'Phase 05: working with text';
export const phase05: Lesson[] = [
  {
    id: 'p05-edit',
    group,
    title: 'Editing files',
    text: [
      'nano is a simple editor. vi and vim have modes: press i to type, Esc to stop, :wq to save and quit, or :q! to quit without saving. Try vim itself in the next lessons.',
      'Back up important configuration files before you edit them.',
    ],
    commands: ['sudo nano FILE: edits a root-owned file. Use the Save and Close buttons here.'],
    task: 'Add the line 10.0.0.20 app01 to /etc/hosts.',
    hint: 'Run sudo nano /etc/hosts, add the line, then Save.',
    solution: 'echo "10.0.0.20 app01" | sudo tee -a /etc/hosts',
    check: (s) => /^10\.0\.0\.20\s+app01\s*$/m.test(data(s, '/etc/hosts')),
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
  {
    id: 'p05-vim',
    group,
    title: 'Editing with vi',
    text: [
      'vi is installed on almost every Linux server, so learn enough to make a change and get out. It has modes: keys are commands in normal mode, text in insert mode, and the line starting with : is command-line mode.',
      'Press i to insert, then Esc to return to normal mode. Type :wq and Enter to save and quit, or :q! to leave without saving. The simulator has a small subset of vi.',
    ],
    commands: [
      'vi FILE: opens the file in normal mode.',
      'i, a, o: insert before the cursor, after it, or on a new line below.',
      'dd, yy, p, x, u: delete or copy a line, paste, delete a character, undo.',
      ':w saves, :q quits, :wq does both, :q! discards changes.',
    ],
    task: 'Use vi to create ~/note.txt containing the line: hello from vi',
    hint: 'Run vi ~/note.txt, press i, type the line, press Esc, then type :wq and Enter.',
    solution: "echo 'hello from vi' > ~/note.txt",
    check: (s) => data(s, '~/note.txt').split('\n').includes('hello from vi'),
    quiz: {
      q: 'You changed a file in vi by mistake. How do you leave without saving?',
      options: [':wq', ':q!', 'Esc twice'],
      answer: 1,
      why: ':q! quits and throws the changes away.',
    },
  },
  {
    id: 'p05-pager',
    group,
    title: 'Paging and joining files',
    text: [
      'less shows a long file one screen at a time without changing it. Space moves forward, b moves back and q quits. In a pipeline it passes text on like cat.',
      'paste joins files side by side, a line from each. It is handy for turning two lists into a table.',
    ],
    commands: [
      'less FILE: read a file. ls -l /etc | less reads long output.',
      'paste A B: columns separated by a tab.',
      'paste -d: A B: use : between the columns.',
      'paste -s -d, A: put all the lines of A on one line.',
    ],
    task: 'Make ~/users.txt with the lines asha and ravi, ~/roles.txt with admin and analyst, then join them with : into ~/team.txt.',
    hint: "printf 'asha\\nravi\\n' > ~/users.txt; printf 'admin\\nanalyst\\n' > ~/roles.txt; paste -d: ~/users.txt ~/roles.txt > ~/team.txt",
    check: (s) => data(s, '~/team.txt') === 'asha:admin\nravi:analyst\n',
    quiz: {
      q: 'Which key leaves less?',
      options: ['q', 'x', 'Ctrl+S'],
      answer: 0,
      why: 'q quits the pager.',
    },
  },
];
