import { nodeAt as at, fileText as text } from './check';
import { tunnels } from './core/remote';
import type { Lesson } from './curriculum';
const group = 'Phase 10: SSH';
export const phase10: Lesson[] = [
  {
    id: 'p10-keys',
    group,
    title: 'Key pairs',
    text: [
      'SSH encrypts remote logins. A key pair has a private key that stays on your machine and a public key that goes into authorized_keys on the server.',
      'Protect real private keys with a passphrase. Keys here are fake practice data.',
    ],
    commands: ['ssh-keygen -t ed25519: creates a key pair.'],
    task: 'Create an Ed25519 key pair in the default location.',
    hint: 'ssh-keygen -t ed25519',
    check: (s) => at(s, '~/.ssh/id_ed25519')?.mode === 0o600 && !!at(s, '~/.ssh/id_ed25519.pub'),
    quiz: {
      q: 'Which file do you copy to a server?',
      options: ['id_ed25519', 'id_ed25519.pub', 'known_hosts'],
      answer: 1,
      why: 'The private key never leaves your machine.',
    },
  },
  {
    id: 'p10-perms',
    group,
    title: 'Fixing key permissions',
    text: [
      'ssh refuses a private key that other users can read. The .ssh directory should be 700 and private keys 600.',
    ],
    commands: ['ls -la ~/.ssh: shows the permissions.'],
    task: 'Secure the .ssh directory and the exposed backup_key.',
    hint: 'chmod 700 ~/.ssh; chmod 600 ~/.ssh/backup_key',
    check: (s) => at(s, '~/.ssh')?.mode === 0o700 && at(s, '~/.ssh/backup_key')?.mode === 0o600,
    quiz: {
      q: 'What does ssh do with a private key others can read?',
      options: ['Refuses to use it', 'Uses it silently', 'Deletes it'],
      answer: 0,
      why: 'It may already be copied, so replace exposed keys too.',
    },
  },
  {
    id: 'p10-connect',
    group,
    title: 'Key-based login',
    text: [
      'On first contact ssh records the server’s host key in known_hosts. On real systems compare the fingerprint with a trusted source before accepting it. This simulator accepts it for you.',
    ],
    commands: [
      'ssh-copy-id user@host: installs your public key.',
      'ssh user@host: connects. The practice server is student@web01.',
    ],
    task: 'Set up key login to student@web01, connect and save the output into ~/ssh.txt.',
    hint: 'ssh-keygen; ssh-copy-id student@web01; ssh student@web01 > ~/ssh.txt',
    check: (s) => text(s, '~/ssh.txt').includes('Connected to web01'),
    quiz: {
      q: 'What does known_hosts help detect?',
      options: ['Weak passwords', 'Full disks', 'Impostor servers'],
      answer: 2,
      why: 'A changed host key triggers a warning.',
    },
  },
  {
    id: 'p10-harden',
    group,
    title: 'Hardening the SSH server',
    text: [
      'Common hardening turns off direct root login and password logins. Make sure your key works first, validate the file, and keep your current session open until a new login succeeds.',
    ],
    commands: [
      'sudo sshd -t: checks the configuration.',
      'sudo systemctl restart sshd: applies it.',
    ],
    task: 'Set PermitRootLogin and PasswordAuthentication to no, validate and restart sshd.',
    hint: 'sudo sed -i "s/PermitRootLogin yes/PermitRootLogin no/" /etc/ssh/sshd_config; sudo sed -i "s/PasswordAuthentication yes/PasswordAuthentication no/" /etc/ssh/sshd_config; sudo sshd -t; sudo systemctl restart sshd',
    check: (s) => {
      const c = text(s, '/etc/ssh/sshd_config');
      return (
        /^PermitRootLogin no$/m.test(c) &&
        /^PasswordAuthentication no$/m.test(c) &&
        s.services?.sshd?.active === 'active'
      );
    },
    quiz: {
      q: 'What should you do before closing your session?',
      options: ['Confirm a new login works', 'Reboot at once', 'Delete known_hosts'],
      answer: 0,
      why: 'Otherwise a mistake can lock you out.',
    },
  },
  {
    id: 'p10-logins',
    group,
    title: 'Investigating SSH logins',
    text: [
      'RHEL records authentication in /var/log/secure; Debian and Ubuntu use /var/log/auth.log. Look for failures followed by success from one address.',
    ],
    commands: ['sudo grep TEXT /var/log/secure: searches the log.'],
    task: 'Find the successful password login and save that line into ~/intrusion.txt.',
    hint: 'sudo grep "Accepted password" /var/log/secure > ~/intrusion.txt',
    check: (s) => text(s, '~/intrusion.txt').includes('backup2 from 203.0.113.9'),
    quiz: {
      q: 'Repeated failures then a success suggests what?',
      options: ['A guessed password worth investigating', 'Nothing at all', 'A full disk'],
      answer: 0,
      why: 'Confirm with other evidence.',
    },
  },
  {
    id: 'p10-server',
    group,
    title: 'authorized_keys on the server',
    text: [
      'The server lists the public keys that may log in to an account in ~/.ssh/authorized_keys, one per line. Adding a line grants access, so attackers add their own key to keep it: read this file during any investigation.',
      'By default sshd ignores the file if the home directory, .ssh or the file itself can be changed by others. .ssh should be 700 and authorized_keys 600.',
    ],
    commands: [
      "ssh student@web01 'COMMAND': run one command on the server.",
      "ssh web01 'cat ~/.ssh/authorized_keys': who may log in.",
    ],
    task: 'Set up key login and save a long listing of the server’s .ssh directory into ~/server-keys.txt.',
    hint: 'ssh-keygen; ssh-copy-id student@web01; ssh student@web01 "ls -l .ssh" > ~/server-keys.txt',
    check: (s) => /^-rw-------.*authorized_keys/m.test(text(s, '~/server-keys.txt')),
    quiz: {
      q: 'You find an unknown key in authorized_keys. What does it mean?',
      options: [
        'Whoever holds its private key can log in as that user',
        'The server was updated',
        'Nothing, unused keys are harmless',
      ],
      answer: 0,
      why: 'Preserve a copy as evidence, then remove it and check for other changes.',
    },
  },
  {
    id: 'p10-config',
    group,
    title: 'The client configuration file',
    text: [
      '~/.ssh/config gives a short name to a server and stores its settings. Host starts a block; the first value found for a setting is the one used.',
      'ssh refuses a config file that others can write to. ssh -G NAME shows what would be used without connecting.',
    ],
    commands: [
      'Host web, then indented HostName web01 and User student.',
      'ssh web: connect using the entry.',
      'ssh -G web: show the resulting settings.',
    ],
    task: 'Add a Host entry named web for student@web01, connect with ssh web and save the output into ~/alias.txt.',
    hint: "ssh-keygen; ssh-copy-id web01; printf 'Host web\\n  HostName web01\\n  User student\\n' > ~/.ssh/config; ssh web > ~/alias.txt",
    check: (s) =>
      /^\s*Host\s+web\s*$/m.test(text(s, '~/.ssh/config')) &&
      text(s, '~/alias.txt').includes('Connected to web01'),
    quiz: {
      q: 'Two Host blocks match and both set User. Which wins?',
      options: ['The last one', 'The first one', 'Neither, ssh stops'],
      answer: 1,
      why: 'So put specific hosts first and general defaults at the end.',
    },
  },
  {
    id: 'p10-tunnel',
    group,
    title: 'Tunnels and agent forwarding',
    text: [
      'ssh -L 8080:localhost:8000 host makes port 8080 here lead to port 8000 on the server side. It reaches services that listen only on the server’s loopback address, and encrypts the path.',
      'The same feature can bypass a firewall, so servers may set AllowTcpForwarding no. Agent forwarding (-A, ForwardAgent yes) lets root on the server use your key while you are connected: enable it only for hosts you trust, or use ProxyJump instead.',
    ],
    commands: [
      'ssh -f -N -L 8080:localhost:8000 web01: open a tunnel in the background.',
      'ss -tln: see the local port.',
      'killall ssh: close your tunnels.',
    ],
    task: 'web01 has an admin page on its own port 8000. Save it into ~/tunnel.txt through a tunnel, then close the tunnel.',
    hint: 'ssh-keygen; ssh-copy-id web01; ssh -f -N -L 8080:localhost:8000 web01; curl http://localhost:8080 > ~/tunnel.txt; killall ssh',
    check: (s) => text(s, '~/tunnel.txt').includes('admin console') && !tunnels(s).length,
    quiz: {
      q: 'What is the risk of forwarding your agent to a server you do not control?',
      options: [
        'Its administrator can use your keys while you are connected',
        'Your private key file is copied there permanently',
        'The connection stops being encrypted',
      ],
      answer: 0,
      why: 'The key stays with you, but requests to sign are passed back to your agent.',
    },
  },
];
