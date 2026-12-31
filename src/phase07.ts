import { fileText, nodeAt as at } from './check';
import type { Lesson } from './curriculum';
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
  {
    id: 'p07-acl',
    group,
    title: 'Access control lists',
    text: [
      'Permissions name one owner and one group. An access control list adds entries for further users and groups. ls -l marks such a file with +.',
      'The mask limits every entry except the owner and others. After chmod changes the group permissions of a file with an ACL, it is the mask that changed, so check getfacl for the effective rights.',
    ],
    commands: [
      'getfacl FILE: show the entries.',
      'setfacl -m u:NAME:r FILE: let one user read.',
      'setfacl -x u:NAME FILE: remove that entry.',
      'setfacl -b FILE: remove all extra entries.',
    ],
    task: 'Give the user asha read access to /srv/data/config.ini with an ACL. Create her first if she does not exist.',
    hint: 'sudo useradd asha; sudo setfacl -m u:asha:r /srv/data/config.ini',
    check: (s) => Boolean((at(s, '/srv/data/config.ini')?.acl?.users.asha ?? 0) & 4),
    quiz: {
      q: 'getfacl shows user:asha:rw- with mask::r--. What can asha do?',
      options: ['Read and write', 'Only read', 'Nothing'],
      answer: 1,
      why: 'The effective rights are the entry limited by the mask.',
    },
  },
  {
    id: 'p07-defacl',
    group,
    title: 'Default ACLs on shared directories',
    text: [
      'A default ACL on a directory is copied to everything created inside it, and replaces the umask there. Subdirectories inherit it too.',
      'It only affects new entries. Use setfacl -R for files that already exist.',
    ],
    commands: [
      'setfacl -d -m g:NAME:rwx DIR: new files are open to the group.',
      'setfacl -k DIR: remove the default ACL.',
      'getfacl DIR: lines starting with default: are inherited.',
    ],
    task: 'Create /srv/shared with a default ACL giving the group analysts read, write and execute.',
    hint: 'sudo groupadd analysts; sudo mkdir -p /srv/shared; sudo setfacl -d -m g:analysts:rwx /srv/shared',
    check: (s) => at(s, '/srv/shared')?.defaultAcl?.groups.analysts === 7,
    quiz: {
      q: 'Which files get a default ACL entry?',
      options: ['All files already there', 'Files created afterwards', 'Only hidden files'],
      answer: 1,
      why: 'Existing files keep what they have.',
    },
  },
  {
    id: 'p07-caps',
    group,
    title: 'File capabilities',
    text: [
      'Linux splits root’s power into capabilities. A program can be given just one, such as cap_net_bind_service to listen below port 1024, instead of being SUID root.',
      'Some capabilities are as strong as root: cap_dac_read_search reads any file and cap_setuid can become any user. An audit for SUID files misses them, so search for capabilities too.',
    ],
    commands: [
      'getcap -r /usr: find files with capabilities.',
      'sudo setcap cap_net_bind_service+ep FILE: grant one.',
      'sudo setcap -r FILE: remove them.',
    ],
    task: 'Save the list of files under /usr that have capabilities into ~/caps.txt, and decide which one does not belong.',
    hint: 'getcap -r /usr > ~/caps.txt',
    check: (s) => fileText(s, '~/caps.txt').includes('cap_dac_read_search'),
    quiz: {
      q: 'Why check capabilities in a security review?',
      options: [
        'They slow the system down',
        'They can give root-like power without the SUID bit',
        'They stop backups',
      ],
      answer: 1,
      why: 'A planted capability is a quiet way to keep privileges.',
    },
  },
];
