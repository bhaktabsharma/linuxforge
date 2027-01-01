import { describe, expect, it } from 'vitest';
import { initial, run, upgrade } from '../src/engine';
import { sha512 } from '../src/sha512';
import { play } from './helpers';

/** A lab after some setup lines, with a helper that keeps its state between commands. */
function lab(...script: string[]) {
  let { state } = play(...script);
  const sh = (line: string) => {
    const result = run(state, line);
    state = result.state;
    return result.output;
  };
  return Object.assign(sh, { state: () => state });
}

const KEYS = ['ssh-keygen', 'ssh-copy-id web01'];

describe('sha512', () => {
  it('agrees with the platform implementation around the block boundary', async () => {
    for (const length of [0, 3, 111, 112, 127, 128, 300]) {
      const text = 'a'.repeat(length);
      const digest = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(text));
      const expected = [...new Uint8Array(digest)]
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      expect(sha512(text), `length ${length}`).toBe(expected);
    }
  });

  it('checks a list of sums', () => {
    const sh = lab('sha512sum /etc/hosts > sums');
    expect(sh('sha512sum -c sums')).toBe('/etc/hosts: OK\n');
  });
});

describe('commands on the server', () => {
  it('runs them against the server’s own files', () => {
    const sh = lab(...KEYS);
    expect(sh('ssh web01 hostname')).toContain('web01\n');
    sh("ssh web01 'echo remote > note.txt'");
    expect(sh('ssh web01 cat note.txt')).toBe('remote\n');
    expect(sh('ls note.txt')).toContain('No such file');
    sh('echo piped | ssh web01 "cat > piped.txt"');
    expect(sh('ssh web01 cat piped.txt')).toBe('piped\n');
  });

  it('keeps remote errors out of a local redirect and passes on the status', () => {
    const sh = lab(...KEYS, 'ssh web01 true');
    expect(sh('ssh web01 cat nothing > out.txt')).toContain('cat: nothing: No such file');
    expect(sh('cat out.txt')).toBe('');
    sh('ssh web01 false');
    expect(sh('echo $?')).toBe('1\n');
  });

  it('refuses commands the practice server does not offer', () => {
    const sh = lab(...KEYS);
    expect(sh('ssh web01 systemctl stop sshd')).toContain('not available on the practice server');
    expect(sh("ssh web01 'echo $(ps)'")).toContain('not available on the practice server');
  });

  it('ignores authorized_keys that others could change', () => {
    const sh = lab(...KEYS);
    sh('ssh web01 chmod 666 .ssh/authorized_keys');
    expect(sh('ssh web01 true')).toContain('Permission denied (publickey)');
  });

  it('does not add the same key twice', () => {
    const sh = lab(...KEYS);
    expect(sh('ssh-copy-id web01')).toContain('already exist');
  });
});

describe('client configuration', () => {
  const config = (text: string) => `printf '${text}' > ~/.ssh/config`;

  it('resolves an alias and reports the settings', () => {
    const sh = lab(
      ...KEYS,
      config('Host w\\n HostName web01\\n User student\\nHost *\\n User root\\n')
    );
    expect(sh('ssh -G w')).toContain('user student\nhostname web01\nport 22\n');
    expect(sh('ssh w')).toContain('Connected to web01 as student');
    expect(sh('ssh root@w')).toContain('Permission denied');
  });

  it('rejects unknown options and loose permissions', () => {
    const sh = lab(...KEYS, config('Host w\\n Hostnme web01\\n'));
    expect(sh('ssh w')).toContain('Bad configuration option: hostnme');
    sh('chmod 666 ~/.ssh/config');
    expect(sh('ssh web01')).toContain('Bad owner or permissions');
  });

  it('reports the wrong port', () => {
    expect(lab(...KEYS)('ssh -p 2222 web01')).toContain('port 2222: Connection refused');
  });
});

describe('tunnels', () => {
  const OPEN = 'ssh -f -N -L 8080:localhost:8000 web01';

  it('reaches the loopback service only through the tunnel', () => {
    const sh = lab(...KEYS);
    expect(sh('curl http://web01.lab:8000')).not.toContain('admin console');
    sh(OPEN);
    expect(sh('ss -tln')).toContain('127.0.0.1:8080');
    expect(sh('curl http://localhost:8080')).toContain('admin console');
    expect(sh(OPEN)).toContain('Address already in use');
    sh('killall ssh');
    expect(sh('curl http://localhost:8080')).toContain('Failed to connect');
  });

  it('can be run as a job with &', () => {
    const sh = lab(...KEYS);
    expect(sh('ssh -N -L 8081:localhost:80 web01 &')).toContain('[1]');
    expect(sh('curl http://localhost:8081')).toContain('status page');
    sh('kill %1');
    expect(sh('ss -tln')).not.toContain('8081');
  });

  it('needs -f without & and root for low ports', () => {
    const sh = lab(...KEYS);
    expect(sh('ssh -N -L 8080:localhost:80 web01')).toContain('add -f');
    expect(sh('ssh -f -N -L 80:localhost:80 web01')).toContain('only be forwarded by root');
  });
});

