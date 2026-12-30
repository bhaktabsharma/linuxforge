import { expect, test } from 'vitest';
import { get } from '../src/engine';
import { play } from './helpers';

const exists = (state: ReturnType<typeof play>['state'], path: string) => {
  try {
    get(state, `~/${path}`);
    return true;
  } catch {
    return false;
  }
};

test('rm -r keeps what a read-only directory protects and removes the rest', () => {
  const r = play('mkdir -p p/q; touch p/q/f p/r; chmod 555 p/q', 'rm -r p');
  expect(r.output).toBe("rm: cannot remove 'p/q/f': Permission denied\n");
  expect(r.status).toBe(1);
  expect(exists(r.state, 'p/q/f')).toBe(true);
  expect(exists(r.state, 'p/r')).toBe(false);
});

test('rm -rf does not get round permissions', () => {
  const r = play('mkdir -p p/q; touch p/q/f; chmod 000 p/q', 'rm -rf p');
  expect(r.status).toBe(1);
  expect(exists(r.state, 'p/q')).toBe(true);
});

test('rm -r respects the sticky bit inside a tree', () => {
  const r = play('sudo mkdir /tmp/d; sudo chmod 1777 /tmp/d; sudo touch /tmp/d/r', 'rm -r /tmp/d');
  expect(r.output).toContain("cannot remove '/tmp/d/r': Operation not permitted");
});

test('an empty directory needs no permissions of its own to be removed', () => {
  expect(play('mkdir e; chmod 000 e', 'rm -r e').status).toBe(0);
});

test('cp -r skips unreadable entries and reports them', () => {
  const r = play('mkdir -p p/q; touch p/q/s p/r; chmod 000 p/q/s', 'cp -r p p2');
  expect(r.output).toBe("cp: cannot open 'p/q/s' for reading: Permission denied\n");
  expect(r.status).toBe(1);
  expect(exists(r.state, 'p2/r')).toBe(true);
  expect(exists(r.state, 'p2/q/s')).toBe(false);
});

test('cp keeps the source mode, less the umask', () => {
  const r = play('echo v > m; chmod 777 m', 'cp m n');
  expect(get(r.state, '~/n').mode).toBe(0o755);
});

test('tar reports unreadable entries with status 2 and archives the rest', () => {
  const r = play('mkdir -p p/q; touch p/a; chmod 000 p/q', 'tar -cf a.tar p');
  expect(r.status).toBe(2);
  expect(
    play('mkdir -p p/q; touch p/a; chmod 000 p/q', 'tar -cf a.tar p', 'tar -tf a.tar').output
  ).toBe('p/\np/a\n');
});

test('find reports directories it may not enter', () => {
  const r = play('find /var/log -name "*.log"');
  expect(r.output).toContain("find: '/var/log/audit': Permission denied");
  expect(r.output).toContain('/var/log/auth.log\n');
  expect(r.status).toBe(1);
});

test('touch cannot change the time of a file the user may not write', () => {
  expect(play('touch /etc/passwd').output).toContain('Permission denied');
});

test('nano reads the file with the rights it was opened with', () => {
  expect(play('sudo nano /etc/shadow').state.edit?.text).toContain('root:');
  expect(play('nano /etc/shadow').output).toContain('Permission denied');
});
