import { fileText as data, nodeAt as at } from './check';
import type { Lesson } from './curriculum';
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
      'service NAME status: the older form, still found in scripts and guides.',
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
    id: 'p09-deps',
    group,
    title: 'Lab: a dependency fails',
    text: [
      'A unit can depend on others. Requires= means it cannot run without the other unit, Wants= means it would like it, and After= only sets the order: on its own it starts nothing.',
      'When report fails, the cause may be in a unit it requires. After editing a unit file, real systemd needs daemon-reload. This simulator reads unit files every time, but practise the habit.',
    ],
    commands: [
      'systemctl list-dependencies NAME: the tree of units it needs.',
      'systemctl cat NAME: the unit file, including ExecStart.',
      'sudo systemctl daemon-reload: read changed unit files.',
    ],
    task: 'Start the report service. Find which unit is at fault and repair its unit file.',
    hint: 'sudo systemctl start report; journalctl -u report-db; ls /usr/local/bin; sudo sed -i s/report-dbd/report-db/ /etc/systemd/system/report-db.service; sudo systemctl daemon-reload; sudo systemctl start report',
    solution:
      'sudo sed -i s/report-dbd/report-db/ /etc/systemd/system/report-db.service; sudo systemctl daemon-reload; sudo systemctl start report',
    check: (s) => s.services?.report?.active === 'active',
    quiz: {
      q: 'A unit has After=db.service but no Requires= or Wants=. What happens when it starts?',
      options: [
        'db is started first',
        'db is not started; only the order is set if both start',
        'It fails at once',
      ],
      answer: 1,
      why: 'Ordering and requirement are separate settings.',
    },
  },
  {
    id: 'p09-targets',
    group,
    title: 'Targets and boot',
    text: [
      'A target is a named group of units. Servers normally boot to multi-user.target and desktops to graphical.target. rescue.target and emergency.target are for repairs.',
      'Enabling a unit links it to the target named in its [Install] section. sudo systemctl isolate TARGET switches at once on a real system; it is not simulated.',
    ],
    commands: [
      'systemctl get-default: the target used at boot.',
      'sudo systemctl set-default multi-user.target: changes it.',
      'systemctl list-dependencies: what that target brings up.',
      'systemd-analyze blame: which services took longest (simulated timings).',
    ],
    task: 'Save the default target and its dependency tree into ~/boot.txt.',
    hint: 'systemctl get-default > ~/boot.txt; systemctl list-dependencies >> ~/boot.txt',
    check: (s) => {
      const text = data(s, '~/boot.txt');
      return text.includes('multi-user.target') && text.includes('sshd.service');
    },
    quiz: {
      q: 'Which target suits a server with no desktop?',
      options: ['graphical.target', 'multi-user.target', 'emergency.target'],
      answer: 1,
      why: 'It starts network services without a graphical login.',
    },
  },
  {
    id: 'p09-socket',
    group,
    title: 'Socket units',
    text: [
      'With socket activation, systemd itself listens on the port and starts the service when the first connection arrives. Rarely used services then use no memory until needed.',
      'For a security review this matters: a port can be open although its service is not running. ss shows systemd as the owner.',
    ],
    commands: [
      'sudo systemctl enable --now hello.socket: start listening.',
      'sudo ss -tlnp: who holds each port.',
      'nc -zv localhost 7777: make a connection.',
    ],
    task: 'Start hello.socket, check that hello.service is not running yet, then connect to port 7777 so that it starts.',
    hint: 'sudo systemctl enable --now hello.socket; systemctl is-active hello; nc -zv localhost 7777; systemctl is-active hello',
    check: (s) => s.services?.hello?.active === 'active',
    quiz: {
      q: 'Port 7777 is open but hello.service is inactive. Why?',
      options: [
        'The port scan is wrong',
        'systemd is listening and will start the service on a connection',
        'The service crashed',
      ],
      answer: 1,
      why: 'That is socket activation.',
    },
  },
  {
    id: 'p09-cron',
    group,
    title: 'Scheduling with cron',
    text: [
      'A crontab line has five time fields (minute, hour, day of month, month, weekday) then the command. systemd timers are another way to schedule work, covered next.',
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
    id: 'p09-timers',
    group,
    title: 'systemd timers',
    text: [
      'A .timer unit starts the .service of the same name on a schedule. Enable the timer, not the service: a service started only by a timer usually has no [Install] section.',
      'OnCalendar=daily means midnight. Persistent=true runs a missed job after the machine was off. Unlike cron, each run is logged under its unit. Time does not pass here, so timers are listed but never fire.',
    ],
    commands: [
      'sudo systemctl enable --now NAME.timer: schedule it.',
      'systemctl list-timers: what runs next.',
      'systemd-analyze calendar daily: check a time expression.',
    ],
    task: 'Schedule the daily backup by enabling and starting backup.timer.',
    hint: 'systemctl cat backup.timer; sudo systemctl enable --now backup.timer; systemctl list-timers',
    solution: 'sudo systemctl enable --now backup.timer',
    check: (s) => {
      const timer = s.services?.['backup.timer'];
      return timer?.active === 'active' && timer.enabled;
    },
    quiz: {
      q: 'backup.timer is enabled. Which unit does the work by default?',
      options: ['backup.service', 'crond.service', 'multi-user.target'],
      answer: 0,
      why: 'A timer starts the service with the same name unless Unit= says otherwise.',
    },
  },
  {
    id: 'p09-at',
    group,
    title: 'Running something once with at',
    text: [
      'cron and timers repeat. at runs commands once, at a given time, and needs the atd service. A minimal RHEL or Debian install may need the at package first.',
      'Queued jobs are a persistence trick too, so include atq in an investigation. This simulator keeps the job and never runs it.',
    ],
    commands: [
      "echo 'COMMAND' | at now + 30 minutes: queue a job.",
      'atq: list jobs.',
      'at -c NUMBER: show what a job runs.',
      'atrm NUMBER: delete one.',
    ],
    task: 'Queue /usr/bin/date to run once, 30 minutes from now, and list the queue.',
    hint: "echo '/usr/bin/date' | at now + 30 minutes; atq",
    check: (s) =>
      Object.values(at(s, '/var/spool/at')?.kids ?? {}).some((job) =>
        job.data.includes('/usr/bin/date')
      ),
    quiz: {
      q: 'How do you see the commands inside queued job 3?',
      options: ['atq 3', 'at -c 3', 'crontab -l'],
      answer: 1,
      why: 'atq lists jobs; at -c prints one.',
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
