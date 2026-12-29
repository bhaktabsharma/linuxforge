import { test, expect } from 'vitest';
import { initial, run } from '../src/engine';
import { lessons } from '../src/curriculum';
import { phase01 } from '../src/phase01';
import { phase02 } from '../src/phase02';
import { phase03 } from '../src/phase03';
import { phase04_05 } from '../src/phase04-05';
import { phase05 } from '../src/phase05';
import { phase06 } from '../src/phase06';
import { phase07 } from '../src/phase07';
import { phase08 } from '../src/phase08';
import { phase09 } from '../src/phase09';
import { phase10 } from '../src/phase10';
import { phase11 } from '../src/phase11';
import { phase12 } from '../src/phase12';
import { phase13 } from '../src/phase13';
import { phase14 } from '../src/phase14';
test('each lesson task starts incomplete and is solvable', () => {
  for (const l of [
    ...lessons,
    ...phase01,
    ...phase02,
    ...phase03,
    ...phase04_05,
    ...phase05,
    ...phase06,
    ...phase07,
    ...phase08,
    ...phase09,
    ...phase10,
    ...phase11,
    ...phase12,
    ...phase13,
    ...phase14,
  ]) {
    expect(l.check(initial()), l.id).toBe(false);
    expect(l.check(run(initial(), l.solution ?? l.hint).state), l.id).toBe(true);
    expect(l.quiz!.options[l.quiz!.answer]).toBeTruthy();
  }
});
