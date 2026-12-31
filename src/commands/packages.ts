// Simulated dnf and rpm.
import { get, read, write } from '../core/filesystem';
import { isRoot } from '../core/permissions';
import type { Cmd, State } from '../core/types';

type Pkg = { v: string; info: string; deps?: string[]; sec?: boolean; repo?: string };
const catalog = new Map<string, Pkg>(
  Object.entries({
    bash: { v: '5.1.8', info: 'Command shell' },
    coreutils: { v: '8.32', info: 'Basic file utilities' },
    systemd: { v: '252', info: 'Service manager' },
    'openssl-libs': { v: '3.2.2', info: 'Cryptography library', sec: true },
    'openssh-server': { v: '8.7p1', info: 'SSH server', deps: ['openssl-libs'] },
    httpd: { v: '2.4.62', info: 'Apache web server', sec: true, deps: ['openssl-libs'] },
    nginx: { v: '1.24.0', info: 'Web server and proxy', deps: ['nginx-core'] },
    'nginx-core': { v: '1.24.0', info: 'nginx program files' },
    'report-agent': { v: '1.0', info: 'Reporting agent', deps: ['libforge-missing'] },
    htop: { v: '3.2.1', info: 'Interactive process viewer', repo: 'forge-extras' },
  })
);
const owned: Record<string, Record<string, string>> = {
  coreutils: { '/usr/bin/ls': 'ELF coreutils ls\n' },
  httpd: { '/etc/httpd/conf/httpd.conf': 'Listen 80\n' },
};
/** Commands that only exist once their package is installed. */
export const notInstalled = (s: State, command: string) => command === 'htop' && !s.pkgs?.htop;

