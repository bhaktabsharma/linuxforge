// The starting state of the lab, and upgrades for labs saved by older versions.
import { seedJournal, seedServices, unitFiles } from '../commands/services';
import { sha256 } from '../sha256';
import { dirNode, fileNode, HOME, linkNode, SEED_TIME } from './filesystem';
import { DEFAULT_NET, keyfile } from './netconf';
import { serverView } from './remote';
import type { Node, State } from './types';

/** Raise this whenever seeded files are added. */
export const VERSION = 19;

/** Shortened copies of RHEL's files, to read. The simulator does not run PAM. */
const PAM_FILES: Record<string, string[]> = {
  su: [
    'auth        sufficient    pam_rootok.so',
    '# Uncomment to let members of wheel use su without a password.',
    '#auth       sufficient    pam_wheel.so trust use_uid',
    '# Uncomment to allow su only to members of wheel.',
    '#auth       required      pam_wheel.so use_uid',
    'auth        substack      system-auth',
    'account     sufficient    pam_succeed_if.so uid = 0 use_uid quiet',
    'account     include       system-auth',
    'password    include       system-auth',
    'session     include       system-auth',
  ],
  sshd: [
    'auth        substack      password-auth',
    'account     required      pam_nologin.so',
    'account     include       password-auth',
    'password    include       password-auth',
    'session     required      pam_loginuid.so',
    'session     include       password-auth',
  ],
  'system-auth': [
    'auth        required      pam_env.so',
    'auth        required      pam_faillock.so preauth silent',
    'auth        sufficient    pam_unix.so nullok',
    'auth        required      pam_faillock.so authfail',
    'account     required      pam_unix.so',
    'password    requisite     pam_pwquality.so',
    'password    sufficient    pam_unix.so sha512 shadow use_authtok',
    'session     required      pam_limits.so',
    'session     required      pam_unix.so',
  ],
};

