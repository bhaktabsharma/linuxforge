// Simulated networking. Nothing here touches a real network.
import { read, write } from '../core/filesystem';
import { isRoot } from '../core/permissions';
import type { Cmd, NetConf, State } from '../core/types';
import { activate, activeListeners } from './services';

const GW = '192.168.56.1',
  DNS = '192.168.56.2',
  zone = new Map([
    ['intranet.lab', '10.10.0.20'],
    ['example.com', '198.51.100.10'],
    ['web01.lab', '192.168.56.20'],
  ]);
const fields = new Map<string, keyof NetConf>([
  ['ipv4.addresses', 'addr'],
  ['ipv4.gateway', 'gw'],
  ['ipv4.dns', 'dns'],
  ['ipv6.addresses', 'addr6'],
]);
export type Socket = { proto: 'tcp' | 'udp'; local: string; peer?: string; program: string };

const active = (s: State, service: string) => s.services?.[service]?.active === 'active';

/** Every open socket, listening or connected. ss and lsof both report from this list. */
export function sockets(s: State): Socket[] {
  const address = (s.net?.live.addr ?? '192.168.56.10/24').split('/')[0];
  // The planted program only has sockets while it is actually running.
  const beacon =
    active(s, 'updater') && (s.procs?.some((p) => p.cmd.endsWith('/kworkerd')) ?? true);
  const all: (Socket & { open: boolean })[] = [
    { proto: 'tcp', local: '0.0.0.0:22', program: 'sshd', open: active(s, 'sshd') },
    { proto: 'tcp', local: '*:80', program: 'httpd', open: active(s, 'httpd') },
    { proto: 'udp', local: '127.0.0.1:323', program: 'chronyd', open: true },
    ...activeListeners(s).map((l) => ({
      proto: 'tcp' as const,
      local: `*:${l.port}`,
      program: 'systemd',
      open: true,
    })),
    { proto: 'tcp', local: '0.0.0.0:4444', program: 'kworkerd', open: beacon },
    { proto: 'tcp', local: `${address}:22`, peer: '10.0.0.5:40210', program: 'sshd', open: true },
    {
      proto: 'tcp',
      local: `${address}:50111`,
      peer: '203.0.113.9:4444',
      program: 'kworkerd',
      open: beacon,
    },
  ];
  return all.filter((socket) => socket.open);
}

