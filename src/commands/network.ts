// Simulated networking. Nothing here touches a real network.
import { parseArgs } from '../core/args';
import { get, read, write } from '../core/filesystem';
import {
  DEFAULT_NET,
  ipv6Groups,
  isIpv4,
  isIpv4Network,
  isIpv6Network,
  keyfile,
  parseKeyfile,
  PROFILE,
} from '../core/netconf';
import { asRoot, isRoot } from '../core/permissions';
import { isServer, SERVER, serverView, tunnels } from '../core/remote';
import { warn } from '../core/report';
import type { Cmd, NetConf, State } from '../core/types';
import { activate, activeListeners } from './services';

const GW = '192.168.56.1';
const DNS = '192.168.56.2';
const zone = new Map([
  ['intranet.lab', '10.10.0.20'],
  ['example.com', '198.51.100.10'],
  ['web01.lab', SERVER.address],
]);
const zone6 = new Map([['web01.lab', 'fd00::20']]);
const PRACTICE_PAGE = '<html>forge practice page</html>\n';

/** nmcli property names, and what each accepts. */
const fields = new Map<string, keyof NetConf>([
  ['ipv4.addresses', 'addr'],
  ['ipv4.gateway', 'gw'],
  ['ipv4.dns', 'dns'],
  ['ipv6.addresses', 'addr6'],
  ['ipv6.gateway', 'gw6'],
]);
const accepts: Record<keyof NetConf, (value: string) => boolean> = {
  addr: isIpv4Network,
  gw: isIpv4,
  dns: isIpv4,
  addr6: isIpv6Network,
  gw6: (value) => ipv6Groups(value) !== null,
};

export type Socket = {
  proto: 'tcp' | 'udp';
  local: string;
  peer?: string;
  program: string;
  /** Set when one particular process holds the socket. */
  pid?: number;
};

const active = (s: State, service: string) => s.services?.[service]?.active === 'active';

