import type { State } from './core/types';
import { fileText as data } from './check';
import type { Lesson } from './curriculum';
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
  {
    id: 'p06-su',
    group,
    title: 'Switching users',
    text: [
      'su starts a new shell as another user and exit returns to yours. su - gives a full login: that user’s home directory and environment. The prompt ends in # for root.',
      'On RHEL, administrators usually prefer sudo: it needs no root password and logs each command. sudo -i gives a root shell when you need several commands in a row. who shows who is logged in.',
    ],
    commands: [
      'sudo -i: a root shell. exit leaves it.',
      'sudo su - NAME: become another user.',
      'sudo -u NAME COMMAND: one command as that user.',
      'whoami and id show who you are now.',
    ],
    task: 'Start a root shell with sudo -i. Look around, then type exit to return.',
    hint: 'sudo -i',
    check: (s) => s.logins?.at(-1)?.user === 'root',
    quiz: {
      q: 'What does the - in su - add?',
      options: ['No password', 'The target user’s login environment', 'A log entry'],
      answer: 1,
      why: 'Without it you keep your current directory and most variables.',
    },
  },
  {
    id: 'p06-sudoers',
    group,
    title: 'Who may use sudo',
    text: [
      '/etc/sudoers lists rules such as: who where=(as whom) commands. A name starting with % is a group. Extra rules go in files under /etc/sudoers.d.',
      'A mistake there can stop sudo working for everyone, so edit with visudo, which refuses to save a file it cannot parse. Allow exact commands rather than ALL where you can.',
    ],
    commands: [
      '%wheel ALL=(ALL) ALL: members of wheel may run anything.',
      'asha ALL=(root) NOPASSWD: /usr/bin/systemctl restart webapp: one exact command.',
      'sudo visudo -f /etc/sudoers.d/NAME: edit a rule file.',
      'sudo visudo -c: check every file. sudo -l: what you may run.',
    ],
    task: 'Create /etc/sudoers.d/backup allowing the group backup to run /usr/bin/tar as root.',
    hint: "echo '%backup ALL=(root) /usr/bin/tar' | sudo tee /etc/sudoers.d/backup",
    check: (s) =>
      /^%backup\s+ALL=\(root\)\s+\/usr\/bin\/tar$/m.test(data(s, '/etc/sudoers.d/backup')),
    quiz: {
      q: 'Why is a rule allowing sudo tar risky?',
      options: [
        'tar is slow',
        'tar as root can read or overwrite any file, and can run programs',
        'tar needs a password',
      ],
      answer: 1,
      why: 'Many ordinary programs give full control when run as root. Check before you allow one.',
    },
  },
  {
    id: 'p06-groups',
    group,
    title: 'Group membership and gshadow',
    text: [
      '/etc/group names each group and its supplementary members. /etc/gshadow holds group passwords and administrators; only root can read it. Group passwords are rarely used.',
      'A new membership applies to shells started after the change. Removing someone from a group does not end what they already run.',
    ],
    commands: [
      'sudo gpasswd -a USER GROUP: add to a group.',
      'sudo gpasswd -d USER GROUP: remove.',
      'sudo getent gshadow GROUP: the protected record.',
    ],
    task: 'Create the group audit and add student to it with gpasswd.',
    hint: 'sudo groupadd audit; sudo gpasswd -a student audit',
    check: (s) => !!row(s, 'group', 'audit')?.[3].split(',').includes('student'),
    quiz: {
      q: 'Who can read /etc/gshadow?',
      options: ['Everyone', 'Only root', 'Members of the group'],
      answer: 1,
      why: 'Like shadow, it can hold password hashes.',
    },
  },
  {
    id: 'p06-pam',
    group,
    title: 'PAM: how logins are checked',
    text: [
      'Pluggable Authentication Modules let programs such as sshd, su and sudo share one set of login rules. Each service has a file in /etc/pam.d. Lines are read in order, by type: auth, account, password, session.',
      'The control word says what a result means: required must succeed but the stack continues, requisite stops at once on failure, sufficient can end the stack with success. The simulator does not run PAM: these files are shortened copies for reading. Never edit PAM on a real server without a second root session open.',
    ],
    commands: [
      'ls /etc/pam.d: one file for each service.',
      'cat /etc/pam.d/system-auth: the shared rules.',
      'pam_faillock locks after repeated failures; pam_pwquality checks new passwords; pam_wheel limits su.',
    ],
    task: 'Save the lines of /etc/pam.d/su that mention pam_wheel into ~/pam-wheel.txt.',
    hint: 'grep pam_wheel /etc/pam.d/su > ~/pam-wheel.txt',
    check: (s) => data(s, '~/pam-wheel.txt').includes('required      pam_wheel.so'),
    quiz: {
      q: 'What does requisite do when its module fails?',
      options: ['Nothing', 'Stops the stack at once', 'Skips the next line'],
      answer: 1,
      why: 'required records the failure and carries on; requisite returns immediately.',
    },
  },
];
