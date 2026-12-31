// Unit files under /etc/systemd/system are the source of truth for services,
// timers, sockets and targets. Only whether each is active or enabled is stored apart.
import { get, read } from './filesystem';
import { asRoot } from './permissions';
import type { State, Svc } from './types';

export const UNIT_DIR = '/etc/systemd/system';
export type UnitType = 'service' | 'timer' | 'socket' | 'target';
const NAME = /^[\w@-]+\.(service|timer|socket|target)$/;
const SUFFIX = /\.(service|timer|socket|target)$/;

export type Unit = {
  /** Full name, such as sshd.service. */
  full: string;
  /** Key in the state: services drop their suffix. */
  key: string;
  type: UnitType;
  text: string;
  desc: string;
  exec: string;
  user: string;
  oneshot: boolean;
  requires: string[];
  wants: string[];
  wantedBy: string[];
  /** For sockets and timers: the service they start. */
  triggers?: string;
  listen?: string;
  onCalendar?: string;
  state: Svc;
};

export const stateKey = (full: string) => full.replace(/\.service$/, '');

/** Load a unit by name, following links such as default.target. */
export function unit(s: State, raw = '', hops = 0): Unit {
  const full = SUFFIX.test(raw) ? raw : `${raw}.service`;
  const missing = `Unit ${full} could not be found.`;
  if (!NAME.test(full)) throw 'unit name required';
  let text: string;
  try {
    const node = get(s, `${UNIT_DIR}/${full}`, false);
    if (node.link !== undefined && hops < 4) return unit(s, node.link.split('/').pop(), hops + 1);
    text = read(s, `${UNIT_DIR}/${full}`);
  } catch {
    throw missing;
  }
  const values = (key: string) =>
    [...text.matchAll(new RegExp(`^${key}=(.*)$`, 'gm'))].map((m) => m[1].trim());
  const list = (key: string) =>
    values(key)
      .flatMap((v) => v.split(/\s+/))
      .filter(Boolean);
  const first = (key: string) => values(key)[0];
  const type = full.slice(full.lastIndexOf('.') + 1) as UnitType;
  const same = `${full.slice(0, full.lastIndexOf('.'))}.service`;
  const key = stateKey(full);
  return {
    full,
    key,
    type,
    text,
    desc: first('Description') ?? stateKey(full),
    exec: first('ExecStart') ?? '',
    user: first('User') ?? 'root',
    oneshot: first('Type') === 'oneshot',
    requires: list('Requires'),
    wants: list('Wants'),
    wantedBy: list('WantedBy'),
    triggers:
      type === 'socket'
        ? (first('Service') ?? same)
        : type === 'timer'
          ? (first('Unit') ?? same)
          : undefined,
    listen: first('ListenStream'),
    onCalendar: first('OnCalendar'),
    state: ((s.services ??= {})[key] ??= { active: 'inactive', enabled: false }),
  };
}

/** Every unit file, leaving out aliases. */
export function allUnits(s: State): Unit[] {
  return Object.entries(get(s, UNIT_DIR).kids)
    .filter(([name, node]) => NAME.test(name) && node.link === undefined)
    .map(([name]) => unit(s, name))
    .sort((a, b) => (a.full < b.full ? -1 : 1));
}

/** Sockets systemd is listening on for a service that starts on the first connection. */
export function activeListeners(s: State) {
  const keys = Object.entries(s.services ?? {})
    .filter(([key, v]) => key.endsWith('.socket') && v.active === 'active')
    .map(([key]) => key);
  return asRoot(s, () =>
    keys.flatMap((key) => {
      try {
        const { listen, triggers } = unit(s, key);
        return listen ? [{ port: listen, service: triggers! }] : [];
      } catch {
        return [];
      }
    })
  );
}