describe('scp, sftp and rsync', () => {
  it('copies directories both ways with scp', () => {
    const sh = lab(...KEYS);
    expect(sh('scp /srv/data web01:d')).toContain('not a regular file');
    sh('scp -r /srv/data web01:d');
    sh('scp web01:d/config.ini back.ini');
    expect(sh('cat back.ini')).toContain('mode=production');
  });

  it('stops an sftp batch at the first failure unless the line starts with -', () => {
    const sh = lab(...KEYS);
    const batch = (lines: string) => sh(`printf '${lines}' | sftp -b - web01`);
    expect(batch('rm nothing\\nmkdir a\\n')).not.toContain('sftp> mkdir a');
    expect(batch('-rm nothing\\nmkdir a\\nput /etc/hosts a/h\\n')).toContain(
      'Uploading /etc/hosts'
    );
    expect(sh('ssh web01 ls a')).toBe('h\n');
    batch('get a/h copy\\n');
    expect(sh('cat copy')).toBe(sh('cat /etc/hosts'));
  });

  it('honours the trailing slash and changes nothing on a dry run', () => {
    const sh = lab();
    const preview = sh('rsync -avn /srv/data copy/');
    expect(preview).toContain('data/config.ini');
    expect(preview).toContain('(DRY RUN)');
    expect(sh('ls copy')).toContain('No such file');
    sh('rsync -a /srv/data/ flat');
    expect(sh('ls flat')).toContain('config.ini');
    sh('rsync -a /srv/data nested');
    expect(sh('ls nested')).toBe('data\n');
  });

  it('sends only changes and removes extras only with --delete', () => {
    const sh = lab('rsync -a /srv/data/ mirror/');
    expect(sh('rsync -av /srv/data/ mirror/')).not.toContain('config.ini');
    sh('touch mirror/extra');
    sh('rsync -a /srv/data/ mirror/');
    expect(sh('ls mirror')).toContain('extra');
    expect(sh('rsync -av --delete /srv/data/ mirror/')).toContain('deleting extra');
    expect(sh('ls mirror')).not.toContain('extra');
  });

  it('will not copy between two servers or skip the key check', () => {
    expect(play('rsync -a web01:a web01:b').output).toContain('cannot both be remote');
    expect(play('rsync -a /srv/data/ web01:d/').output).toContain('Permission denied');
  });
});

describe('wget', () => {
  it('saves without overwriting and keeps messages off standard output', () => {
    const sh = lab('wget http://192.168.56.20/ > log');
    expect(sh('cat log')).toBe('');
    expect(sh('wget http://192.168.56.20/')).toContain("'index.html.1' saved");
    expect(sh('wget -q -O - http://192.168.56.20/')).toContain('web01 status page');
    expect(sh('wget http://192.168.56.20/missing')).toContain('404');
  });
});

describe('NetworkManager profile', () => {
  const FILE = '/etc/NetworkManager/system-connections/ens3.nmconnection';

  it('is written by nmcli and readable by root only', () => {
    const sh = lab('sudo nmcli con mod ens3 ipv4.gateway 192.168.56.1');
    expect(sh(`cat ${FILE}`)).toContain('Permission denied');
    expect(sh(`sudo cat ${FILE}`)).toContain('address1=192.168.56.10/24,192.168.56.1');
  });

  it('applies a hand edit only after reload and up', () => {
    const sh = lab(`sudo sed -i s/fd00::10/fd00::15/ ${FILE}`, 'sudo nmcli con up ens3');
    expect(sh('ip -6 addr')).toContain('fd00::10/64');
    sh('sudo nmcli con reload; sudo nmcli con up ens3');
    expect(sh('ip -6 addr')).toContain('fd00::15/64');
    expect(sh('ip -6 addr')).not.toContain('inet 192');
  });

  it('ignores a profile that others can read', () => {
    const sh = lab(`sudo chmod 644 ${FILE}`, `sudo sed -i s/fd00::10/fd00::15/ ${FILE}`);
    expect(sh('sudo nmcli con reload')).toContain('ignored');
    expect(sh('nmcli con show')).toContain('fd00::10/64');
  });

  it('pings over IPv6 on the local link only', () => {
    expect(play('ping -c 1 fd00::20').output).toContain('0% packet loss');
    expect(play('ping -c 1 fd00:1::20').output).toContain('Network is unreachable');
    expect(play('ping -6 -c 1 localhost').output).toContain('(::1)');
    expect(play('ip -6 route').output).toBe('fd00::/64 dev ens3 proto kernel\n');
  });
});

describe('older saved labs', () => {
  it('keeps uploads, keys and a repaired network', () => {
    const old = run(initial(), 'ssh-keygen').state;
    old.v = 18;
    old.remoteKeys = [run(old, 'cat .ssh/id_ed25519.pub').output];
    old.remoteFiles = { 'data.tar.gz': 'x' };
    old.net = {
      conf: {
        addr: '192.168.56.10/24',
        addr6: 'fd00::10/64',
        gw: '192.168.56.1',
        dns: '192.168.56.2',
      },
      live: {
        addr: '192.168.56.10/24',
        addr6: 'fd00::10/64',
        gw: '192.168.56.1',
        dns: '192.168.56.2',
      },
    };
    delete old.root.kids.etc.kids.NetworkManager;
    upgrade(old);
    expect(run(old, 'ssh web01 ls').output).toContain('data.tar.gz');
    const reloaded = run(old, 'sudo nmcli con reload; nmcli con show').output;
    expect(reloaded).toContain('ipv4.gateway: 192.168.56.1');
    expect(old.remoteFiles).toBeUndefined();
  });
});

describe('pkill', () => {
  it('signals what it may and reports the rest', () => {
    const sh = lab(...KEYS, 'ssh -f -N -L 8080:localhost:80 web01');
    expect(sh('pkill ssh')).toContain('Operation not permitted');
    expect(sh('ps -ef')).not.toContain('ssh -f');
  });
});
