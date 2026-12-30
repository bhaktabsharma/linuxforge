import { describe, expect, test } from 'vitest';
import { out, play } from './helpers';

describe('command substitution and ${VAR}', () => {
  test.each([
    [['echo $(whoami)'], 'student\n'],
    [['echo "[$(echo a  b)]"'], '[a b]\n'],
    [['echo "[$(echo "a  b")]"'], '[a  b]\n'],
    [['echo $(echo "a  b")'], 'a b\n'],
    [['echo x$(echo $(echo nested))y'], 'xnestedy\n'],
    [['x=5; echo ${x}y "$x"'], '5y 5\n'],
    [['echo [${nope}]'], '[]\n'],
    [['x=$(cat /etc/os-release); echo "$x"'], 'NAME="LinuxForge Simulator"\nID=forge\n'],
    [['x=$(false); echo $?'], '1\n'],
    [['echo $(false); echo $?'], '\n0\n'],
    [['echo $(cd /etc; pwd); pwd'], '/etc\n/home/student\n'],
    [['x=1; y=$(x=2); echo $x'], '1\n'],
    [["echo '$(whoami)' \\$HOME"], '$(whoami) $HOME\n'],
  ])('%j', (lines, expected) => expect(out(...lines)).toBe(expected));

  test('errors inside $( ) reach the terminal, not the captured text', () => {
    const r = play('x=$(ls /nope); echo "[$x]"');
    expect(r.output).toContain('cannot access');
    expect(r.output).toContain('[]\n');
  });
});

describe('redirection', () => {
  test('2>&1 sends errors through a pipe', () => {
    expect(out('ls /nope | wc -l')).toContain('0\n');
    expect(out('ls /nope 2>&1 | wc -l')).toBe('1\n');
  });
  test('order matters, as in Bash', () => {
    expect(out('ls /nope > o 2>&1', 'cat o')).toContain('cannot access');
    expect(out('ls /nope 2>&1 > o', 'cat o')).toBe('');
    expect(out('ls /nope &> o', 'cat o')).toContain('cannot access');
  });
  test('/dev/null discards', () => {
    expect(out('ls /nope 2>/dev/null')).toBe('');
    expect(out('echo x > /dev/null; cat /dev/null')).toBe('');
  });
  test('error output is tagged for the terminal', () => {
    expect(play('echo ok; ls /nope').chunks.map((c) => c.stream)).toEqual(['out', 'err']);
  });
});

test('unsupported syntax is refused, not guessed at', () => {
  for (const line of ['sleep 1 &', 'cat <<EOF', 'echo `date`', 'echo $((1+1))', '(ls)', ';']) {
    const r = play(line);
    expect(r.output, line).toContain('syntax error');
    expect(r.status, line).toBe(2);
  }
});