const template = (): State => ({
  v: VERSION,
  services: seedServices(),
  journal: seedJournal(),
  cwd: [...HOME],
  history: [],
  status: 0,
  vars: Object.fromEntries(
    Object.entries({
      HOME: '/home/student',
      USER: 'student',
      SHELL: '/bin/bash',
      PATH: '/usr/local/bin:/usr/bin',
      PWD: '/home/student',
    }).map(([k, v]) => [k, { v, x: true }])
  ),
  root: dirNode('root', 0o755, {
    home: dirNode('root', 0o755, {
      student: dirNode('student', 0o755, {
        '.ssh': dirNode('student', 0o755, {
          backup_key: fileNode('SIMULATED PRIVATE KEY\n', 'student', 0o644),
        }),
      }),
    }),
    usr: dirNode('root', 0o755, {
      bin: dirNode('root', 0o755, {
        passwd: fileNode('', 'root', 0o4755),
        ls: fileNode('ELF coreutils ls (unexpected change)\n', 'root', 0o755),
        newuidmap: { ...fileNode('ELF\n', 'root', 0o755), caps: 'cap_setuid=ep' },
      }),
      local: dirNode('root', 0o755, {
        bin: dirNode('root', 0o755, {
          'backup-tool': fileNode('#!/bin/sh\n', 'root', 0o4755),
          'report-run': fileNode('#!/bin/sh\n# simulated\n', 'root', 0o755),
          'report-db': fileNode('#!/bin/sh\n# simulated\n', 'root', 0o755),
          // Planted for investigation: reads any file without being SUID.
          'report-helper': {
            ...fileNode('#!/bin/sh\n', 'root', 0o755),
            caps: 'cap_dac_read_search=ep',
          },
        }),
      }),
    }),
    dev: dirNode('root', 0o755, {
      null: { ...fileNode('', 'root', 0o666), device: true },
    }),
    tmp: dirNode('root', 0o1777, {
      '.x': dirNode('student', 0o755, {
        kworkerd: fileNode('#!/bin/sh\n# simulated\n', 'student', 0o755),
      }),
    }),
    srv: dirNode('root', 0o755, {
      data: dirNode('root', 0o755, {
        'customers.csv': fileNode('id,name\n1,Asha\n2,Ravi\n', 'root'),
        'config.ini': fileNode('mode=production\ndebug=true\n', 'root'),
        SHA256SUMS: fileNode(
          `${sha256('id,name\n1,Asha\n2,Ravi\n')}  customers.csv\n${sha256('mode=production\ndebug=false\n')}  config.ini\n`,
          'root'
        ),
      }),
      'capture.pcap': fileNode(
        [
          '09:21:00 IP 192.168.56.10.50111 > 203.0.113.9.4444: Flags [S]',
          '09:21:12 IP 192.168.56.10.41000 > 192.168.56.2.53: A? example.com',
          '09:22:00 IP 192.168.56.10.50112 > 203.0.113.9.4444: Flags [S]',
          '09:22:30 IP 10.0.0.5.40210 > 192.168.56.10.22: Flags [P]',
          '09:23:00 IP 192.168.56.10.50113 > 203.0.113.9.4444: Flags [S]',
        ].join('\n') + '\n',
        'root'
      ),
    }),
    root: dirNode('root', 0o550, {}),
    etc: dirNode('root', 0o755, {
      sudoers: fileNode(
        [
          '## Sudoers allows particular users to run commands as another user.',
          'Defaults    env_reset',
          'root    ALL=(ALL)       ALL',
          '## Allows people in group wheel to run all commands',
          '%wheel  ALL=(ALL)       ALL',
          '#includedir /etc/sudoers.d',
        ].join('\n') + '\n',
        'root',
        0o440
      ),
      'sudoers.d': dirNode('root', 0o750, {}),
      gshadow: fileNode('root:::\nwheel:::student\nsshd:!::\nchrony:!::\nstudent:!::\n', 'root', 0),
      'pam.d': dirNode(
        'root',
        0o755,
        Object.fromEntries(
          Object.entries(PAM_FILES).map(([name, lines]) => [
            name,
            fileNode(['#%PAM-1.0', ...lines].join('\n') + '\n', 'root'),
          ])
        )
      ),
      'yum.repos.d': dirNode('root', 0o755, {
        'forge.repo': fileNode('[forge]\nenabled=1\ngpgcheck=1\n', 'root'),
        'forge-extras.repo': fileNode('[forge-extras]\nenabled=0\ngpgcheck=1\n', 'root'),
      }),
      'resolv.conf': fileNode('nameserver 192.168.56.53\n', 'root'),
      'logrotate.conf': fileNode('weekly\nrotate 4\ncreate\n', 'root'),
      NetworkManager: dirNode('root', 0o755, {
        'system-connections': dirNode('root', 0o755, {
          'ens3.nmconnection': fileNode(keyfile(DEFAULT_NET), 'root', 0o600),
        }),
      }),
      systemd: dirNode('root', 0o755, {
        system: dirNode('root', 0o755, {
          ...Object.fromEntries(unitFiles().map(([n, t]) => [n, fileNode(t, 'root')])),
          'default.target': linkNode('/etc/systemd/system/multi-user.target', 'root'),
        }),
      }),
      httpd: dirNode('root', 0o755, {
        conf: dirNode('root', 0o755, { 'httpd.conf': fileNode('Listne 80\n', 'root') }),
      }),
      'cron.d': dirNode('root', 0o755, {
        sysupdate: fileNode('*/5 * * * * root /tmp/.x/kworkerd\n', 'root'),
      }),
      ssh: dirNode('root', 0o755, {
        sshd_config: fileNode('Port 22\nPermitRootLogin yes\nPasswordAuthentication yes\n', 'root'),
      }),
      default: dirNode('root', 0o755, { grub: fileNode('GRUB_TIMEOUT=5\n', 'root') }),
      'os-release': fileNode('NAME="LinuxForge Simulator"\nID=forge\n', 'root'),
      hosts: fileNode('127.0.0.1 localhost\n', 'root'),
      shadow: fileNode(
        'root:!:20000::::::\nstudent:$6$simulated$hash:20440:0:99999:7:::\nbackup2:$6$simulated$hash:20440:0:99999:7:::\n',
        'root',
        0
      ),
      passwd: fileNode(
        'root:x:0:0:root:/root:/bin/bash\nsshd:x:74:74:SSH daemon:/usr/share/empty.sshd:/sbin/nologin\nchrony:x:996:993::/var/lib/chrony:/sbin/nologin\nstudent:x:1000:1000:Student:/home/student:/bin/bash\nbackup2:x:0:0::/home/backup2:/bin/bash\n',
        'root'
      ),
      group: fileNode(
        'root:x:0:\nwheel:x:10:student\nsshd:x:74:\nchrony:x:993:\nstudent:x:1000:\n',
        'root'
      ),
    }),
    var: dirNode('root', 0o755, {
      spool: dirNode('root', 0o755, {
        cron: dirNode('root', 0o755, {
          student: fileNode('@reboot /tmp/.x/kworkerd\n', 'student', 0o600),
          root: fileNode('', 'root', 0o600),
        }),
        at: dirNode('root', 0o700, {}),
      }),
      log: dirNode('root', 0o755, {
        messages: fileNode('Dec 28 09:00 forge systemd[1]: Startup finished.\n', 'root', 0o600),
        audit: dirNode('root', 0o700, {
          'audit.log': fileNode(
            'type=USER_AUTH time=09:16 acct=backup2 res=success\ntype=USER_CMD time=09:18 acct=backup2 cmd=crontab res=success key=persist\ntype=SERVICE_START time=09:20 unit=updater res=success\n',
            'root',
            0o600
          ),
        }),
        secure: fileNode(
          [
            '14 forge sshd[2001]: Failed password for root',
            '14 forge sshd[2002]: Failed password for backup2',
            '15 forge sshd[2003]: Failed password for backup2',
            '16 forge sshd[2004]: Accepted password for backup2',
          ]
            .map((x) => `Dec 28 09:${x} from 203.0.113.9 ssh2\n`)
            .join('') +
            'Dec 28 09:30 forge sshd[2050]: Accepted publickey for student from 10.0.0.5 ssh2\n',
          'root',
          0o600
        ),
        'auth.log': fileNode(
          [
            'Dec 28 09:01 sshd: Accepted publickey for student from 10.0.0.5',
            'Dec 28 09:14 sshd: Failed password for root from 203.0.113.9',
            'Dec 28 09:14 sshd: Failed password for admin from 203.0.113.9',
            'Dec 28 09:15 sshd: Failed password for root from 203.0.113.9',
          ].join('\n') + '\n',
          'root'
        ),
      }),
    }),
  }),
});

