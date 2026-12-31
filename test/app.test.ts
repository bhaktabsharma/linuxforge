import { describe, expect, test } from 'vitest';
import { minutes, MISSIONS, phases, TRACKS } from '../src/app/course';
import { GLOSSARY } from '../src/app/glossary';
import { highlight } from '../src/app/highlight';
import {
  badges,
  continueLesson,
  dailyChallenge,
  isComplete,
  missingPrerequisites,
  recommendations,
  stats,
} from '../src/app/progress';
import { href, parseRoute, type Route } from '../src/app/router';
import { search } from '../src/app/search';
import { applySuggestion, newSession, runInSession, suggestions } from '../src/app/sessions';
import { initial, registry } from '../src/engine';
import { allLessons } from '../src/lessons';

/** Everything recorded for these lessons: the task and, if there is one, the quiz. */
const finished = (lessons: typeof allLessons) =>
  new Set(lessons.flatMap((l) => (l.quiz ? [l.id, `q:${l.id}`] : [l.id])));
const phase = (key: string) => phases.find((p) => p.key === key)!;

describe('course structure', () => {
  test('every lesson is in exactly one phase', () => {
    expect(phases.flatMap((p) => p.lessons).length).toBe(allLessons.length);
  });

  test('prerequisites exist and come earlier, so there are no cycles', () => {
    const seen: string[] = [];
    for (const p of phases) {
      for (const key of p.requires) expect(seen, `${p.key} requires ${key}`).toContain(key);
      expect(p.tracks.length, p.key).toBeGreaterThan(0);
      for (const track of p.tracks) expect(TRACKS[track]).toBeDefined();
      seen.push(p.key);
    }
  });

  test('every numbered phase has its own entry, not the fallback', () => {
    for (const p of phases.filter((x) => x.group !== MISSIONS)) {
      expect(p.key).toMatch(/^\d\d$/);
      if (p.key !== '00') expect(p.requires.length, p.key).toBeGreaterThan(0);
    }
  });

  test('every lesson has a study time', () => {
    for (const lesson of allLessons) expect(minutes(lesson), lesson.id).toBeGreaterThan(3);
  });
});

describe('routing', () => {
  test('addresses and routes convert both ways', () => {
    const routes: Route[] = [
      { page: 'home' },
      { page: 'dashboard' },
      { page: 'roadmap' },
      { page: 'terminal' },
      { page: 'lesson', id: 'p00-linux' },
      { page: 'commands', name: undefined },
      { page: 'commands', name: '[' },
      { page: 'glossary', term: 'Absolute path' },
    ];
    for (const route of routes) expect(parseRoute(href(route))).toEqual(route);
  });

  test('unknown and damaged addresses do not throw', () => {
    expect(parseRoute('')).toEqual({ page: 'home' });
    expect(parseRoute('#/what')).toEqual({ page: 'home' });
    expect(parseRoute('#/lesson')).toEqual({ page: 'home' });
    expect(parseRoute('#/glossary/%zz')).toEqual({ page: 'glossary', term: undefined });
  });
});

describe('progress', () => {
  test('a lesson with a quiz needs both the task and the quiz', () => {
    const lesson = allLessons.find((l) => l.quiz)!;
    expect(isComplete(new Set([lesson.id]), lesson)).toBe(false);
    expect(isComplete(finished([lesson]), lesson)).toBe(true);
  });

  test('a fresh learner starts at the first lesson with only Phase 00 open', () => {
    const done = new Set<string>();
    expect(stats(done).percent).toBe(0);
    expect(continueLesson(done, [])).toBe(allLessons[0]);
    expect(missingPrerequisites(done, phase('00'))).toEqual([]);
    expect(missingPrerequisites(done, phase('01'))).toEqual([phase('00')]);
    for (const l of recommendations(done)) expect(phase('00').lessons).toContain(l);
    expect(badges(done).some((b) => b.earned)).toBe(false);
  });

  test('finishing a phase unlocks the next and earns its badge', () => {
    const done = finished([...phase('00').lessons, ...phase('02').lessons]);
    expect(missingPrerequisites(done, phase('01'))).toEqual([]);
    const earned = badges(done)
      .filter((b) => b.earned)
      .map((b) => b.name);
    expect(earned).toEqual(['First Command', 'Terminal Explorer']);
  });

  test('everything done gives 100 percent, every badge and nothing to continue', () => {
    const done = finished(allLessons);
    expect(stats(done).percent).toBe(100);
    expect(badges(done).every((b) => b.earned)).toBe(true);
    expect(continueLesson(done, [allLessons[3].id])).toBeUndefined();
    expect(recommendations(done)).toEqual([]);
  });

  test('continue returns to the last unfinished lesson, else moves on', () => {
    const fifth = allLessons[4];
    expect(continueLesson(new Set(), [fifth.id])).toBe(fifth);
    expect(continueLesson(finished([fifth]), [fifth.id])).toBe(allLessons[5]);
  });

  test('the daily challenge stays for the day and changes afterwards', () => {
    const morning = dailyChallenge(new Set(), new Date(2026, 11, 30, 8));
    const night = dailyChallenge(finished(allLessons), new Date(2026, 11, 30, 23), morning);
    expect(night).toEqual(morning);
    expect(dailyChallenge(new Set(), new Date(2026, 11, 31), morning).day).toBe('2026-12-31');
  });
});

