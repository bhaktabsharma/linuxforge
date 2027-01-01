import { fileText as text } from './check';
import type { Lesson } from './curriculum';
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
  {
    id: 'p12-profile',
    group,
    title: 'NetworkManager connection files',
    text: [
      'RHEL 9 keeps each connection in a file under /etc/NetworkManager/system-connections/. It must be readable by root only. Debian and Ubuntu may use NetworkManager too, or ifupdown or netplan.',
      'Red Hat recommends changing profiles with nmcli, which writes the file for you. Edit it by hand mainly when repairing: NetworkManager does not notice until nmcli con reload, and nothing changes on the interface until nmcli con up.',
    ],
    commands: [
      'sudo cat /etc/NetworkManager/system-connections/ens3.nmconnection',
      'sudo nmcli con reload: read changed files.',
      'sudo nmcli con up ens3: apply the profile.',
    ],
    task: 'Change the IPv6 address to fd00::15/64 by editing the connection file, then load and activate it.',
    hint: 'sudo sed -i s/fd00::10/fd00::15/ /etc/NetworkManager/system-connections/ens3.nmconnection; sudo nmcli con reload; sudo nmcli con up ens3',
    check: (s) => s.net?.live.addr6 === 'fd00::15/64',
    quiz: {
      q: 'You edited the file and ran nmcli con up, but the old address stays. Why?',
      options: [
        'NetworkManager has not re-read the file',
        'IPv6 cannot be changed',
        'The machine needs new hardware',
      ],
      answer: 0,
      why: 'Run nmcli con reload first.',
    },
  },
  {
    id: 'p12-ipv6',
    group,
    title: 'Working with IPv6',
    text: [
      'An IPv6 address has eight groups; :: stands for one run of zero groups. ::1 is the local machine, fe80:: addresses work on one link only and fd00:: addresses are private.',
      'A /64 is the usual network size. Firewalls and listeners must be checked for IPv6 as well as IPv4: a service can be closed on one and open on the other.',
    ],
    commands: [
      'ip -6 addr and ip -6 route.',
      'ping -6 -c 2 fd00::20: test over IPv6.',
      'dig AAAA web01.lab: the IPv6 DNS record (needs working DNS).',
    ],
    task: 'Ping web01 at fd00::20 and append your IPv6 route, both into ~/ping6.txt.',
    hint: 'ping -6 -c 2 fd00::20 > ~/ping6.txt; ip -6 route >> ~/ping6.txt',
    check: (s) => {
      const t = text(s, '~/ping6.txt');
      return t.includes('fd00::20') && t.includes('0% packet loss') && t.includes('fd00::/64');
    },
    quiz: {
      q: 'Which is a valid short form of fd00:0:0:0:0:0:0:20?',
      options: ['fd00::20', 'fd00:20', 'fd00:::20'],
      answer: 0,
      why: ':: replaces the run of zero groups, once per address.',
    },
  },
  {
    id: 'p12-download',
    group,
    title: 'Downloading and checking files',
    text: [
      'wget saves to a file; curl prints unless given -o. Both may need installing on a minimal system. Download over HTTPS from a source you trust, and compare the checksum with the one its publisher gives.',
      'Never pipe a downloaded script straight into a shell: save it, read it, then decide. This simulator serves practice pages over plain HTTP only.',
    ],
    commands: [
      'wget -O FILE URL: download.',
      'curl -o FILE URL: the same with curl.',
      'sha512sum FILE: fingerprint what arrived.',
    ],
    task: 'Download http://192.168.56.20/ to ~/status.html and record its SHA-512 in ~/status.sha512.',
    hint: 'wget -O ~/status.html http://192.168.56.20/; sha512sum ~/status.html > ~/status.sha512',
    check: (s) =>
      text(s, '~/status.html').includes('web01') &&
      /^[0-9a-f]{128} /.test(text(s, '~/status.sha512')),
    quiz: {
      q: 'Why save a script and read it before running it?',
      options: [
        'It runs faster',
        'You see what it does before it runs with your rights',
        'It saves disk space',
      ],
      answer: 1,
      why: 'A pipe into a shell runs whatever arrives.',
    },
  },
];
