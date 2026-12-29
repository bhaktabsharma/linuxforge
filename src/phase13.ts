import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const at = (s: State, p: string) => {
  try {
    return get(s, p);
  } catch {
    return undefined;
  }
};
const text = (s: State, p: string) => at(s, p)?.data ?? '';
const group = 'Phase 13: archives and transfer';
export const phase13: Lesson[] = [
  {
    id: 'p13-tar',
    group,
    title: 'Creating and listing archives',
    text: [
      'tar bundles many files into one archive; -z adds gzip compression. List an archive before extracting one you did not make. Compression is only simulated here.',
    ],
    commands: [
      'tar -czf OUT.tar.gz -C DIR NAME: create.',
      'tar -tzf FILE: list.',
      'tar -xzf FILE -C DIR: extract.',
      'zip -r and unzip also work.',
    ],
    task: 'Archive /srv/data and save the list of its contents into ~/list.txt.',
    hint: 'tar -czf ~/data.tar.gz -C /srv data; tar -tzf ~/data.tar.gz > ~/list.txt',
    check: (s) => text(s, '~/list.txt').includes('data/customers.csv'),
    quiz: {
      q: 'What does -t do in tar?',
      options: ['Sets timestamps', 'Lists the contents', 'Tests the disk'],
      answer: 1,
      why: 'Listing changes nothing.',
    },
  },
  {
    id: 'p13-compress',
    group,
    title: 'Compressing single files',
    text: [
      'gzip, bzip2 and xz compress one file each and normally replace the original. They differ in speed and compression ratio.',
    ],
    commands: ['gzip FILE and gunzip FILE.gz', 'bzip2 / bunzip2, xz / unxz'],
    task: 'Copy /var/log/auth.log to your home and compress the copy with gzip.',
    hint: 'cp /var/log/auth.log ~/auth.log; gzip ~/auth.log',
    check: (s) => !!at(s, '~/auth.log.gz') && !at(s, '~/auth.log'),
    quiz: {
      q: 'What happens to the original by default?',
      options: ['It is replaced by the .gz file', 'Both are kept', 'It is encrypted'],
      answer: 0,
      why: 'Compression is not encryption.',
    },
  },
  {
    id: 'p13-hash',
    group,
    title: 'Verifying integrity',
    text: [
      'A SHA-256 checksum changes when content changes. Keep the reference checksums somewhere an attacker cannot also edit.',
    ],
    commands: [
      'sha256sum FILE: prints the hash.',
      'sha256sum -c SHA256SUMS: checks files against a list.',
    ],
    task: 'Check the files in /srv/data and save the results into ~/verify.txt.',
    hint: 'cd /srv/data; sha256sum -c SHA256SUMS > ~/verify.txt',
    check: (s) => text(s, '~/verify.txt').includes('config.ini: FAILED'),
    quiz: {
      q: 'What does a matching hash show?',
      options: ['The file is safe', 'Who created it', 'The content matches what was hashed'],
      answer: 2,
      why: 'It says nothing about whether the original was trustworthy.',
    },
  },
  {
    id: 'p13-transfer',
    group,
    title: 'Secure copy',
    text: [
      'scp copies files over SSH and uses the same keys. sftp and rsync are common too, but are not simulated yet.',
    ],
    commands: ['scp FILE student@web01:NAME: upload.', 'scp student@web01:NAME DIR: download.'],
    task: 'Set up key login, then upload an archive of /srv/data to web01 as data.tar.gz.',
    hint: 'ssh-keygen; ssh-copy-id student@web01; tar -czf ~/data.tar.gz -C /srv data; scp ~/data.tar.gz student@web01:data.tar.gz',
    check: (s) => !!s.remoteFiles?.['data.tar.gz'],
    quiz: {
      q: 'What protects an scp transfer?',
      options: ['SSH', 'FTP', 'Nothing'],
      answer: 0,
      why: 'The data is encrypted in transit.',
    },
  },
  {
    id: 'p13-restore',
    group,
    title: 'Testing a restore',
    text: [
      'A backup you have never restored is unproven. Restore into a separate directory so you do not overwrite live data, then compare.',
    ],
    commands: ['tar -xzf FILE -C DIR'],
    task: 'Back up /srv/data and restore it into ~/restore.',
    hint: 'tar -czf ~/b.tar.gz -C /srv data; mkdir -p ~/restore; tar -xzf ~/b.tar.gz -C ~/restore',
    check: (s) =>
      !!text(s, '/srv/data/config.ini') &&
      text(s, '~/restore/data/config.ini') === text(s, '/srv/data/config.ini'),
    quiz: {
      q: 'When can you trust a backup?',
      options: ['Once it is created', 'After a tested restore', 'Once it is compressed'],
      answer: 1,
      why: 'Restoring proves it is usable.',
    },
  },
];