/** Every open socket, listening or connected. ss and lsof both report from this list. */
export function sockets(s: State): Socket[] {
  const address = (s.net?.live.addr ?? DEFAULT_NET.addr).split('/')[0];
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
    ...tunnels(s).map((t) => ({
      proto: 'tcp' as const,
      local: `127.0.0.1:${t.port}`,
      program: 'ssh',
      pid: t.pid,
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

// ------------------------------------------------------------------ addresses and names

const net = (s: State) => (s.net ??= { conf: { ...DEFAULT_NET }, live: { ...DEFAULT_NET } });
const own = (s: State) => net(s).live.addr.split('/')[0];
const own6 = (s: State) => ipv6Groups(net(s).live.addr6.split('/')[0])!;
const prefix = (s: State) => own(s).replace(/\d+$/, '');

/** Whether an IPv6 address is in our own /64, reachable without a gateway. */
const sameLink = (s: State, ip: string) =>
  ipv6Groups(ip)!
    .slice(0, 4)
    .every((group, i) => group === own6(s)[i]);

function lookup(s: State, name: string, table = zone) {
  if (
    read(s, '/etc/resolv.conf').match(/^nameserver (\S+)/m)?.[1] !== DNS ||
    prefix(s) !== '192.168.56.'
  )
    throw ';; connection timed out; no servers could be reached';
  return table.get(name);
}

function resolve(s: State, host: string, family?: 4 | 6) {
  if (host === 'localhost') return family === 6 ? '::1' : '127.0.0.1';
  if (isIpv4(host)) {
    if (family === 6) throw `${host}: Address family for hostname not supported`;
    return host;
  }
  if (ipv6Groups(host)) return host;
  const six = family === 6;
  const hit = read(s, '/etc/hosts')
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .find((fields) => fields.slice(1).includes(host) && fields[0].includes(':') === six);
  if (hit) return hit[0];
  let ip;
  try {
    ip = lookup(s, host, six ? zone6 : zone);
  } catch {
    // An unreachable DNS server reads the same as an unknown name.
  }
  if (!ip) throw `${host}: Name or service not known`;
  return ip;
}

const isLocal = (s: State, ip: string) => ip.startsWith('127.') || ip === own(s) || ip === '::1';

function reach(s: State, ip: string) {
  if (isLocal(s, ip)) return true;
  if (ip.includes(':')) {
    const groups = ipv6Groups(ip)!;
    const neighbour = groups.slice(4, 7).every((g) => g === 0) && [1, 2, 0x20].includes(groups[7]);
    return sameLink(s, ip) && (neighbour || groups.every((g, i) => g === own6(s)[i]));
  }
  return ip.startsWith(prefix(s))
    ? ['1', '2', '20'].includes(ip.split('.')[3])
    : prefix(s) === '192.168.56.' && net(s).live.gw === GW;
}

// ------------------------------------------------------------------ fetching pages

/** A file from one of web01's sites, or undefined when there is none. */
function serverPage(s: State, path: string, site: 'html' | 'admin' = 'html') {
  if (path.split('/').includes('..')) return undefined;
  const server = serverView(s);
  try {
    return asRoot(server, () =>
      read(server, `/var/www/${site}${path === '/' ? '/index.html' : path}`)
    );
  } catch {
    return undefined;
  }
}

/** What curl and wget get back. A missing body means the server answered 404. */
function download(s: State, url: string) {
  const match = url.match(/^(?:http:\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/);
  if (!match) throw 'supported: http://HOST[:PORT]/PATH';
  const [, host, port = '80', path = '/'] = match;
  const ip = resolve(s, host);
  const answer = (body?: string) => ({ host, ip, port, path, body });
  const other = path === '/' ? PRACTICE_PAGE : undefined;
  const failed = `(7) Failed to connect to ${host} port ${port}`;

  if (isLocal(s, ip)) {
    const tunnel = tunnels(s).find((t) => t.port === Number(port));
    if (tunnel) {
      // The far end of the tunnel is looked up from the server, where port 8000
      // listens on the loopback address only.
      const loopback = ['localhost', '127.0.0.1'].includes(tunnel.host);
      if (loopback && tunnel.hostPort === 8000) return answer(serverPage(s, path, 'admin'));
      if (tunnel.hostPort === 80 && (loopback || isServer(tunnel.host)))
        return answer(serverPage(s, path));
      throw '(52) Empty reply from server';
    }
    if (port !== '80' || !active(s, 'httpd')) throw failed;
    return answer(other);
  }
  if (!reach(s, ip) || port !== '80') throw failed;
  return answer(ip === SERVER.address ? serverPage(s, path) : other);
}

const curl: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 's', 'o');
  if (files.length !== 1) throw 'usage: curl [-s] [-o FILE] URL';
  let page;
  try {
    page = download(s, files[0]);
  } catch (e) {
    s.exit = /^\((\d+)\)/.test(String(e)) ? Number(/\d+/.exec(String(e))![0]) : 6;
    throw e;
  }
  const body = page.body ?? '<html><h1>404 Not Found</h1></html>\n';
  if (o.o === undefined) return body;
  write(s, o.o, body);
  return '';
};

const wget: Cmd = (s, args) => {
  const { o, files } = parseArgs(args, 'q', 'O');
  if (files.length !== 1) throw 'usage: wget [-q] [-O FILE] URL';
  let page;
  try {
    page = download(s, files[0]);
  } catch (e) {
    s.exit = 4;
    throw e;
  }
  const { host, ip, port, path, body } = page;
  if (body === undefined) {
    s.exit = 8;
    throw 'ERROR 404: Not Found.';
  }
  let name = o.O;
  if (name === undefined) {
    const wanted = path.split('/').pop() || 'index.html';
    const taken = (file: string) => {
      try {
        get(s, file);
        return true;
      } catch {
        return false;
      }
    };
    // Like wget, never overwrite: add a number instead.
    name = wanted;
    for (let n = 1; taken(name); n++) name = `${wanted}.${n}`;
  }
  if (name !== '-') write(s, name, body);
  if (!('q' in o))
    s.stderr =
      (s.stderr ?? '') +
      `Connecting to ${host} (${ip}):${port}... connected.\nHTTP request sent, awaiting response... 200 OK\n` +
      `Saving to: '${name}'\n'${name}' saved [${new TextEncoder().encode(body).length}]\n`;
  return name === '-' ? body : '';
};

// ------------------------------------------------------------------ configuration

/** Re-read the profile file, as NetworkManager only does when told to. */
function reload(s: State) {
  const file = get(s, PROFILE);
  if (file.mode & 0o077 || file.owner !== 'root')
    return warn(s, `${PROFILE}: permissions are too open, so the file is ignored (chmod 600)`, 0);
  try {
    net(s).conf = parseKeyfile(file.data);
  } catch (e) {
    warn(s, `${PROFILE}: ${e}; the file is ignored`, 0);
  }
}

const nmcli: Cmd = (s, [object, verb, ...rest]) => {
  const n = net(s);
  if (object === 'device') return 'ens3  ethernet  connected  ens3\n';
  if (object !== 'con' && object !== 'connection')
    throw 'supported: nmcli device, nmcli con show|mod|up|reload';
  if (verb === 'show')
    return [...fields]
      .filter(([, field]) => n.conf[field] !== undefined)
      .map(([key, field]) => `${key}: ${n.conf[field]}\n`)
      .join('');
  if (!isRoot(s)) throw 'Error: Insufficient privileges.';
  if (verb === 'reload') {
    reload(s);
    return '';
  }
  const [name, ...pairs] = rest;
  if (name !== 'ens3') throw `unknown connection '${name ?? ''}'`;
  if (verb === 'up') {
    n.live = { ...n.conf };
    write(s, '/etc/resolv.conf', `nameserver ${n.conf.dns}\n`);
    return '';
  }
  if (verb !== 'mod') throw 'supported: show, mod, up, reload';
  if (!pairs.length || pairs.length % 2) throw 'usage: nmcli con mod ens3 PROPERTY VALUE...';
  const next = { ...n.conf };
  for (let i = 0; i < pairs.length; i += 2) {
    const field = fields.get(pairs[i]);
    let value = pairs[i + 1];
    // Without a prefix length nmcli takes the address as a single host.
    if (field === 'addr' && isIpv4(value)) value += '/32';
    if (field === 'addr6' && ipv6Groups(value)) value += '/128';
    if (!field || !accepts[field](value)) throw 'invalid property or value';
    next[field] = value;
  }
  n.conf = next;
  write(s, PROFILE, keyfile(next));
  return '';
};

// ------------------------------------------------------------------ inspecting

const ss: Cmd = (s, [flags = '']) => {
  const t = flags.includes('t');
  const u = flags.includes('u');
  const p = flags.includes('p') && isRoot(s);
  const listen = flags.includes('l');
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

const trace: Cmd = (s, [host]) => {
  if (!host) throw 'missing host';
  const ip = resolve(s, host);
  if (!reach(s, ip)) return '1  * * *\n';
  return ip.startsWith(prefix(s)) ? `1  ${ip}\n` : `1  ${GW}\n2  ${ip}\n`;
};

const ip: Cmd = (s, args) => {
  const family = args[0] === '-4' ? 4 : args[0] === '-6' ? 6 : undefined;
  const object = args[family ? 1 : 0] ?? '';
  const { live } = net(s);
  if (/^a(ddr)?$/.test(object)) {
    const lines = [
      '1: lo: <LOOPBACK,UP>',
      '    inet 127.0.0.1/8',
      '    inet6 ::1/128',
      '2: ens3: <BROADCAST,UP,LOWER_UP>',
      '    link/ether 52:54:00:12:34:56',
      `    inet ${live.addr}`,
      `    inet6 ${live.addr6}`,
    ];
    const wanted = family === 4 ? ' inet ' : ' inet6 ';
    return lines
      .filter((l) => !family || /^\d/.test(l) || l.includes(wanted))
      .map((l) => `${l}\n`)
      .join('');
  }
  if (/^r(oute)?$/.test(object)) {
    if (family === 6) {
      const network = own6(s).slice(0, 4);
      while (network.length > 1 && network.at(-1) === 0) network.pop();
      return (
        `${network.map((g) => g.toString(16)).join(':')}::/64 dev ens3 proto kernel\n` +
        (live.gw6 ? `default via ${live.gw6} dev ens3\n` : '')
      );
    }
    return `default via ${live.gw} dev ens3\n${prefix(s)}0/24 dev ens3 src ${own(s)}\n`;
  }
  if (object === 'link') return '1: lo: UP\n2: ens3: UP\n';
  if (object === 'neigh') return `${GW} dev ens3 lladdr 52:54:00:aa:bb:01 REACHABLE\n`;
  throw 'supported: ip [-4|-6] addr|route|link|neigh';
};

const ping: Cmd = (s, args) => {
  let count = 4;
  let family: 4 | 6 | undefined;
  const rest = [...args];
  while (rest[0]?.startsWith('-')) {
    const flag = rest.shift();
    if (flag === '-c') count = Math.min(Math.max(Number(rest.shift()) || 1, 1), 10);
    else if (flag === '-6') family = 6;
    else if (flag === '-4') family = 4;
    else throw 'usage: ping [-4|-6] [-c N] HOST';
  }
  const host = rest[0];
  if (!host) throw 'usage: ping [-4|-6] [-c N] HOST';
  const address = resolve(s, host, family);
  if (address.includes(':') && !isLocal(s, address) && !sameLink(s, address) && !net(s).live.gw6)
    throw 'connect: Network is unreachable';
  if (!reach(s, address)) throw 'Destination Host Unreachable';
  return (
    `PING ${host} (${address})\n` +
    `64 bytes from ${address}: time=0.6 ms\n`.repeat(count) +
    `${count} packets transmitted, ${count} received, 0% packet loss\n`
  );
};

export const netCommands: Record<string, Cmd> = {
  ss,
  netstat: ss,
  traceroute: trace,
  tracepath: trace,
  ip,
  nmcli,
  ping,
  curl,
  wget,
  dig: (s, args) => {
    const type = args.includes('AAAA') ? 'AAAA' : 'A';
    const name = args.find((a) => a !== 'A' && a !== 'AAAA');
    if (!name) throw 'usage: dig [A|AAAA] NAME';
    const found = lookup(s, name, type === 'A' ? zone : zone6);
    return found
      ? `;; status: NOERROR\n;; ANSWER SECTION:\n${name}. IN ${type} ${found}\n`
      : `;; status: ${zone.has(name) ? 'NOERROR' : 'NXDOMAIN'}\n`;
  },
  host: (s, [name = '']) => {
    const four = lookup(s, name);
    const six = lookup(s, name, zone6);
    if (!four) return `Host ${name} not found: 3(NXDOMAIN)\n`;
    return `${name} has address ${four}\n${six ? `${name} has IPv6 address ${six}\n` : ''}`;
  },
  nslookup: (s, [name = '']) => {
    const found = [lookup(s, name), lookup(s, name, zone6)].filter(Boolean);
    return (
      `Server: ${DNS}\n` +
      (found.length
        ? found.map((a) => `Name: ${name}\nAddress: ${a}\n`).join('')
        : `can't find ${name}: NXDOMAIN\n`)
    );
  },
  nc: (s, [flags, host, port]) => {
    if (!['-z', '-zv'].includes(flags) || !port) throw 'supported: nc -zv HOST PORT';
    const address = resolve(s, host);
    const open =
      reach(s, address) &&
      (isLocal(s, address)
        ? (port === '22' && active(s, 'sshd')) ||
          (port === '80' && active(s, 'httpd')) ||
          tunnels(s).some((t) => t.port === Number(port)) ||
          activate(s, port)
        : (address.endsWith('.20') && port === '22') ||
          (address === SERVER.address && port === '80'));
    if (!open) throw `connect to ${host} port ${port} failed`;
    return `Connection to ${host} ${port} succeeded!\n`;
  },
  hostnamectl: () => 'Static hostname: forge\nOperating System: LinuxForge Simulator\n',
  tcpdump: (s, [flag, file]) => {
    if (flag !== '-r' || !file) throw 'supported: tcpdump -r FILE (live capture is not simulated)';
    return read(s, file);
  },
};
