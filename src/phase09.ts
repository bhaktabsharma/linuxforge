import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const data = (s: State, p: string) => {
  try {
    return get(s, p).data;
  } catch {
    return '';
  }
};
const group = 'Phase 09: services and scheduled jobs';
export const phase09: Lesson[] = [
  {
    id: 'p09-status',
    group,
    title: 'systemd and service status',
    text: [
      'A service is a long-running background program. systemd manages it through a unit file. Active means running now; enabled means it starts at boot. Targets group units for a boot state.',
    ],
    commands: [
      'systemctl status NAME',
      'sudo systemctl start, stop or restart NAME',
      'sudo systemctl enable --now NAME: enable and start.',
    ],
    task: 'Save the status of sshd into ~/sshd-status.txt.',
    hint: 'systemctl status sshd > ~/sshd-status.txt',
    check: (s) => data(s, '~/sshd-status.txt').includes('active (running)'),
    quiz: {
      q: 'What does enable do?',
      options: ['Starts the service now only', 'Sets it to start at boot', 'Deletes the unit'],
      answer: 1,
      why: 'Add --now to also start it.',
    },
  },
  {
    id: 'p09-failed',
    group,
    title: 'Lab: a service will not start',
    text: [
      'The web server httpd has failed. Read its status and journal before changing anything, fix the cause, then start it and check again.',
    ],
    commands: [
      'systemctl --failed: failed units.',
      'journalctl -u NAME: messages for one unit.',
      'Its configuration is /etc/httpd/conf/httpd.conf.',
    ],
    task: 'Diagnose httpd and get it running.',
    hint: 'sudo sed -i s/Listne/Listen/ /etc/httpd/conf/httpd.conf; sudo systemctl start httpd',
    check: (s) => s.services?.httpd?.active === 'active',
    quiz: {
      q: 'Which shows one unit’s log messages?',
      options: ['journalctl -u NAME', 'systemctl enable NAME', 'crontab -l'],
      answer: 0,
      why: '-u filters by unit.',
    },
  },
  {
    id: 'p09-cron',
    group,
    title: 'Scheduling with cron',
    text: [
      'A crontab line has five time fields (minute, hour, day of month, month, weekday) then the command. systemd timers are another way to schedule work; they are not simulated.',
      'crontab FILE replaces your whole table, so list it first.',
    ],
    commands: ['crontab -l: lists your jobs.', 'crontab -e: edits them.'],
    task: 'Add a job that runs /usr/bin/date every day at 02:30, keeping existing lines.',
    hint: 'Run crontab -e, add 30 2 * * * /usr/bin/date, then Save.',
    solution: 'crontab -l > ~/c; echo "30 2 * * * /usr/bin/date" >> ~/c; crontab ~/c',
    check: (s) => /^30 2 \* \* \* \/usr\/bin\/date$/m.test(data(s, '/var/spool/cron/student')),
    quiz: {
      q: 'When does 0 3 * * 0 run?',
      options: ['Every day at 3 PM', 'Every 3 minutes', 'Sundays at 03:00'],
      answer: 2,
      why: 'Weekday 0 is Sunday.',
    },
  },
  {
    id: 'p09-persist',
    group,
    title: 'Hunting persistence',
    text: [
      'Attackers may use services or cron jobs to restart a program. Save the unit as evidence before disabling it.',
      'Then check cron too: crontab -l and the files in /etc/cron.d.',
    ],
    commands: [
      'systemctl cat NAME: shows the unit file.',
      'sudo systemctl disable --now NAME: stops it and removes it from boot.',
    ],
    task: 'Find the suspicious service, save its unit into ~/updater.txt, then disable and stop it.',
    hint: 'systemctl cat updater > ~/updater.txt; sudo systemctl disable --now updater',
    check: (s) =>
      data(s, '~/updater.txt').includes('/tmp/.x/kworkerd') &&
      s.services?.updater?.enabled === false &&
      s.services.updater.active !== 'active',
    quiz: {
      q: 'Is the system now clean?',
      options: [
        'Yes, one fix is enough',
        'No, check cron and other persistence',
        'Yes, after a reboot',
      ],
      answer: 1,
      why: 'Here two cron entries also run the same file.',
    },
  },
];
