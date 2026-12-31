import { describe, expect, test } from 'vitest';
import { newSession, runInSession } from '../src/app/sessions';
import { initial } from '../src/engine';
import { out, play } from './helpers';

describe('aliases', () => {
  test('take effect from the next line, in command position only', () => {
    expect(out("alias hi='echo hello'", 'hi there')).toBe('hello there\n');
    expect(out("alias hi='echo hello'; hi")).toContain('command not found');
    expect(out("alias hi='echo hello'", 'echo hi')).toBe('hi\n');
    expect(out("alias hi='echo hello'", '\\hi')).toContain('command not found');
    expect(out("alias hi='echo hello'", "'hi'")).toContain('command not found');
    expect(out("alias hi='echo hello'", 'false || hi | wc -w')).toContain('1');
  });

  test('may refer to themselves or to each other without looping', () => {
    expect(out("alias ls='ls -a'", 'ls')).toContain('.ssh');
    expect(out('alias a=b b=a', 'a')).toContain('command not found');
    expect(out("alias l=ll ll='ls -a'", 'l')).toContain('.ssh');
  });

  test('can be listed and removed', () => {
    expect(out("alias ll='ls -l'", 'type ll')).toBe("ll is aliased to `ls -l'\n");
    expect(out("alias q='echo '\\''x'\\'''", 'alias q')).toBe("alias q='echo '\\''x'\\'''\n");
    expect(out("alias ll='ls -l'", 'unalias ll', 'll')).toContain('command not found');
    expect(play('unalias nothing').status).toBe(1);
  });
});

describe('background jobs', () => {
  test('a background sleep is a job and a process', () => {
    expect(out('sleep 300 &')).toBe('[1] 1703\n');
    expect(out('sleep 300 &', 'echo $!')).toBe('1703\n');
    expect(out('sleep 300 &', 'jobs')).toBe('[1]+  Running                 sleep 300 &\n');
    expect(out('sleep 300 &', 'ps')).toContain('1703 sleep');
    expect(out('sleep 1 & sleep 2 &', 'jobs -l')).toContain('1704 ');
  });

  test('jobs can be stopped, continued and ended by number', () => {
    expect(out('sleep 300 &', 'kill -STOP %1', 'jobs')).toContain('Stopped');
    expect(out('sleep 300 &', 'kill -STOP %1', 'bg', 'jobs')).toContain('Running');
    expect(out('sleep 300 &', 'kill %1', 'jobs')).toContain('Terminated');
    expect(out('sleep 300 &', 'kill %1', 'jobs', 'jobs')).toBe('');
    expect(out('sleep 300 &', 'fg')).toBe('sleep 300\n');
    expect(play('sleep 300 &', 'fg %1', 'fg %1').status).toBe(1);
  });

  test('other commands run at once and are reported as done', () => {
    expect(out('echo hi & echo there')).toBe('hi\n[1]+  Done                    echo hi\nthere\n');
    expect(out('sleep 5')).toBe('');
    expect(play('sleep soon').status).toBe(1);
  });

  test('each terminal tab keeps its own jobs', () => {
    const first = runInSession(initial(), undefined, 'sleep 300 &');
    const second = runInSession(first.shared, newSession(), 'jobs');
    expect(second.chunks).toEqual([]);
    expect(second.shared.procs!.some((p) => p.cmd === 'sleep 300')).toBe(true);
  });

  test('nice sets the priority and only root may raise it', () => {
    expect(play('nice -n 15 sleep 9 &').state.procs!.at(-1)!.ni).toBe(15);
    expect(play('sleep 9 &').state.procs!.at(-1)!.ni).toBe(0);
    expect(out('nice -n -5 sleep 9')).toContain('Permission denied');
    expect(play('sudo nice -n -5 sleep 9 &').state.procs!.at(-1)!.ni).toBe(-5);
  });

  test('killall needs the whole name', () => {
    expect(play('sleep 9 &', 'killall slee').status).toBe(1);
    expect(play('sleep 9 &', 'killall sleep').state.procs!.some((p) => p.cmd === 'sleep 9')).toBe(
      false
    );
  });
});

describe('printf and cal', () => {
  test('printf formats and repeats', () => {
    expect(out("printf '%s has %d\\n' asha 5")).toBe('asha has 5\n');
    expect(out("printf '%s-' a b")).toBe('a-b-');
    expect(out("printf '[%-4s][%4s][%04d]' a b 7")).toBe('[a   ][   b][0007]');
    expect(out("printf '%x %X %o %%' 255 255 8")).toBe('ff FF 10 %');
    expect(out("printf '%.2s' abc")).toBe('ab');
    expect(play("printf '%d' x").status).toBe(1);
  });

  test('cal lays out a month and a year', () => {
    const january = out('cal 1 2027').split('\n');
    expect(january[0].trim()).toBe('January 2027');
    expect(january[1]).toBe('Su Mo Tu We Th Fr Sa');
    expect(january[2]).toBe('                1  2');
    expect(january.at(-2)).toBe('31');
    expect(out('cal 2027')).toContain('December');
    expect(play('cal 13 2027').status).toBe(1);
  });
});
