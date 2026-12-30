import type { State } from './core/types';
import { nodeAt } from './check';
import type { Lesson } from './curriculum';
const at = (s: State, path: string, follow = true) => nodeAt(s, `~/${path}`, follow);
const group = 'Phase 03: managing files';
export const phase03: Lesson[] = [
  {
    id: 'p03-dirs',
    group,
    title: 'Directories and paths',
    text: [
      'Directories form a tree. Plan the structure before you fill it, and check where you are with pwd before changing anything.',
    ],
    commands: [
      'mkdir -p a/b: creates missing parents too.',
      'rmdir NAME: removes a directory only if it is empty.',
      'tree PATH: draws the structure.',
    ],
    task: 'Create docs and logs directories inside ~/project.',
    hint: 'mkdir -p ~/project/docs ~/project/logs',
    check: (s) => at(s, 'project/docs')?.dir === true && at(s, 'project/logs')?.dir === true,
    quiz: {
      q: 'What can rmdir remove?',
      options: ['Any file', 'A full directory tree', 'Only an empty directory'],
      answer: 2,
      why: 'This protects you from deleting contents by accident.',
    },
  },
  {
    id: 'p03-copy',
    group,
    title: 'Copying, moving and deleting',
    text: [
      'cp duplicates, mv moves or renames, and rm deletes. The command line has no recycle bin, so list the target before removing it.',
      'A name starting with a dot is hidden. Extensions are only naming conventions.',
    ],
    commands: [
      'cp SOURCE DEST; add -r for a directory.',
      'mv OLD NEW: moves or renames.',
      'rm FILE; rm -r DIRECTORY removes everything inside.',
    ],
    task: 'Put the word draft in ~/notes.txt, copy it to ~/notes.bak, then rename the original to ~/final.txt.',
    hint: 'echo draft > ~/notes.txt; cp ~/notes.txt ~/notes.bak; mv ~/notes.txt ~/final.txt',
    check: (s) =>
      at(s, 'final.txt')?.data === 'draft\n' &&
      at(s, 'notes.bak')?.data === 'draft\n' &&
      !at(s, 'notes.txt'),
    quiz: {
      q: 'What makes a file hidden?',
      options: ['A name starting with a dot', 'A .hide extension', 'Mode 000'],
      answer: 0,
      why: 'ls -a shows hidden names.',
    },
  },
  {
    id: 'p03-meta',
    group,
    title: 'File types and metadata',
    text: [
      'Besides content, a file has a type, size, owner, permissions, timestamps and an inode number. Investigators record these before touching evidence.',
    ],
    commands: [
      'stat FILE: shows metadata.',
      'file FILE: identifies the type from content, not the name.',
      'basename PATH and dirname PATH: split a path.',
    ],
    task: 'Save the metadata of /etc/hosts into ~/meta.txt.',
    hint: 'stat /etc/hosts > ~/meta.txt',
    check: (s) => !!at(s, 'meta.txt')?.data.includes('Inode'),
    quiz: {
      q: 'How does file identify a type?',
      options: ['By the extension', 'By the content', 'By the owner'],
      answer: 1,
      why: 'A renamed file keeps the same content.',
    },
  },
  {
    id: 'p03-links',
    group,
    title: 'Hard links, symbolic links and inodes',
    text: [
      'A hard link is another name for the same inode, so the data stays until the last name is removed. A symbolic link stores a path and breaks if that path disappears.',
    ],
    commands: [
      'ln TARGET NAME: hard link.',
      'ln -s TARGET NAME: symbolic link.',
      'ls -li: shows inode numbers. readlink NAME: shows where a symbolic link points.',
    ],
    task: 'Create ~/original, then a hard link ~/hard and a symbolic link ~/soft to it.',
    hint: 'echo data > ~/original; ln ~/original ~/hard; ln -s ~/original ~/soft',
    check: (s) => {
      const o = at(s, 'original');
      return !!o && at(s, 'hard', false) === o && at(s, 'soft', false)?.link !== undefined;
    },
    quiz: {
      q: 'You delete the original. Which link still reads the data?',
      options: ['The symbolic link', 'Neither', 'The hard link'],
      answer: 2,
      why: 'The inode still has a name.',
    },
  },
  {
    id: 'p03-find',
    group,
    title: 'Searching for files',
    text: [
      'find walks the directory tree and tests each entry. locate is faster on real systems because it reads a database, which may be out of date. Here locate searches live.',
    ],
    commands: [
      'find PATH -name "*.log": by name.',
      'find PATH -type f -size +100c: files over 100 bytes.',
      'find PATH -mmin -10: changed in the last 10 minutes.',
      'find PATH -name "*.log" 2>/dev/null: hides the Permission denied messages for directories you may not read.',
    ],
    task: 'Find the .log files under /var and save the result into ~/found.txt.',
    hint: 'find /var -name "*.log" > ~/found.txt',
    check: (s) => !!at(s, 'found.txt')?.data.includes('/var/log/auth.log'),
    quiz: {
      q: 'Why quote "*.log" in find?',
      options: [
        'To search faster',
        'So the shell does not expand it first',
        'To include hidden directories',
      ],
      answer: 1,
      why: 'find needs the pattern itself.',
    },
  },
];
