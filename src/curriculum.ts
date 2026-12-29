import { get, type State } from './engine';
export type Lesson = {
  id: string;
  group: string;
  title: string;
  text: string[];
  diagram?: string;
  commands?: string[];
  task: string;
  hint: string;
  solution?: string;
  calc?: boolean;
  check: (s: State) => boolean;
  quiz?: { q: string; options: string[]; answer: number; why: string };
};
const data = (s: State, p: string) => {
  try {
    return get(s, p).data;
  } catch {
    return '';
  }
};
const group = 'Phase 00: orientation';
export const lessons: Lesson[] = [
  {
    id: 'p00-linux',
    group,
    title: 'What Linux is',
    text: [
      'Linux is a kernel: the core program that manages the processor, memory, devices and files. Linus Torvalds announced it in 1991. A usable operating system adds tools around it, many from the GNU project that began in 1983.',
      'It is open source: its licence lets you use, study, change and share the code. The Unix tradition it follows favours small tools that each do one job and can be combined, with configuration kept in text files.',
    ],
    commands: [
      'whoami: prints your user name. Output here: student',
      'uname: prints the kernel name. Output: Linux. Commands are case-sensitive, so Uname fails.',
    ],
    task: 'Save your user name into ~/me.txt. The > sign sends output to a file and replaces its contents.',
    hint: 'whoami > ~/me.txt',
    check: (s) => data(s, '~/me.txt') === 'student\n',
    quiz: {
      q: 'Which part manages memory and hardware?',
      options: ['The shell', 'The kernel', 'The terminal window'],
      answer: 1,
      why: 'Programs ask the kernel for access to hardware.',
    },
  },
  {
    id: 'p00-distros',
    group,
    title: 'Distributions',
    text: [
      'A distribution packages the Linux kernel with tools, a package manager and default settings.',
      'Red Hat family: Fedora is where much new work appears first, CentOS Stream previews the next RHEL updates, and Red Hat Enterprise Linux (RHEL) is the supported enterprise product. Rocky Linux and AlmaLinux are community distributions built to be RHEL compatible. They use RPM packages and dnf.',
      'Debian family: Debian, Ubuntu and Kali use .deb packages and apt. Kali is designed for security testing, not as a general beginner desktop. Arch is a rolling release that uses pacman.',
    ],
    commands: ['cat /etc/os-release: shows which distribution you are on.'],
    task: 'Copy the distribution details into ~/distro.txt.',
    hint: 'cat /etc/os-release > ~/distro.txt',
    check: (s) => data(s, '~/distro.txt').includes('ID=forge'),
    quiz: {
      q: 'Which pair is built to be compatible with RHEL?',
      options: ['Rocky Linux and AlmaLinux', 'Ubuntu and Kali', 'Debian and Arch'],
      answer: 0,
      why: 'Both belong to the RHEL-compatible family.',
    },
  },
  {
    id: 'p00-shell',
    group,
    title: 'Architecture and the shell',
    text: [
      'The terminal is the window you type into. The shell, often Bash, reads your line and runs commands. Servers often have no graphical interface, so the command line is the usual way to manage them.',
      'Unlike Windows, Linux has one directory tree starting at /, separates names with /, and usually treats Notes and notes as different files.',
    ],
    diagram:
      'Applications and utilities\n        |\nShell and system libraries\n        |\nKernel\n        |\nHardware',
    commands: [
      'pwd: prints your current directory.',
      'cd PATH: moves to a directory. A wrong name gives "No such file or directory".',
    ],
    task: 'Move into the system log directory, /var/log.',
    hint: 'cd /var/log',
    check: (s) => s.cwd.join('/') === 'var/log',
    quiz: {
      q: 'What reads and interprets the line you type?',
      options: ['The disk', 'The bootloader', 'The shell'],
      answer: 2,
      why: 'The terminal displays it; the shell interprets it.',
    },
  },
  {
    id: 'p00-boot',
    group,
    title: 'Machines, disks and booting',
    text: [
      'A physical machine is real hardware. A virtual machine (VM) is a software-defined computer that runs on it; snapshots make VMs useful for practice.',
      'A partition is a section of a disk. A filesystem, such as XFS (the RHEL default) or ext4, organises files on it. Linux mounts filesystems into the single tree under /.',
    ],
    diagram:
      'Firmware (UEFI or BIOS)\n  > Bootloader (GRUB2)\n  > Kernel and initramfs\n  > systemd (process 1)\n  > Services and login',
    commands: ['ls PATH: lists a directory. ls / shows the top of the tree.'],
    task: 'Save a listing of / into ~/tree.txt.',
    hint: 'ls / > ~/tree.txt',
    check: (s) => ['etc', 'home', 'var'].every((x) => data(s, '~/tree.txt').includes(x)),
    quiz: {
      q: 'What does GRUB2 do?',
      options: ['Loads the kernel', 'Stores passwords', 'Lists files'],
      answer: 0,
      why: 'The bootloader loads the kernel and initramfs.',
    },
  },
  {
    id: 'p00-safety',
    group,
    title: 'Root, security work and lab safety',
    text: [
      'root is the administrator account (user ID 0) and can bypass ordinary permission checks. Work as a regular user and raise privileges only when needed, to limit the damage from mistakes.',
      'Security staff use Linux because it runs many servers, keeps readable logs and is easy to script. Test only systems you own or have written permission to test.',
      'This terminal is a simulation in your browser, not real Linux or RHEL, and supports only the commands shown by help.',
    ],
    commands: [
      'ls -l PATH: shows permissions and owners. cat /etc/shadow is denied here because you are not root.',
    ],
    task: 'Save a detailed listing of /etc into ~/etc-list.txt.',
    hint: 'ls -l /etc > ~/etc-list.txt',
    check: (s) => data(s, '~/etc-list.txt').includes('shadow'),
    quiz: {
      q: 'When should you use root?',
      options: ['For all daily work', 'Only when a task needs it', 'Never, on any system'],
      answer: 1,
      why: 'This is the principle of least privilege.',
    },
  },
];
