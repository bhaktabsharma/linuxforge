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
];
