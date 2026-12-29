import type { Cmd } from './engine';
const raw: Record<string, string> = {
  nano: 'nano FILE#edit a text file',
  tee: 'tee [-a] FILE...#write input to files and the screen',
  tr: 'tr SET1 SET2#translate or delete characters',
  sed: 'sed [-in] SCRIPT [FILE]#edit a stream of text',
  useradd: 'useradd [-G GROUPS] [-s SHELL] NAME#create a user',
  usermod: 'usermod [-aLU] [-G GROUPS] [-s SHELL] NAME#change a user',
  userdel: 'userdel [-r] NAME#delete a user',
  groupadd: 'groupadd NAME#create a group',
  groupmod: 'groupmod -n NEW OLD#rename a group',
  groupdel: 'groupdel NAME#delete a group',
  passwd: 'passwd [-lu] NAME#set, lock or unlock a password',
  chage: 'chage [-l] [-M DAYS] NAME#password aging',
  groups: 'groups [NAME]#list groups',
  getent: 'getent DATABASE [NAME]#look up accounts',
  chown: 'chown USER[:GROUP] FILE...#change owner',
  chgrp: 'chgrp GROUP FILE...#change group',
  umask: 'umask [MASK]#default permission mask',
  ps: 'ps [aux|-ef]#list processes',
  top: 'top#busiest processes',
  pstree: 'pstree#process tree',
  pgrep: 'pgrep [-l] NAME#find process IDs',
  kill: 'kill [-SIGNAL] PID#signal a process',
  pkill: 'pkill [-SIGNAL] NAME#signal by name',
  renice: 'renice N PID#change priority',
  free: 'free#memory use',
  uptime: 'uptime#running time and load',
  systemctl: 'systemctl ACTION [UNIT]#manage services',
  journalctl: 'journalctl [-u UNIT] [-n N]#read the journal',
  crontab: 'crontab -l | -e | FILE#schedule jobs',
  ssh: 'ssh [-i KEY] USER@HOST#remote login',
  'ssh-keygen': 'ssh-keygen [-t TYPE] [-f FILE]#create a key pair',
  'ssh-copy-id': 'ssh-copy-id [-i PUB] USER@HOST#install a public key',
  sshd: 'sshd -t#check server configuration',
  awk: 'awk [-F SEP] PROGRAM [FILE]#select and print fields',
  logger: 'logger [-t TAG] MESSAGE#write to the system log',
  dmesg: 'dmesg#kernel messages',
  ausearch: 'ausearch -k KEY | -m TYPE#search audit records',
  aureport: 'aureport#summarise audit records',
  logrotate: 'logrotate -f CONFIG#rotate logs',
  ip: 'ip addr|route|link|neigh#network information',
  nmcli: 'nmcli con show|mod|up#configure networking',
  ping: 'ping [-c N] HOST#test reachability',
  traceroute: 'traceroute HOST#show the path',
  tracepath: 'tracepath HOST#show the path',
  ss: 'ss [-tulnp]#list sockets',
  netstat: 'netstat [-tulnp]#list sockets',
  dig: 'dig NAME#query DNS',
  host: 'host NAME#query DNS',
  nslookup: 'nslookup NAME#query DNS',
  curl: 'curl URL#fetch a web page',
  nc: 'nc -zv HOST PORT#test a port',
  hostnamectl: 'hostnamectl#show the hostname',
  tcpdump: 'tcpdump -r FILE#read a capture',
  tar: 'tar -c|-x|-t[z]f FILE [PATH...]#create or extract archives',
  zip: 'zip [-r] ARCHIVE PATH...#create a zip archive',
  unzip: 'unzip ARCHIVE [-d DIR]#extract a zip archive',
  gzip: 'gzip FILE#compress',
  gunzip: 'gunzip FILE.gz#decompress',
  bzip2: 'bzip2 FILE#compress',
  bunzip2: 'bunzip2 FILE.bz2#decompress',
  xz: 'xz FILE#compress',
  unxz: 'unxz FILE.xz#decompress',
  sha256sum: 'sha256sum [-c] FILE...#compute or check hashes',
  scp: 'scp SOURCE DEST#copy over SSH',
  dnf: 'dnf ACTION [NAME]#manage packages',
  yum: 'yum ACTION [NAME]#alias of dnf',
  rpm: 'rpm -q|-V [NAME]#query and verify packages',
  help: 'help [BUILTIN]#show help for shell built-ins',
  man: 'man NAME#show a manual page',
  info: 'info NAME#read documentation',
  whatis: 'whatis NAME#one-line description',
  apropos: 'apropos WORD#search descriptions',
  whereis: 'whereis NAME#locate a program and its manual',
  command: 'command -v NAME#show how a name resolves',
  pwd: 'pwd#print the current directory',
  cd: 'cd [DIR]#change directory',
  ls: 'ls [-ali] [PATH...]#list directory contents',
  tree: 'tree [DIR]#draw a directory tree',
  mkdir: 'mkdir [-p] DIR...#create directories',
  rmdir: 'rmdir DIR...#remove empty directories',
  touch: 'touch FILE...#create a file or update its time',
  cat: 'cat [FILE...]#print files',
  cp: 'cp [-r] SOURCE DEST#copy files',
  mv: 'mv SOURCE DEST#move or rename',
  rm: 'rm [-r] PATH...#delete files',
  ln: 'ln [-s] TARGET NAME#make a hard or symbolic link',
  readlink: 'readlink [-f] PATH#show a link target',
  stat: 'stat PATH...#show file metadata',
  file: 'file PATH...#identify file type',
  find: 'find [PATH] [TESTS]#search a directory tree',
  locate: 'locate TEXT#find paths by name',
  basename: 'basename PATH [SUFFIX]#last part of a path',
  dirname: 'dirname PATH#directory part of a path',
  grep: 'grep TEXT [FILE...]#print matching lines',
  head: 'head [-n N] [FILE]#first lines',
  tail: 'tail [-n N] [FILE]#last lines',
  wc: 'wc [-lwc] [FILE]#count lines, words and characters',
  sort: 'sort [-rnu] [FILE]#sort lines',
  uniq: 'uniq [-c] [FILE]#merge repeated adjacent lines',
  cut: 'cut -d CHAR -f LIST [FILE]#select fields',
  chmod: 'chmod MODE FILE...#change permissions',
  sudo: 'sudo COMMAND#run a command as root',
  whoami: 'whoami#print user name',
  id: 'id#print user and group IDs',
  hostname: 'hostname#print machine name',
  uname: 'uname [-r]#print kernel information',
  date: 'date#print date and time',
  which: 'which NAME#path of a program',
  type: 'type NAME#say what a name is',
  echo: 'echo [TEXT...]#print arguments',
  env: 'env#list environment variables',
  printenv: 'printenv [NAME]#print variables',
  export: 'export NAME[=VALUE]#export a variable',
  history: 'history#list earlier commands',
  clear: 'clear#clear the screen',
  true: 'true#succeed',
  false: 'false#fail',
};
export const docs = new Map(Object.entries(raw).map(([k, v]) => [k, v.split('#')]));
const builtins = [
    'cd',
    'echo',
    'export',
    'history',
    'pwd',
    'type',
    'help',
    'command',
    'true',
    'false',
    'umask',
  ],
  shellOnly = ['umask', 'cd', 'export', 'history', 'type', 'help', 'command'];
