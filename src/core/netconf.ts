// The network profile file NetworkManager reads, and IPv6 address handling.
import type { NetConf } from './types';

export const PROFILE = '/etc/NetworkManager/system-connections/ens3.nmconnection';

/** The starting profile: its gateway and DNS server are wrong, for the repair lab. */
export const DEFAULT_NET: NetConf = {
  addr: '192.168.56.10/24',
  addr6: 'fd00::10/64',
  gw: '192.168.56.254',
  dns: '192.168.56.53',
};

export const keyfile = (c: NetConf) =>
  '[connection]\nid=ens3\ntype=ethernet\ninterface-name=ens3\n\n' +
  `[ipv4]\nmethod=manual\naddress1=${c.addr},${c.gw}\ndns=${c.dns};\n\n` +
  `[ipv6]\nmethod=manual\naddress1=${c.addr6}${c.gw6 ? `,${c.gw6}` : ''}\n`;

export const isIpv4 = (text: string) =>
  /^\d{1,3}(\.\d{1,3}){3}$/.test(text) && text.split('.').every((part) => Number(part) <= 255);

/** The eight groups of an IPv6 address, or null when it is not one. */
export function ipv6Groups(address: string): number[] | null {
  const [head, tail, extra] = address.split('::');
  if (extra !== undefined || !address.includes(':')) return null;
  const split = (text: string) => (text ? text.split(':') : []);
  const before = split(head);
  const after = split(tail ?? '');
  const missing = 8 - before.length - after.length;
  if (tail === undefined ? missing !== 0 : missing < 1) return null;
  const all = [...before, ...Array<string>(missing).fill('0'), ...after];
  return all.every((g) => /^[0-9a-f]{1,4}$/i.test(g)) ? all.map((g) => parseInt(g, 16)) : null;
}

const withPrefix = (text: string, valid: (address: string) => boolean, max: number) => {
  const [address, length, extra] = text.split('/');
  return extra === undefined && valid(address) && /^\d+$/.test(length ?? '') && +length <= max;
};
export const isIpv4Network = (text: string) => withPrefix(text, isIpv4, 32);
export const isIpv6Network = (text: string) => withPrefix(text, (a) => ipv6Groups(a) !== null, 128);

/** Read a profile back, refusing values NetworkManager could not use. */
export function parseKeyfile(text: string): NetConf {
  const sections: Record<string, Record<string, string>> = {};
  let section = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const header = /^\[(.+)\]$/.exec(line);
    if (header) section = header[1];
    else {
      const cut = line.indexOf('=');
      if (cut < 1 || !section) throw `invalid line '${line}'`;
      (sections[section] ??= {})[line.slice(0, cut).trim()] = line.slice(cut + 1).trim();
    }
  }
  const [addr = '', gw = ''] = (sections.ipv4?.address1 ?? '').split(',');
  const [addr6 = '', gw6] = (sections.ipv6?.address1 ?? '').split(',');
  const dns = (sections.ipv4?.dns ?? '').split(';')[0];
  if (!isIpv4Network(addr) || !isIpv4(gw) || !isIpv4(dns)) throw 'invalid ipv4 settings';
  if (!isIpv6Network(addr6) || (gw6 && !ipv6Groups(gw6))) throw 'invalid ipv6 settings';
  return { addr, addr6, gw, dns, ...(gw6 ? { gw6 } : {}) };
}
