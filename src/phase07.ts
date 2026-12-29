import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const at = (s: State, p: string) => {
  try {
    return get(s, p);
  } catch {
    return undefined;
  }
};
const group = 'Phase 07: file permissions';
export const phase07: Lesson[] = [
  {
    id: 'p07-model',
    group,
    title: 'Reading and changing permissions',
    calc: true,
    text: [
      'Each file has permissions for its owner, its group and others. Only the first matching class applies.',
      'On a file, r reads, w changes content and x runs it. On a directory, r lists names, w changes entries (with x) and x lets you pass through.',
    ],
    commands: ['chmod 640 FILE: octal, where r=4, w=2, x=1.', 'chmod u=rw,go= FILE: symbolic.'],
    task: 'Create ~/secret.txt that only its owner can read and write.',
    hint: 'touch ~/secret.txt; chmod 600 ~/secret.txt',
    check: (s) => at(s, '~/secret.txt')?.mode === 0o600,
    quiz: {
      q: 'What does x allow on a directory?',
      options: ['Running the directory', 'Passing through to items inside', 'Listing names'],
      answer: 1,
      why: 'Listing names needs r.',
    },
  },
  {
    id: 'p07-owner',
    group,
    title: 'Ownership and shared directories',
    text: [
      'root can change a file’s owner. SGID on a directory makes new files inherit its group, which suits team folders.',
      'A new group membership takes effect at your next login on real systems. Here it applies to your next command.',
    ],
    commands: [
      'sudo chown USER:GROUP FILE',
      'sudo chgrp GROUP FILE',
      'chmod 2770 DIR: SGID plus full access for owner and group.',
    ],
    task: 'Make /srv/team for the group analysts with mode 2770.',
    hint: 'sudo groupadd analysts; sudo mkdir /srv/team; sudo chgrp analysts /srv/team; sudo chmod 2770 /srv/team',
    check: (s) => {
      const n = at(s, '/srv/team');
      return n?.group === 'analysts' && n.mode === 0o2770;
    },
    quiz: {
      q: 'What does SGID on a directory do?',
      options: ['New files inherit its group', 'Anyone can delete files', 'Files run as root'],
      answer: 0,
      why: 'The team keeps shared group ownership.',
    },
  },
  {
    id: 'p07-umask',
    group,
    title: 'Default permissions and umask',
    text: [
      'The umask removes permissions from new files and directories. Files start from 666 and directories from 777. A mask of 027 gives files 640. This simulator starts at 022.',
    ],
    commands: ['umask: shows the mask.', 'umask 027: sets it for this shell.'],
    task: 'Set the umask to 027, then create ~/private.log.',
    hint: 'umask 027; touch ~/private.log',
    check: (s) => at(s, '~/private.log')?.mode === 0o640,
    quiz: {
      q: 'With umask 022, what mode does a new file get?',
      options: ['755', '622', '644'],
      answer: 2,
      why: '666 with the write bits for group and others removed.',
    },
  },
  {
    id: 'p07-special',
    group,
    title: 'Auditing SUID and the sticky bit',
    text: [
      'A SUID program runs with its owner’s rights. passwd needs this, but an unexpected root SUID file is a serious risk.',
      'The sticky bit on /tmp stops users deleting each other’s files.',
    ],
    commands: ['find /usr -perm -4000: lists SUID files.', 'sudo chmod u-s FILE: removes SUID.'],
    task: 'Find the unexpected SUID program under /usr and remove its SUID bit. Leave passwd unchanged.',
    hint: 'sudo chmod u-s /usr/local/bin/backup-tool',
    check: (s) => {
      const bad = at(s, '/usr/local/bin/backup-tool'),
        ok = at(s, '/usr/bin/passwd');
      return !!bad && !(bad.mode & 0o4000) && !!ok && !!(ok.mode & 0o4000);
    },
    quiz: {
      q: 'Why does /tmp have the sticky bit?',
      options: [
        'To protect users’ files from each other’s deletion',
        'To make files run',
        'To encrypt files',
      ],
      answer: 0,
      why: 'Everyone can write there.',
    },
  },
];
