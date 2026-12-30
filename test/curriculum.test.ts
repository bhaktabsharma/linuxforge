import { expect, test } from 'vitest';
import { initial, run } from '../src/engine';
import { allLessons } from '../src/lessons';

// Missions build on one another, so they have their own test.
const lessons = allLessons.filter((l) => l.group !== 'Practice missions');

test('each lesson task starts incomplete and is solvable', () => {
  for (const l of lessons) {
    expect(l.check(initial()), l.id).toBe(false);
    expect(l.check(run(initial(), l.solution ?? l.hint).state), l.id).toBe(true);
    expect(l.quiz!.options[l.quiz!.answer]).toBeTruthy();
  }
});

test('lesson ids are unique', () => {
  expect(new Set(allLessons.map((l) => l.id)).size).toBe(allLessons.length);
});
