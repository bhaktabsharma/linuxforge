// The part of systemd's calendar syntax used by timers, and date formats shared with at.

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const two = (n: number) => String(n).padStart(2, '0');

/** A missing field means "any". */
export type Calendar = {
  weekdays?: number[];
  month?: number;
  day?: number;
  hour?: number;
  minute?: number;
};

const SHORTHANDS: Record<string, Calendar> = {
  minutely: {},
  hourly: { minute: 0 },
  daily: { hour: 0, minute: 0 },
  weekly: { weekdays: [1], hour: 0, minute: 0 },
  monthly: { day: 1, hour: 0, minute: 0 },
  yearly: { month: 1, day: 1, hour: 0, minute: 0 },
};

function weekdays(text: string) {
  return text.split(',').flatMap((part) => {
    const [from, to = from] = part.split('..').map((name) => DAYS.indexOf(name));
    if (from < 0 || to < 0) throw `Failed to parse calendar specification '${text}'`;
    // Ranges run Monday to Sunday.
    const order = [1, 2, 3, 4, 5, 6, 0];
    return order.slice(order.indexOf(from), order.indexOf(to) + 1);
  });
}

export function parseCalendar(expression: string): Calendar {
  if (Object.hasOwn(SHORTHANDS, expression)) return SHORTHANDS[expression];
  const match =
    /^(?:([A-Z][a-z]{2}[A-Za-z.,]*) +)?(?:\*-(\*|\d\d)-(\*|\d\d) +)?(\d\d):(\d\d)(?::00)?$/.exec(
      expression
    );
  const [, names, month = '*', day = '*', hour, minute] = match ?? [];
  const value = (text: string, max: number) => {
    if (text === '*') return undefined;
    if (Number(text) > max) throw `Failed to parse calendar specification '${expression}'`;
    return Number(text);
  };
  if (!match) throw `Failed to parse calendar specification '${expression}'`;
  return {
    weekdays: names ? weekdays(names) : undefined,
    month: value(month, 12),
    day: value(day, 31),
    hour: value(hour, 23),
    minute: value(minute, 59),
  };
}

export function normalized(c: Calendar) {
  const field = (n?: number) => (n === undefined ? '*' : two(n));
  const names = c.weekdays?.map((d) => DAYS[d]).join(',');
  return `${names ? `${names} ` : ''}*-${field(c.month)}-${field(c.day)} ${field(c.hour)}:${field(c.minute)}:00`;
}

/** The first matching minute after `from`, in UTC. */
export function nextElapse(c: Calendar, from: Date): Date {
  const at = new Date(from);
  at.setUTCSeconds(0, 0);
  at.setUTCMinutes(at.getUTCMinutes() + 1);
  const dateFits = () =>
    (!c.weekdays || c.weekdays.includes(at.getUTCDay())) &&
    (c.month === undefined || at.getUTCMonth() + 1 === c.month) &&
    (c.day === undefined || at.getUTCDate() === c.day);
  // Eight years covers the rarest case, a given weekday on 29 February or similar.
  for (let steps = 0; steps < 5000; steps++) {
    if (!dateFits()) {
      at.setUTCDate(at.getUTCDate() + 1);
      at.setUTCHours(0, 0);
    } else if (c.hour !== undefined && at.getUTCHours() !== c.hour) {
      at.setUTCHours(at.getUTCHours() + 1, 0);
    } else if (c.minute !== undefined && at.getUTCMinutes() !== c.minute) {
      at.setUTCMinutes(at.getUTCMinutes() + 1);
    } else return at;
  }
  throw 'This calendar time does not occur soon';
}

const clock = (d: Date) =>
  `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;

/** As systemctl prints times: Fri 2027-01-01 00:00:00 UTC */
export const systemdTime = (d: Date) =>
  `${DAYS[d.getUTCDay()]} ${d.toISOString().slice(0, 10)} ${clock(d)} UTC`;

/** As at prints times: Fri Jan  1 00:00:00 2027 */
export const cTime = (d: Date) =>
  `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${clock(d)} ${d.getUTCFullYear()}`;
