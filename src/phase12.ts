import { get, type State } from './engine';
import type { Lesson } from './curriculum';
const text = (s: State, p: string) => {
  try {
    return get(s, p).data;
  } catch {
    return '';
  }
};
const group = 'Phase 12: networking';
export const phase12: Lesson[] = [
  {
    id: 'p12-inspect',
    group,
    title: 'Addresses and routes',
    text: [
      'An interface has a MAC address and IP addresses. /24 means the first 24 bits name the network. Traffic for other networks goes to the default gateway.',
      'IPv6 addresses are 128 bits; fd00:: addresses are private.',
    ],
    commands: [
      'ip addr: addresses.',
      'ip route: routing table.',
      'ip neigh: nearby hardware addresses.',
    ],
    task: 'Save the addresses and routes into ~/ip.txt.',
    hint: 'ip addr > ~/ip.txt; ip route >> ~/ip.txt',
    check: (s) => {
      const t = text(s, '~/ip.txt');
      return t.includes('inet ') && t.includes('default via');
    },
    quiz: {
      q: 'How many usable hosts does an IPv4 /24 have?',
      options: ['254', '256', '24'],
      answer: 0,
      why: 'The network and broadcast addresses are reserved.',
    },
  },
  {
    id: 'p12-broken',
    group,
    title: 'Lab: broken connectivity',
    text: [
      'ping example.com fails. The network team says the gateway is 192.168.56.1 and the DNS server is 192.168.56.2. Check each layer: address, route, then names.',
      'nmcli con mod changes the saved profile; nmcli con up applies it.',
    ],
    commands: [
      'nmcli con show',
      'sudo nmcli con mod ens3 ipv4.gateway ADDRESS',
      'sudo nmcli con mod ens3 ipv4.dns ADDRESS',
      'sudo nmcli con up ens3',
    ],
    task: 'Repair the gateway and DNS server.',
    hint: 'sudo nmcli con mod ens3 ipv4.gateway 192.168.56.1; sudo nmcli con mod ens3 ipv4.dns 192.168.56.2; sudo nmcli con up ens3',
    check: (s) => s.net?.live.gw === '192.168.56.1' && s.net.live.dns === '192.168.56.2',
    quiz: {
      q: 'Pinging an IP works but names fail. What do you check?',
      options: ['The cable', 'DNS resolution', 'The disk'],
      answer: 1,
      why: 'The network path already works.',
    },
  },
  {
    id: 'p12-dns',
    group,
    title: 'Names, /etc/hosts and DNS',
    text: [
      'Programs such as ping normally check /etc/hosts before DNS. dig, host and nslookup ask the DNS server directly.',
    ],
    commands: ['dig NAME', 'ping -c 1 NAME'],
    task: 'Name 192.168.56.20 db01 in /etc/hosts, then save one ping of db01 into ~/db.txt.',
    hint: 'echo "192.168.56.20 db01" | sudo tee -a /etc/hosts; ping -c 1 db01 > ~/db.txt',
    check: (s) => text(s, '~/db.txt').includes('db01 (192.168.56.20)'),
    quiz: {
      q: 'Which one ignores /etc/hosts?',
      options: ['ping', 'curl', 'dig'],
      answer: 2,
      why: 'dig queries DNS.',
    },
  },
  {
    id: 'p12-ports',
    group,
    title: 'Listening ports',
    text: [
      'A listening socket accepts connections. Check which program owns each one. If the updater service still runs, an unexpected port appears.',
    ],
    commands: [
      'sudo ss -tulnp: listening TCP and UDP with programs.',
      'ss -tn: established connections.',
      'nc -zv HOST PORT: tests a port.',
    ],
    task: 'Save the listening ports with their programs into ~/ports.txt.',
    hint: 'sudo ss -tulnp > ~/ports.txt',
    check: (s) => {
      const t = text(s, '~/ports.txt');
      return t.includes('LISTEN') && t.includes('users:');
    },
    quiz: {
      q: 'What does 0.0.0.0:22 mean?',
      options: ['Local connections only', 'Listening on all IPv4 addresses', 'The port is closed'],
      answer: 1,
      why: 'A firewall may still limit access.',
    },
  },
  {
    id: 'p12-capture',
    group,
    title: 'Reading a packet capture',
    text: [
      'A capture records traffic. Look at source, destination, port and timing. Capture only where you are authorised: packets can contain private data.',
    ],
    commands: ['tcpdump -r FILE: reads a capture (simplified text here).'],
    task: 'Save the packets to port 4444 into ~/beacon.txt.',
    hint: 'tcpdump -r /srv/capture.pcap | grep 4444 > ~/beacon.txt',
    check: (s) => text(s, '~/beacon.txt').includes('203.0.113.9.4444'),
    quiz: {
      q: 'Identical connections every 60 seconds may indicate what?',
      options: ['Beaconing to investigate', 'A broken disk', 'Normal ARP'],
      answer: 0,
      why: 'Legitimate software can poll too, so identify the program.',
    },
  },
];
