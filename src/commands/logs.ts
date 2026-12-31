// awk, the system log tools and the audit tools.
import { get, read, write } from '../core/filesystem';
import { asRoot, currentUser, isRoot } from '../core/permissions';
import type { Cmd, State } from '../core/types';

function build(): Record<string, Cmd> {
  const audit = (s: State) => read(s, '/var/log/audit/audit.log').split('\n').filter(Boolean);
  return {
    awk: (s, a, stdin) => {
      let sep = '';
      if (a[0]?.startsWith('-F')) {
        const joined = a[0].length > 2;
        sep = joined ? a[0].slice(2) : a[1];
        a = a.slice(joined ? 1 : 2);
      }
      const [prog = '', file] = a,
        m = prog.match(
          /^\s*(?:\/(.+?)\/|\$(\d+)\s*==\s*"([^"]*)")?\s*(?:\{\s*print\b([^}]*)\})?\s*$/
        );
      if (!m || !prog.trim()) throw 'supported: /text/ or $N=="x", then {print $1,$NF,"text"}';
      const [, pat, col, val, list = ''] = m,
        re = pat ? new RegExp(pat) : null,
        items = list.trim() ? list.split(',').map((x) => x.trim()) : ['$0'];
      if (items.some((x) => !/^(\$(\d+|NF)|"[^"]*")$/.test(x)))
        throw 'print accepts $N, $NF and "text", separated by commas';
      const text = file ? read(s, file) : stdin;
      if (!text) return '';
      return text
        .replace(/\n$/, '')
        .split('\n')
        .map((line) => {
          const f = sep ? line.split(sep) : line.trim().split(/\s+/),
            at = (n: number) => (n ? (f[n - 1] ?? '') : line);
          if ((re && !re.test(line)) || (col && at(Number(col)) !== val)) return '';
          return (
            items
              .map((x) =>
                x[0] === '"' ? x.slice(1, -1) : at(x === '$NF' ? f.length : Number(x.slice(1)))
              )
              .join(' ') + '\n'
          );
        })
        .join('');
    },
    logger: (s, a) => {
      let tag = currentUser(s);
      if (a[0] === '-t') {
        tag = a[1] ?? '';
        a = a.slice(2);
      }
      if (!tag || !a.length) throw 'usage: logger [-t TAG] MESSAGE';
      const line = `${new Date().toTimeString().slice(0, 8)} forge ${tag}: ${a.join(' ')}`;
      s.journal!.push({ u: tag, t: line });
      // The logging service writes the file, so the user needs no permission on it.
      asRoot(s, () => write(s, '/var/log/messages', line + '\n', true));
      return '';
    },
    dmesg: () =>
      '[    0.000000] Linux version (simulated)\n[   12.400000] usb 1-1: new USB mass storage device\n',
    ausearch: (s, [flag, v]) => {
      if (!['-k', '-m'].includes(flag) || !v) throw 'supported: ausearch -k KEY | -m TYPE';
      const key = (flag === '-k' ? 'key=' : 'type=') + v,
        hit = audit(s).filter((l) => l.split(' ').includes(key));
      if (!hit.length) throw '<no matches>';
      return hit.join('\n') + '\n';
    },
    aureport: (s) => {
      const n = new Map<string, number>();
      for (const l of audit(s)) {
        const t = l.split(' ')[0].slice(5);
        n.set(t, (n.get(t) ?? 0) + 1);
      }
      return 'Simulated summary by event type\n' + [...n].map(([t, c]) => `${c}  ${t}\n`).join('');
    },
    logrotate: (s, a) => {
      if (!isRoot(s)) throw 'Permission denied';
      if (a.join(' ') !== '-f /etc/logrotate.conf')
        throw 'supported: logrotate -f /etc/logrotate.conf';
      const kids = get(s, '/var/log').kids,
        cur = get(s, '/var/log/messages');
      for (let i = 3; i > 0; i--)
        if (kids[`messages.${i}`]) kids[`messages.${i + 1}`] = kids[`messages.${i}`];
      kids['messages.1'] = { ...cur, ino: undefined };
      cur.data = '';
      cur.mtime = Date.now();
      return '';
    },
  };
}

export const logCommands = build();
