// web01, the practice server. It has its own filesystem tree in `s.remote`,
// reached only through ssh, scp, sftp, rsync, wget and tunnels.
import { dirNode, fileNode, HOME } from './filesystem';
import type { Node, State } from './types';

export const SERVER = { name: 'web01', address: '192.168.56.20', user: 'student' };
const NAMES = [SERVER.name, `${SERVER.name}.lab`, SERVER.address];
export const isServer = (host: string) => NAMES.includes(host);

/** What may be run on the server. Everything here works on its files alone. */
export const SERVER_COMMANDS = [
  ...['cat', 'chmod', 'cp', 'cut', 'echo', 'false', 'find', 'grep', 'head', 'hostname', 'id'],
  ...['ls', 'mkdir', 'mv', 'printf', 'pwd', 'rm', 'rmdir', 'sha256sum', 'sha512sum', 'sort'],
  ...['stat', 'tail', 'tee', 'touch', 'tr', 'true', 'uniq', 'wc', 'whoami', 'cd'],
];

export const serverFiles = (): Node =>
  dirNode('root', 0o755, {
    etc: dirNode('root', 0o755, {
      passwd: fileNode(
        'root:x:0:0:root:/root:/bin/bash\nstudent:x:1000:1000:Student:/home/student:/bin/bash\n',
        'root'
      ),
      group: fileNode('root:x:0:\nstudent:x:1000:\n', 'root'),
      hostname: fileNode('web01\n', 'root'),
    }),
    home: dirNode('root', 0o755, { student: dirNode('student', 0o700) }),
    tmp: dirNode('root', 0o1777),
    var: dirNode('root', 0o755, {
      www: dirNode('root', 0o755, {
        html: dirNode('root', 0o755, {
          'index.html': fileNode('<html>web01 status page</html>\n', 'root'),
        }),
        // Served on 127.0.0.1:8000 only, so it is reached through a tunnel.
        admin: dirNode('root', 0o755, {
          'index.html': fileNode('<html>web01 admin console (loopback only)</html>\n', 'root'),
        }),
      }),
    }),
  });

/** The server seen as a lab of its own, sharing the tree held in the local state. */
export function serverView(s: State): State {
  const vars = {
    HOME: '/home/student',
    USER: SERVER.user,
    SHELL: '/bin/bash',
    PATH: '/usr/local/bin:/usr/bin',
    PWD: '/home/student',
  };
  return {
    root: (s.remote ??= serverFiles()),
    cwd: [...HOME],
    history: [],
    status: 0,
    v: s.v,
    hostname: SERVER.name,
    vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, { v, x: true }])),
    cred: { user: SERVER.user, groups: [SERVER.user] },
  };
}

export type Tunnel = { pid: number; port: number; host: string; hostPort: number };

/** Port forwards that are open, read from the ssh processes holding them. */
export const tunnels = (s: State): Tunnel[] =>
  (s.procs ?? []).flatMap((p) => {
    const match = /^ssh .*-L (\d+):([\w.-]+):(\d+) /.exec(p.cmd);
    if (!match || p.stat === 'T') return [];
    return [{ pid: p.pid, port: Number(match[1]), host: match[2], hostPort: Number(match[3]) }];
  });