const full = (n: string, v: string) => `${n}-${v}.el9.x86_64`;
function build(): Record<string, Cmd> {
  const db = (s: State) =>
    (s.pkgs ??= {
      bash: '5.1.8',
      coreutils: '8.32',
      systemd: '252',
      'openssl-libs': '3.0.7',
      'openssh-server': '8.7p1',
      httpd: '2.4.57',
    });
  const has = (s: State, n = '') => Object.hasOwn(db(s), n);
  const enabled = (s: State) =>
    ['forge', 'forge-extras'].filter((r) => {
      try {
        return /^enabled=1$/m.test(read(s, `/etc/yum.repos.d/${r}.repo`));
      } catch {
        return false;
      }
    });
  const repo = (s: State) => {
    const on = enabled(s);
    if (!on.length) throw 'Error: There are no enabled repositories';
    return new Map([...catalog].filter(([, p]) => on.includes(p.repo ?? 'forge')));
  };
  const show = (l: [string, string][]) => l.map(([n, v]) => full(n, v) + '\n').join('');
  const outdated = (s: State, sec: boolean) => {
    const r = repo(s);
    return Object.entries(db(s)).flatMap(([n, v]) => {
      const p = r.get(n);
      return p && p.v !== v && (!sec || p.sec) ? [[n, p.v] as [string, string]] : [];
    });
  };
  const dnf: Cmd = (s, a) => {
    const yes = a.includes('-y'),
      sec = a.includes('--security'),
      [verb, name] = a.filter((x) => x !== '-y' && x !== '--security');
    const confirm = (what: string, l: string[]) => {
      if (!isRoot(s)) throw 'This command has to be run with superuser privileges';
      if (!yes) throw `${what}: ${l.join(', ')}\nOperation aborted. Add -y to confirm.`;
      (s.dnfLog ??= []).push(`${what} ${l.join(' ')}`);
    };
    if (verb === 'repolist')
      return enabled(s)
        .map((r) => r + '\n')
        .join('');
    if (verb === 'history') return (s.dnfLog ?? []).map((l, i) => `${i + 1}  ${l}\n`).join('');
    if (verb === 'list' && name === 'installed') return show(Object.entries(db(s)));
    if (verb === 'search' && name)
      return [...repo(s)]
        .filter(([n, p]) => (n + ' ' + p.info).toLowerCase().includes(name.toLowerCase()))
        .map(([n, p]) => `${n} : ${p.info}\n`)
        .join('');
    if (verb === 'info') {
      const p = repo(s).get(name);
      if (!p) throw 'Error: No matching Packages';
      return `Name: ${name}\nVersion: ${p.v}\nSummary: ${p.info}\nInstalled: ${has(s, name) ? db(s)[name] : 'no'}\n`;
    }
    if (verb === 'check-update') {
      const o = outdated(s, sec);
      if (o.length) s.exit = 100;
      return show(o);
    }
    if (verb === 'updateinfo')
      return outdated(s, true)
        .map(([n, v]) => `FORGE-2026 Important/Sec. ${full(n, v)}\n`)
        .join('');
    if (verb === 'update' || verb === 'upgrade') {
      const o = outdated(s, sec).filter(([n]) => !name || n === name);
      if (!o.length) return 'Nothing to do.\n';
      confirm(
        'Upgrade',
        o.map((x) => x[0])
      );
      for (const [n, v] of o) db(s)[n] = v;
      return 'Complete!\n';
    }
    if (verb === 'install' && name) {
      const r = repo(s),
        todo: string[] = [];
      const add = (n: string, by?: string) => {
        if (has(s, n) || todo.includes(n)) return;
        const p = r.get(n);
        if (!p)
          throw by
            ? `Error: nothing provides ${n} needed by ${by}`
            : `Error: Unable to find a match: ${n}`;
        p.deps?.forEach((d) => add(d, n));
        todo.push(n);
      };
      add(name);
      if (!todo.length) return 'Nothing to do.\n';
      confirm('Install', todo);
      for (const n of todo) db(s)[n] = r.get(n)!.v;
      return `Installed: ${todo.join(' ')}\nComplete!\n`;
    }
    if (verb === 'remove') {
      if (!has(s, name)) throw 'No match for argument';
      const gone = [name];
      for (let i = 0; i < gone.length; i++)
        for (const n of Object.keys(db(s)))
          if (catalog.get(n)?.deps?.includes(gone[i]) && !gone.includes(n)) gone.push(n);
      if (gone.some((n) => ['bash', 'coreutils', 'systemd', 'openssl-libs'].includes(n)))
        throw 'Error: would remove a protected package';
      confirm('Remove', gone);
      for (const n of gone) delete db(s)[n];
      return 'Complete!\n';
    }
    if (verb === 'reinstall') {
      if (!has(s, name)) throw 'No match for argument';
      confirm('Reinstall', [name]);
      for (const [p, d] of Object.entries(owned[name] ?? {}))
        if (!p.startsWith('/etc/')) write(s, p, d);
      return 'Complete!\n';
    }
    throw 'supported: list installed, search, info, install, remove, reinstall, update, check-update, updateinfo, repolist, history';
  };
  return {
    dnf,
    yum: dnf,
    rpm: (s, [flag, arg = '']) => {
      const d = db(s);
      if (flag === '-qa') return show(Object.entries(d));
      if (flag === '-qf') {
        const hit = Object.entries(owned).find(([n, f]) => has(s, n) && Object.hasOwn(f, arg));
        if (!hit) throw `file ${arg} is not owned by any package`;
        return full(hit[0], d[hit[0]]) + '\n';
      }
      if (!has(s, arg)) throw `package ${arg} is not installed`;
      if (flag === '-q') return full(arg, d[arg]) + '\n';
      if (flag === '-qi')
        return `Name: ${arg}\nVersion: ${d[arg]}\nSummary: ${catalog.get(arg)?.info}\n`;
      if (flag === '-ql')
        return Object.keys(owned[arg] ?? {})
          .map((x) => x + '\n')
          .join('');
      if (flag === '-V')
        return Object.entries(owned[arg] ?? {})
          .filter(([p, data]) => {
            try {
              return get(s, p).data !== data;
            } catch {
              return true;
            }
          })
          .map(([p]) => {
            s.exit = 1;
            return `S.5....T.  ${p.startsWith('/etc/') ? 'c' : ' '} ${p}\n`;
          })
          .join('');
      throw 'supported: rpm -qa|-q|-qi|-ql|-qf|-V';
    },
  };
}

export const packageCommands = build();
