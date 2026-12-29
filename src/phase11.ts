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
const group = 'Phase 11: logs';
export const phase11: Lesson[] = [
  {
    id: 'p11-where',
    group,
    title: 'Where logs live',
    text: [
      'On RHEL, /var/log/messages holds general messages, secure holds authentication, cron holds scheduled jobs and audit/audit.log holds audit records. Debian and Ubuntu use syslog and auth.log instead.',
      'journald collects messages; rsyslog can write them to text files or forward them to a central server.',
    ],
    commands: ['ls /var/log: lists the logs.', 'dmesg: kernel messages.'],
    task: 'Save a listing of /var/log into ~/logs-list.txt.',
    hint: 'ls /var/log > ~/logs-list.txt',
    check: (s) => {
      const t = text(s, '~/logs-list.txt');
      return t.includes('secure') && t.includes('messages');
    },
    quiz: {
      q: 'Where does RHEL record authentication?',
      options: ['/var/log/secure', '/var/log/auth.log', '/var/log/boot.log'],
      answer: 0,
      why: 'auth.log is the Debian-family name.',
    },
  },
  {
    id: 'p11-journal',
    group,
    title: 'journalctl and logger',
    text: [
      'logger writes your own message to the system log, which is useful for testing that logging works and for marking maintenance.',
    ],
    commands: [
      'logger -t TAG MESSAGE',
      'journalctl -t TAG: messages with that tag.',
      'journalctl -n 5: last five entries.',
    ],
    task: 'Log the message backup test with the tag drill, then save the matching journal entries into ~/drill.txt.',
    hint: 'logger -t drill "backup test"; journalctl -t drill > ~/drill.txt',
    check: (s) => text(s, '~/drill.txt').includes('backup test'),
    quiz: {
      q: 'What does logger do?',
      options: ['Deletes logs', 'Writes a message to the system log', 'Rotates logs'],
      answer: 1,
      why: 'Anyone can log, so check who wrote an entry.',
    },
  },
  {
    id: 'p11-awk',
    group,
    title: 'Extracting fields with awk',
    text: [
      'awk splits each line into fields: $1 is the first and $NF the last. A pattern in front selects lines. This simulator supports only simple print programs.',
    ],
    commands: [
      "awk '/Failed/ {print $9}' FILE",
      "awk -F: '{print $1}' /etc/passwd: splits on colons.",
    ],
    task: 'Count the failed logins for each account in /var/log/secure and save the result into ~/targets.txt.',
    hint: "sudo awk '/Failed/ {print $9}' /var/log/secure | sort | uniq -c > ~/targets.txt",
    check: (s) => {
      const t = text(s, '~/targets.txt');
      return /2 backup2/.test(t) && /1 root/.test(t);
    },
    quiz: {
      q: 'What is $NF?',
      options: ['The number of files', 'The file name', 'The last field'],
      answer: 2,
      why: 'NF is the number of fields.',
    },
  },
  {
    id: 'p11-rotate',
    group,
    title: 'Rotation and retention',
    text: [
      'logrotate renames old logs, starts new ones and eventually deletes the oldest. Copy logs you need as evidence before they age out.',
    ],
    commands: ['sudo logrotate -f /etc/logrotate.conf: forces a rotation.'],
    task: 'Force a log rotation.',
    hint: 'sudo logrotate -f /etc/logrotate.conf',
    check: (s) => !!at(s, '/var/log/messages.1'),
    quiz: {
      q: 'Why rotate logs?',
      options: ['To limit size while keeping history', 'To hide events', 'To speed up the CPU'],
      answer: 0,
      why: 'Retention settings decide how much history remains.',
    },
  },
  {
    id: 'p11-timeline',
    group,
    title: 'Building an incident timeline',
    text: [
      'Combine sources in time order: the login, the change, then the service start. Synchronised clocks (chronyd on RHEL) make this reliable.',
      'Audit records here are simplified. Note what each source shows and what it does not prove.',
    ],
    commands: [
      'sudo ausearch -k persist: audit events with that key.',
      'sudo aureport: a summary.',
      'journalctl -u updater',
    ],
    task: 'In ~/timeline.txt, record the successful password login, the persist audit event and the updater start, in time order.',
    hint: 'sudo grep "Accepted password" /var/log/secure > ~/timeline.txt; sudo ausearch -k persist >> ~/timeline.txt; journalctl -u updater >> ~/timeline.txt',
    check: (s) => {
      const t = text(s, '~/timeline.txt'),
        a = t.indexOf('09:16'),
        b = t.indexOf('09:18'),
        c = t.indexOf('09:20');
      return a >= 0 && b > a && c > b;
    },
    quiz: {
      q: 'Why synchronise clocks across servers?',
      options: ['To save power', 'To order events from different machines', 'To compress logs'],
      answer: 1,
      why: 'Clock drift distorts the sequence.',
    },
  },
];