describe('terminal sessions', () => {
  test('a second tab has its own shell and shares the machine', () => {
    let shared = initial();
    let second = newSession();

    const a = runInSession(shared, undefined, 'cd /tmp; X=1; touch here');
    shared = a.shared;
    const b = runInSession(shared, second, 'echo "$PWD:$X"; cd /var; ls /tmp');
    shared = b.shared;
    second = b.session!;

    expect(b.chunks.map((c) => c.text).join('')).toBe('/home/student:\nhere\n');
    expect(second.cwd).toEqual(['var']);
    expect(shared.cwd).toEqual(['tmp']);
    expect(shared.vars.X).toBeDefined();
    expect(b.after.cwd).toEqual(['var']);
  });

  test('suggestions complete the last word only', () => {
    const state = initial();
    expect(suggestions(state, undefined, 'whoa')).toContain('whoami');
    expect(suggestions(state, undefined, 'ls ')).toEqual([]);
    expect(applySuggestion('cat /etc/host', 'hostname')).toBe('cat /etc/hostname ');
    expect(applySuggestion('cd /v', 'var/')).toBe('cd /var/');
    expect(applySuggestion('echo a|gre', 'grep')).toBe('echo a|grep ');
  });
});

describe('highlighting', () => {
  const kinds = (line: string) =>
    highlight(line, (name) => registry.has(name))
      .filter((t) => t.kind !== 'plain')
      .map((t) => [t.text, t.kind]);

  test('commands, options, strings and operators', () => {
    expect(kinds('sudo ls -l "$HOME" | grep x # note')).toEqual([
      ['sudo', 'command'],
      ['ls', 'command'],
      ['-l', 'option'],
      ['"$HOME"', 'string'],
      ['|', 'operator'],
      ['grep', 'command'],
      ['# note', 'comment'],
    ]);
    expect(kinds('nope')).toEqual([['nope', 'unknown']]);
    expect(kinds('A=1 ls > out')).toEqual([
      ['ls', 'command'],
      ['>', 'operator'],
    ]);
  });

  test('the pieces always join back to the typed line', () => {
    const lines = ['', '  ', 'echo "unclosed', "echo 'x", 'a\\', 'echo ${A', '$', 'x 2>>y &>z'];
    for (const line of lines)
      expect(
        highlight(line, () => true)
          .map((t) => t.text)
          .join(''),
        line
      ).toBe(line);
  });
});

describe('search and glossary', () => {
  test('an exact command or term comes first', () => {
    expect(search('chmod')[0]).toMatchObject({ kind: 'Command', title: 'chmod' });
    expect(search('Inode')[0]).toMatchObject({ kind: 'Term', title: 'Inode' });
    expect(search('   ').every((hit) => hit.kind === 'Page')).toBe(true);
    expect(search('zzzz-nothing')).toEqual([]);
  });

  test('every result has a working address', () => {
    for (const hit of search('a', 500)) expect(parseRoute(hit.href).page).not.toBe('home');
  });

  test('glossary terms are unique and in order', () => {
    const terms = GLOSSARY.map(([term]) => term);
    expect(new Set(terms).size).toBe(terms.length);
    expect(terms).toEqual([...terms].sort((a, b) => a.localeCompare(b)));
  });
});
