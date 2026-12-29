import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const data = (s: State, p: string) => {
  try {
    return get(s, p).data;
  } catch {
    return '';
  }
};
const row = (s: State, f: string, n: string) =>
  data(s, '/etc/' + f)
    .split('\n')
    .map((l) => l.split(':'))
    .find((r) => r[0] === n);
const group = 'Phase 06: users and groups';
export const phase06: Lesson[] = [
  {
    id: 'p06-accounts',
    group,
    title: 'How accounts are stored',
    text: [
      '/etc/passwd has one line per account: name, x, UID, GID, comment, home and shell. Password hashes live in /etc/shadow, which only root can read. /etc/group lists groups.',
      'On RHEL, regular users usually start at UID 1000. Service accounts have low UIDs and often a nologin shell.',
    ],
    commands: [
      'getent passwd NAME: looks up an account.',
      'id NAME and groups NAME: show membership.',
    ],
    task: 'Save the student account line into ~/me-account.txt.',
    hint: 'getent passwd student > ~/me-account.txt',
    check: (s) => data(s, '~/me-account.txt').includes('student:x:1000'),
    quiz: {
      q: 'What does x in the second field mean?',
      options: [
        'The hash is in /etc/shadow',
        'The account is disabled',
        'There is no home directory',
      ],
      answer: 0,
      why: 'This keeps hashes out of a world-readable file.',
    },
  },
  {
    id: 'p06-create',
    group,
    title: 'Creating users and groups',
    text: [
      'Each user has one primary group and may have supplementary groups. Members of wheel can use sudo here, so add people to it only when they need it.',
      '/etc/sudoers controls sudo; on real systems edit it only with visudo.',
    ],
    commands: [
      'sudo groupadd NAME',
      'sudo useradd -G GROUP NAME',
      'sudo usermod -aG GROUP NAME: -a appends.',
      'sudo passwd NAME: simulated, nothing is typed.',
    ],
    task: 'Create the group analysts and a user asha who belongs to it.',
    hint: 'sudo groupadd analysts; sudo useradd -G analysts asha',
    check: (s) => !!row(s, 'group', 'analysts')?.[3].split(',').includes('asha'),
    quiz: {
      q: 'What does usermod -G do without -a?',
      options: ['Adds one group', 'Replaces the supplementary groups', 'Deletes the user'],
      answer: 1,
      why: 'You can remove someone from wheel by accident.',
    },
  },
  {
    id: 'p06-aging',
    group,
    title: 'Password aging and locking',
    text: [
      'Aging limits how long a password stays valid. Locking a password blocks password logins, but an SSH key may still work. To disable an account fully, also expire it (usermod -e 1 on real systems, not simulated).',
      'Follow your organisation’s policy on how often passwords change.',
    ],
    commands: [
      'sudo chage -M DAYS NAME: maximum age.',
      'sudo chage -l NAME: shows it.',
      'sudo usermod -L NAME locks; -U unlocks.',
    ],
    task: 'Set the maximum password age for student to 90 days.',
    hint: 'sudo chage -M 90 student',
    check: (s) => row(s, 'shadow', 'student')?.[4] === '90',
    quiz: {
      q: 'What does locking a password stop?',
      options: ['Every kind of access', 'Running processes', 'Password logins'],
      answer: 2,
      why: 'Keys and existing sessions need separate action.',
    },
  },
  {
    id: 'p06-audit',
    group,
    title: 'Investigating unusual accounts',
    text: [
      'Any account with UID 0 has root power, whatever its name. A second UID 0 account is a serious warning sign, though you still need evidence before calling it an attack.',
      'Record what you find before changing it. Locking preserves the account as evidence.',
    ],
    commands: [
      'grep :x:0: /etc/passwd: lists UID 0 accounts.',
      'sudo usermod -L -s /sbin/nologin NAME: blocks password and shell logins.',
    ],
    task: 'Record every UID 0 account in ~/uid0.txt, then lock the unexpected one and give it the shell /sbin/nologin.',
    hint: 'grep :x:0: /etc/passwd > ~/uid0.txt; sudo usermod -L -s /sbin/nologin backup2',
    check: (s) =>
      data(s, '~/uid0.txt').includes('backup2') &&
      row(s, 'passwd', 'backup2')?.[6] === '/sbin/nologin' &&
      !!row(s, 'shadow', 'backup2')?.[1].startsWith('!'),
    quiz: {
      q: 'Which UID has root power?',
      options: ['0', '1000', '74'],
      answer: 0,
      why: 'The kernel checks the number, not the name.',
    },
  },
];