function build(): Record<string, Cmd> {
  const net = (s: State) => {
    const c = {
      addr: '192.168.56.10/24',
      addr6: 'fd00::10/64',
      gw: '192.168.56.254',
      dns: '192.168.56.53',
    };
    return (s.net ??= { conf: { ...c }, live: { ...c } });
  };
  const own = (s: State) => net(s).live.addr.split('/')[0],
    prefix = (s: State) => own(s).replace(/\d+$/, '');
  const lookup = (s: State, n: string) => {
    if (
      read(s, '/etc/resolv.conf').match(/^nameserver (\S+)/m)?.[1] !== DNS ||
      prefix(s) !== '192.168.56.'
    )
      throw ';; connection timed out; no servers could be reached';
    return zone.get(n);
  };
  const resolve = (s: State, h: string) => {
    if (h === 'localhost') return '127.0.0.1';
    if (/^\d+(\.\d+){3}$/.test(h)) return h;
    const hit = read(s, '/etc/hosts')
      .split('\n')
      .map((l) => l.trim().split(/\s+/))
      .find((p) => p.slice(1).includes(h));
    if (hit) return hit[0];
    let ip;
    try {
      ip = lookup(s, h);
    } catch {
      // An unreachable DNS server reads the same as an unknown name.
    }
    if (!ip) throw `${h}: Name or service not known`;
    return ip;
  };
  const reach = (s: State, ip: string) =>
    ip.startsWith('127.') ||
    ip === own(s) ||
    (ip.startsWith(prefix(s))
      ? ['1', '2', '20'].includes(ip.split('.')[3])
      : prefix(s) === '192.168.56.' && net(s).live.gw === GW);
  const on = active;
  const ss: Cmd = (s, [fl = '']) => {
    const t = fl.includes('t'),
      u = fl.includes('u'),
      p = fl.includes('p') && isRoot(s),
      listen = fl.includes('l');
    return sockets(s)
      .filter((k) => !k.peer === listen)
      .filter((k) => !(t || u) || (t && k.proto === 'tcp') || (u && k.proto === 'udp'))
      .map((k) => {
        const state = !listen ? 'ESTAB' : k.proto === 'udp' ? 'UNCONN' : 'LISTEN';
        const where = k.peer ? `${k.local} ${k.peer}` : k.local;
        return `${k.proto} ${state} ${where}${p ? ` users:(("${k.program}"))` : ''}\n`;
      })
      .join('');
  };
  const trace: Cmd = (s, [h]) => {
    if (!h) throw 'missing host';
    const ip = resolve(s, h);
    if (!reach(s, ip)) return '1  * * *\n';
    return ip.startsWith(prefix(s)) ? `1  ${ip}\n` : `1  ${GW}\n2  ${ip}\n`;
  };
  return {
    ss,
    netstat: ss,
    traceroute: trace,
    tracepath: trace,
    ip: (s, [o = '']) => {
      const { live } = net(s);
      if (/^a(ddr)?$/.test(o))
        return `1: lo: <LOOPBACK,UP>\n    inet 127.0.0.1/8\n    inet6 ::1/128\n2: ens3: <BROADCAST,UP,LOWER_UP>\n    link/ether 52:54:00:12:34:56\n    inet ${live.addr}\n    inet6 ${live.addr6}\n`;
      if (/^r(oute)?$/.test(o))
        return `default via ${live.gw} dev ens3\n${prefix(s)}0/24 dev ens3 src ${own(s)}\n`;
      if (o === 'link') return '1: lo: UP\n2: ens3: UP\n';
      if (o === 'neigh') return `${GW} dev ens3 lladdr 52:54:00:aa:bb:01 REACHABLE\n`;
      throw 'supported: ip addr|route|link|neigh';
    },
    nmcli: (s, [obj, verb, name, key, value]) => {
      const n = net(s);
      if (obj === 'device') return 'ens3  ethernet  connected  ens3\n';
      if (obj !== 'con' && obj !== 'connection')
        throw 'supported: nmcli device, nmcli con show|mod|up';
      if (verb === 'show') return [...fields].map(([k, f]) => `${k}: ${n.conf[f]}\n`).join('');
      if (!isRoot(s)) throw 'Error: Insufficient privileges.';
      if (name !== 'ens3') throw `unknown connection '${name}'`;
      if (verb === 'mod') {
        const f = fields.get(key);
        if (
          !f ||
          !(f === 'addr6' ? /^[0-9a-f:]+\/\d+$/i : /^\d+(\.\d+){3}(\/\d+)?$/).test(value ?? '')
        )
          throw 'invalid property or value';
        n.conf[f] = value;
      } else if (verb === 'up') {
        n.live = { ...n.conf };
        write(s, '/etc/resolv.conf', `nameserver ${n.conf.dns}\n`);
      } else throw 'supported: show, mod, up';
      return '';
    },
    ping: (s, a) => {
      let c = 4;
      if (a[0] === '-c') {
        c = Math.min(Math.max(Number(a[1]) || 1, 1), 10);
        a = a.slice(2);
      }
      const h = a[0];
      if (!h) throw 'usage: ping [-c N] HOST';
      const ip = resolve(s, h);
      if (!reach(s, ip)) throw 'Destination Host Unreachable';
      return (
        `PING ${h} (${ip})\n` +
        `64 bytes from ${ip}: time=0.6 ms\n`.repeat(c) +
        `${c} packets transmitted, ${c} received, 0% packet loss\n`
      );
    },
    dig: (s, [n]) => {
      if (!n) throw 'usage: dig NAME';
      const ip = lookup(s, n);
      return ip
        ? `;; status: NOERROR\n;; ANSWER SECTION:\n${n}. IN A ${ip}\n`
        : ';; status: NXDOMAIN\n';
    },
    host: (s, [n = '']) => {
      const ip = lookup(s, n);
      return ip ? `${n} has address ${ip}\n` : `Host ${n} not found: 3(NXDOMAIN)\n`;
    },
    nslookup: (s, [n = '']) => {
      const ip = lookup(s, n);
      return (
        `Server: ${DNS}\n` + (ip ? `Name: ${n}\nAddress: ${ip}\n` : `can't find ${n}: NXDOMAIN\n`)
      );
    },
    curl: (s, [url = '']) => {
      const m = url.match(/^(?:http:\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/);
      if (!m) throw 'supported: curl http://HOST';
      const ip = resolve(s, m[1]),
        local = ip.startsWith('127.') || ip === own(s);
      if (!reach(s, ip) || (m[2] ?? '80') !== '80' || (local && !on(s, 'httpd')))
        throw `(7) Failed to connect to ${m[1]}`;
      return '<html>forge practice page</html>\n';
    },
    nc: (s, [fl, h, port]) => {
      if (!['-z', '-zv'].includes(fl) || !port) throw 'supported: nc -zv HOST PORT';
      const ip = resolve(s, h),
        local = ip.startsWith('127.') || ip === own(s);
      const open =
        reach(s, ip) &&
        (local
          ? (port === '22' && on(s, 'sshd')) ||
            (port === '80' && on(s, 'httpd')) ||
            activate(s, port)
          : ip.endsWith('.20') && port === '22');
      if (!open) throw `connect to ${h} port ${port} failed`;
      return `Connection to ${h} ${port} succeeded!\n`;
    },
    hostnamectl: () => 'Static hostname: forge\nOperating System: LinuxForge Simulator\n',
    tcpdump: (s, [fl, file]) => {
      if (fl !== '-r' || !file) throw 'supported: tcpdump -r FILE (live capture is not simulated)';
      return read(s, file);
    },
  };
}

export const netCommands = build();