const entry = (n = '') => {
  const d = docs.get(n);
  if (!d) throw `No manual entry for ${n}`;
  return d;
};
const sec = (n: string) => (/^(sudo|(user|group)(add|mod|del))$/.test(n) ? 8 : 1);
const what = (n: string) => `${n} (${sec(n)}) - ${entry(n)[1]}\n`;
const man: Cmd = (_, [n]) => {
  const [use, text] = entry(n);
  return `NAME\n    ${n} - ${text}\nSYNOPSIS\n    ${use}\nNOTE\n    Simulator page: only the options shown are supported.\n`;
};
export const docCommands: Record<string, Cmd> = {
  man,
  info: man,
  help: (_, [n]) => {
    if (!n) return [...docs.keys()].sort().join('  ') + '\nAlso: |  >  >>  2>  <  ;  &&  ||\n';
    if (!builtins.includes(n)) throw `no help topics match ${n}; try man ${n}`;
    return `${entry(n)[0]}: ${entry(n)[1]}\n`;
  },
  whatis: (_, a) => a.map(what).join(''),
  apropos: (_, [w]) => {
    if (!w) throw 'usage: apropos WORD';
    const hit = [...docs].filter(([k, v]) =>
      (k + ' ' + v[1]).toLowerCase().includes(w.toLowerCase())
    );
    if (!hit.length) throw `${w}: nothing appropriate`;
    return hit.map(([k]) => what(k)).join('');
  },
  whereis: (_, a) =>
    a
      .map((n) =>
        !docs.has(n) || shellOnly.includes(n)
          ? `${n}:\n`
          : `${n}: /usr/bin/${n} /usr/share/man/man${sec(n)}/${n}.${sec(n)}.gz\n`
      )
      .join(''),
  command: (_, [flag, n]) => {
    if (flag !== '-v' || !n) throw 'supported: command -v NAME';
    if (!docs.has(n)) throw '';
    return (builtins.includes(n) ? n : '/usr/bin/' + n) + '\n';
  },
};