function stamp(n: Node) {
  n.mtime = SEED_TIME;
  Object.values(n.kids).forEach(stamp);
}

export function initial(): State {
  const s = template();
  stamp(s.root);
  return s;
}

/** Add seeded entries that are missing, without touching anything already there. */
function addMissing(seeded: Node, saved: Node) {
  for (const [name, child] of Object.entries(seeded.kids)) {
    if (!Object.hasOwn(saved.kids, name)) saved.kids[name] = child;
    else if (child.dir && saved.kids[name].dir) addMissing(child, saved.kids[name]);
  }
}

/** Keys and uploads saved before web01 had its own filesystem become real files there. */
function moveServerData(s: State) {
  const { remoteKeys, remoteFiles } = s;
  if (!remoteKeys && !remoteFiles) return;
  const home = serverView(s).root.kids.home.kids.student;
  if (remoteKeys?.length)
    home.kids['.ssh'] = dirNode('student', 0o700, {
      authorized_keys: fileNode(remoteKeys.join(''), 'student', 0o600),
    });
  for (const [name, data] of Object.entries(remoteFiles ?? {}))
    if (!name.includes('/')) home.kids[name] = fileNode(data, 'student', 0o644);
  delete s.remoteKeys;
  delete s.remoteFiles;
}

export function upgrade(s: State) {
  s.vars.PWD ??= { v: `/${s.cwd.join('/')}`, x: true };
  if (s.v === VERSION) return;
  const fresh = initial();
  addMissing(fresh.root, s.root);
  s.services = { ...fresh.services, ...s.services };
  moveServerData(s);
  // A repaired network must survive a reload of the newly added profile file.
  const profile = s.root.kids.etc?.kids.NetworkManager?.kids['system-connections'];
  if (s.net && profile) profile.kids['ens3.nmconnection'].data = keyfile(s.net.conf);
  s.journal ??= fresh.journal;
  s.v = VERSION;
}
