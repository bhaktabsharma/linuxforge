import { describe, expect, it } from 'vitest';
import { run } from '../src/engine';
import { play } from './helpers';

/** A lab after some setup lines, with a helper that keeps its state between commands. */
function lab(script: string[]) {
  let { state } = play(...script);
  return (line: string) => {
    const result = run(state, line);
    state = result.state;
    return result.output;
  };
}

describe('access control lists', () => {
  const setup = [
    'sudo useradd asha',
    'sudo useradd ravi',
    'sudo groupadd analysts',
    'sudo usermod -aG analysts ravi',
    'echo hello > ~/report.txt',
    'chmod 711 ~',
    'chmod 600 ~/report.txt',
  ];

  it('shows a plain list for a file without an ACL', () => {
    const sh = lab(setup);
    expect(sh('getfacl report.txt')).toContain(
      '# file: report.txt\n# owner: student\n# group: student\nuser::rw-\ngroup::---\nother::---'
    );
  });

  it('grants a named user and marks the file with +', () => {
    const sh = lab([...setup, 'setfacl -m u:asha:r report.txt']);
    const listed = sh('getfacl report.txt');
    expect(listed).toContain('user:asha:r--');
    expect(listed).toContain('mask::r--');
    expect(sh('ls -l report.txt')).toContain('-rw-r-----+');
  });

  it('lets only the listed users and groups read', () => {
    const sh = lab([...setup, 'setfacl -m u:asha:r,g:analysts:rw report.txt']);
    expect(sh('sudo -u asha cat /home/student/report.txt')).toContain('hello');
    expect(sh('sudo -u ravi cat /home/student/report.txt')).toContain('hello');
    expect(sh('sudo -u sshd cat /home/student/report.txt')).toContain('Permission denied');
  });

  it('limits named entries with the mask and reports the effective rights', () => {
    const sh = lab([...setup, 'setfacl -m u:asha:rw report.txt', 'chmod 640 report.txt']);
    expect(sh('getfacl report.txt')).toContain('user:asha:rw-\t\t\t#effective:r--');
    expect(sh('sudo -u asha tee -a /home/student/report.txt')).toContain('Permission denied');
  });

  it('removes entries with -x and -b', () => {
    const sh = lab([
      ...setup,
      'setfacl -m u:asha:r,u:ravi:r report.txt',
      'setfacl -x u:asha report.txt',
    ]);
    expect(sh('getfacl report.txt')).not.toContain('asha');
    expect(sh('getfacl report.txt')).toContain('user:ravi:r--');
    sh('setfacl -b report.txt');
    expect(sh('ls -l report.txt')).toContain('-rw------- ');
  });

  it('passes default ACLs to new files and directories', () => {
    const sh = lab([
      ...setup,
      'mkdir shared',
      'setfacl -d -m g:analysts:rwx,o::- shared',
      'touch shared/a',
      'mkdir shared/sub',
    ]);
    expect(sh('getfacl shared/a')).toContain('group:analysts:rwx\t\t\t#effective:rw-');
    expect(sh('getfacl shared/sub')).toContain('default:group:analysts:rwx');
    expect(sh('ls -l shared')).toContain('-rw-rw----+');
  });

  it('rejects unknown users and changes by non-owners', () => {
    const sh = lab(setup);
    expect(sh('setfacl -m u:nobody9:r report.txt')).toContain('unknown user');
    expect(sh('setfacl -m u:student:r /etc/hosts')).toContain('Operation not permitted');
    expect(sh('touch f; setfacl -d -m u:student:r f')).toContain('only directories');
  });
});

describe('file capabilities', () => {
  it('lists the seeded capabilities', () => {
    const text = lab([])('getcap -r /usr');
    expect(text).toContain('/usr/local/bin/report-helper cap_dac_read_search=ep');
    expect(text).toContain('/usr/bin/newuidmap cap_setuid=ep');
  });

  it('sets and removes capabilities as root only', () => {
    const sh = lab([]);
    const file = '/usr/local/bin/backup-tool';
    expect(sh(`setcap cap_net_raw+ep ${file}`)).toContain('Operation not permitted');
    sh(`sudo setcap cap_net_raw+ep ${file}`);
    expect(sh(`getcap ${file}`)).toBe(`${file} cap_net_raw=ep\n`);
    expect(sh(`sudo setcap cap_madeup+ep ${file}`)).toContain('invalid argument');
    sh(`sudo setcap -r ${file}`);
    expect(sh(`getcap ${file}`)).toBe('');
  });

  it('drops capabilities when the file is changed', () => {
    const sh = lab(['touch tool', 'sudo setcap cap_chown+ep tool', 'echo changed > tool']);
    expect(sh('getcap tool')).toBe('');
  });
});
