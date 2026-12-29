import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const text = (s: State, p: string) => {
  try {
    return get(s, p).data;
  } catch {
    return '';
  }
};
const group = 'Phase 14: software packages';
export const phase14: Lesson[] = [
  {
    id: 'p14-query',
    group,
    title: 'Querying packages with rpm',
    text: [
      'An RPM package holds files plus details such as version and dependencies. rpm can tell you which package owns a file.',
    ],
    commands: [
      'rpm -qa: all installed.',
      'rpm -qi NAME and -ql NAME: details and files.',
      'rpm -qf FILE: the owner of a file.',
    ],
    task: 'Save the name of the package that owns /usr/bin/ls into ~/owner.txt.',
    hint: 'rpm -qf /usr/bin/ls > ~/owner.txt',
    check: (s) => text(s, '~/owner.txt').includes('coreutils'),
    quiz: {
      q: 'What is an RPM?',
      options: ['A package format', 'A service', 'A filesystem'],
      answer: 0,
      why: 'RHEL-family systems use it.',
    },
  },
  {
    id: 'p14-install',
    group,
    title: 'Installing with dnf',
    text: [
      'dnf downloads from repositories and resolves dependencies; rpm alone does not. yum is a compatible name for dnf. Installed practice packages do not add new terminal commands.',
    ],
    commands: [
      'dnf search WORD and dnf info NAME',
      'sudo dnf install NAME: add -y here to confirm.',
      'sudo dnf remove NAME: check the list of packages it will remove.',
    ],
    task: 'Install nginx with its dependency.',
    hint: 'sudo dnf install -y nginx',
    check: (s) => !!s.pkgs?.nginx && !!s.pkgs['nginx-core'],
    quiz: {
      q: 'What does dnf add over rpm?',
      options: [
        'It cannot remove packages',
        'It resolves dependencies from repositories',
        'It never needs root',
      ],
      answer: 1,
      why: 'It fetches what a package needs.',
    },
  },
  {
    id: 'p14-repo',
    group,
    title: 'Repositories and signatures',
    text: [
      'Repository files live in /etc/yum.repos.d/. gpgcheck=1 rejects packages without a trusted signature. Keep it on, and add only repositories you trust. Signatures are not simulated.',
    ],
    commands: ['dnf repolist: enabled repositories.'],
    task: 'htop is in the disabled forge-extras repository. Enable it and install htop.',
    hint: 'sudo sed -i s/enabled=0/enabled=1/ /etc/yum.repos.d/forge-extras.repo; sudo dnf install -y htop',
    check: (s) => !!s.pkgs?.htop,
    quiz: {
      q: 'Which setting enforces signature checks?',
      options: ['gpgcheck=0', 'enabled=0', 'gpgcheck=1'],
      answer: 2,
      why: 'Unsigned packages are refused.',
    },
  },
  {
    id: 'p14-security',
    group,
    title: 'Security updates',
    text: [
      'Check what is outdated, test updates, then apply them. A running service may need a restart to load an updated program or library.',
    ],
    commands: [
      'dnf check-update: exit status 100 means updates exist.',
      'dnf updateinfo: security advisories.',
      'sudo dnf update --security',
    ],
    task: 'Apply the security updates.',
    hint: 'sudo dnf update -y --security',
    check: (s) => s.pkgs?.httpd === '2.4.62' && s.pkgs['openssl-libs'] === '3.2.2',
    quiz: {
      q: 'After a library update, what may running services need?',
      options: ['A restart', 'Nothing, ever', 'Deletion'],
      answer: 0,
      why: 'They can keep the old library in memory.',
    },
  },
  {
    id: 'p14-verify',
    group,
    title: 'Verifying installed files',
    text: [
      'rpm -V compares files with the package record. A changed system program is serious. A changed config file (marked c) is often intentional.',
      'In a real compromise, preserve evidence and consider rebuilding: rpm itself could be tampered with.',
    ],
    commands: ['rpm -V NAME: no output means no difference.', 'sudo dnf reinstall NAME'],
    task: 'Save the verification of coreutils into ~/verify-pkg.txt, then reinstall it.',
    hint: 'rpm -V coreutils > ~/verify-pkg.txt; sudo dnf reinstall -y coreutils',
    check: (s) =>
      text(s, '~/verify-pkg.txt').includes('/usr/bin/ls') &&
      text(s, '/usr/bin/ls') === 'ELF coreutils ls\n',
    quiz: {
      q: 'rpm -V reports a changed /usr/bin/ls. What does that mean?',
      options: ['Normal after every boot', 'It needs investigation', 'The disk is full'],
      answer: 1,
      why: 'System programs should match their package.',
    },
  },
];
