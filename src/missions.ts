import { get, type State } from './engine';
const file = (s: State) => (p: string) => {
  try {
    return get(s, '~/' + p);
  } catch {
    return undefined;
  }
};
export const missions = [
  {
    id: 'dirs',
    title: 'Make a case folder',
    learn:
      'A directory holds files. mkdir NAME creates one and touch NAME creates an empty file. Paths starting with ~ begin in your home directory. "File exists" means the name is already taken.',
    task: 'Create the directory ~/evidence and an empty or filled file report.txt inside it.',
    hint: 'mkdir ~/evidence, then touch ~/evidence/report.txt',
    check: (s: State) => file(s)('evidence/report.txt')?.dir === false,
  },
  {
    id: 'perm',
    title: 'Restrict the report',
    learn:
      'Permissions cover owner, group and others. Add read 4, write 2, execute 1 for each. chmod 640 FILE lets the owner read and write, the group read, others nothing. ls -l shows the result.',
    task: 'Set ~/evidence/report.txt to mode 640.',
    hint: 'chmod 640 ~/evidence/report.txt',
    check: (s: State) => file(s)('evidence/report.txt')?.mode === 0o640,
  },
  {
    id: 'logs',
    title: 'Find failed logins',
    learn:
      'grep TEXT FILE prints matching lines. > saves output, replacing the file (>> appends). Repeated failures from one address can indicate password guessing, but are not proof of a breach.',
    task: 'Save only the failed password lines from /var/log/auth.log into ~/evidence/failed.txt.',
    hint: 'grep "Failed password" /var/log/auth.log > ~/evidence/failed.txt',
    check: (s: State) => {
      const l = file(s)('evidence/failed.txt')?.data.trim().split('\n');
      return l?.length === 3 && l.every((x) => x.includes('Failed password'));
    },
  },
];
