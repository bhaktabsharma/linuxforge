import { describe, expect, test } from 'vitest';
import { docs } from '../src/docs';
import { commands, registry } from '../src/engine';
import { allLessons, parseCommandEntry } from '../src/lessons';
import { out, play } from './helpers';

test('handlers and documentation match one to one', () => {
  expect([...registry.keys()].sort()).toEqual([...docs.keys()].sort());
  expect(Object.keys(commands).sort()).toEqual([...docs.keys()].sort());
});

describe('every command', () => {
  const lessonIds = new Set(allLessons.map((l) => l.id));
  test.each([...registry.values()])('$name', (spec) => {
    expect(spec.syntax.split(' ')[0]).toBe(spec.name);
    expect(spec.description).toBeTruthy();
    expect(lessonIds, `lesson ${spec.lesson}`).toContain(spec.lesson);
    expect(spec.examples.length).toBeGreaterThan(0);
    for (const example of spec.examples) {
      const r = play(example);
      expect(r.status, `${example}\n${r.output}`).toBe(0);
    }
    expect(out(`man ${spec.name}`)).toMatch(/NAME[\s\S]*SYNOPSIS[\s\S]*EXAMPLES[\s\S]*SAFETY/);
  });
});

test('lesson command entries split into command and meaning', () => {
  expect(parseCommandEntry("awk -F: '{print $1}' /etc/passwd: splits on colons.")).toEqual({
    cmd: "awk -F: '{print $1}' /etc/passwd",
    desc: 'splits on colons.',
  });
  expect(parseCommandEntry('grep :x:0: /etc/passwd: lists UID 0 accounts.').cmd).toBe(
    'grep :x:0: /etc/passwd'
  );
  expect(parseCommandEntry('sudo usermod -aG GROUP NAME: -a appends.').desc).toBe('-a appends.');
});
