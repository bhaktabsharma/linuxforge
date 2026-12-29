import type { Cmd, State } from './engine';
const lines = (t: string) => (t ? t.replace(/\n$/, '').split('\n') : []);
const join = (l: string[]) => l.map((x) => x + '\n').join('');
export function textCommands(
  read: (s: State, p: string) => string,
  write: (s: State, p: string, data: string, append?: boolean) => void
): Record<string, Cmd> {
  const tool =
    (
      flags: string,
      valued: string,
      fn: (text: string, o: Record<string, string>, file?: string) => string
    ): Cmd =>
    (s, a, stdin) => {
      const { o, files } = parse(a, flags, valued);
      return fn(files.length ? files.map((f) => read(s, f)).join('') : stdin, o, files[0]);
    };
  const count = (o: Record<string, string>) => {
    const n = Number(o.n ?? 10);
    if (!Number.isInteger(n) || n < 0) throw 'invalid number of lines';
    return n;
  };
  const set = (x = '') =>
    x
      .replace('[:lower:]', 'a-z')
      .replace('[:upper:]', 'A-Z')
      .replace('\\n', '\n')
      .replace(/(.)-(.)/g, (_, a: string, b: string) => {
        let r = '';
        for (let c = a.charCodeAt(0); c <= b.charCodeAt(0); c++) r += String.fromCharCode(c);
        return r;
      });
  return {
    tee: (s, a, i) => {
      const add = a[0] === '-a';
      for (const f of add ? a.slice(1) : a) write(s, f, i, add);
      return i;
    },
    tr: (_, a, i) => {
      if (a[0] === '-d') {
        const d = set(a[1]);
        return [...i].filter((c) => !d.includes(c)).join('');
      }
      if (a.length !== 2 || !a[0] || !a[1]) throw 'usage: tr SET1 SET2, or tr -d SET';
      const from = set(a[0]),
        to = set(a[1]);
      return [...i]
        .map((c) => {
          const k = from.indexOf(c);
          return k < 0 ? c : to[Math.min(k, to.length - 1)];
        })
        .join('');
    },
    sed: (s, a, stdin) => {
      let k = 0,
        inPlace = false,
        quiet = false;
      for (; a[k] === '-i' || a[k] === '-n'; k++) a[k] === '-i' ? (inPlace = true) : (quiet = true);
      const script = a[k] ?? '',
        file = a[k + 1];
      if (inPlace && !file) throw '-i needs a file';
      const rx = (p: string, g = '') => new RegExp(p.replace(/[+?(){}|]/g, '\\$&'), g);
      let edit: (l: string, n: number) => string[];
      if (script[0] === 's' && script.length > 1) {
        const x = script.slice(2).split(script[1]);
        if (x.length !== 3 || !x[0] || !['', 'g'].includes(x[2]))
          throw 'supported: s/old/new/ or s/old/new/g';
        const re = rx(x[0], x[2]);
        edit = (l) => {
          const out = l.replace(re, (m) => x[1].replace(/\\&|&/g, (t) => (t === '&' ? m : '&')));
          return quiet ? [] : [out];
        };
      } else {
        const m = script.match(/^(?:(\d+)|\/(.+)\/)([dp])$/);
        if (!m) throw 'supported: s///, Nd, /text/d, Np, /text/p';
        edit = (l, n) => {
          const hit = m[1] ? n === Number(m[1]) : rx(m[2]).test(l);
          if (m[3] === 'd') return hit || quiet ? [] : [l];
          return [...(quiet ? [] : [l]), ...(hit ? [l] : [])];
        };
      }
      const out = join(lines(file ? read(s, file) : stdin).flatMap((l, i) => edit(l, i + 1)));
      if (!inPlace) return out;
      write(s, file, out);
      return '';
    },
    head: tool('', 'n', (t, o) => join(lines(t).slice(0, count(o)))),
    tail: tool('', 'n', (t, o) => {
      const l = lines(t);
      return join(l.slice(Math.max(0, l.length - count(o))));
    }),
    wc: tool('lwc', '', (t, o, f) => {
      const all = {
        l: t.split('\n').length - 1,
        w: t.split(/\s+/).filter(Boolean).length,
        c: t.length,
      };
      const keys = (['l', 'w', 'c'] as const).filter((k) => !Object.keys(o).length || k in o);
      return keys.map((k) => all[k]).join(' ') + (f ? ' ' + f : '') + '\n';
    }),
    sort: tool('rnu', '', (t, o) => {
      let l = lines(t).sort(
        'n' in o ? (a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0) : undefined
      );
      if ('u' in o) l = [...new Set(l)];
      return join('r' in o ? l.reverse() : l);
    }),
    uniq: tool('c', '', (t, o) => {
      const g: [string, number][] = [];
      for (const x of lines(t)) {
        const last = g.at(-1);
        if (last && last[0] === x) last[1]++;
        else g.push([x, 1]);
      }
      return join(g.map(([x, n]) => ('c' in o ? `${String(n).padStart(7)} ${x}` : x)));
    }),
    cut: tool('', 'df', (t, o) => {
      const d = o.d ?? '\t',
        f = (o.f ?? '').split(',').map(Number);
      if (d.length !== 1 || f.some((n) => !Number.isInteger(n) || n < 1))
        throw 'usage: cut -d CHAR -f N[,N] [FILE]';
      return join(
        lines(t).map((l) => {
          if (!l.includes(d)) return l;
          const p = l.split(d);
          return p.filter((_, i) => f.includes(i + 1)).join(d);
        })
      );
    }),
  };
}
export function parse(a: string[], flags: string, valued: string) {
  const o: Record<string, string> = {},
    files: string[] = [];
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (x[0] !== '-' || x.length < 2) {
      files.push(x);
      continue;
    }
    for (let j = 1; j < x.length; j++) {
      const c = x[j];
      if (valued.includes(c)) {
        o[c] = x.slice(j + 1) || a[++i] || '';
        break;
      }
      if (!flags.includes(c)) throw `unsupported option -${c}`;
      o[c] = '';
    }
  }
  return { o, files };
}
