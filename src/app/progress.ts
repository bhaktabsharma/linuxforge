// Everything the dashboard and roadmap show is derived here from the list of completed work.
import { allLessons, type Lesson } from '../lessons';
import { MISSIONS, phases, type Phase } from './course';

/** `done` holds a lesson id when its task passed, and `q:id` when its quiz was answered. */
export type Done = ReadonlySet<string>;

export const isTaskDone = (done: Done, lesson: Lesson) => done.has(lesson.id);
export const isComplete = (done: Done, lesson: Lesson) =>
  done.has(lesson.id) && (!lesson.quiz || done.has(`q:${lesson.id}`));

export function stats(done: Done, lessons: Lesson[] = allLessons) {
  const complete = lessons.filter((l) => isComplete(done, l)).length;
  const total = lessons.length;
  return { complete, total, percent: total ? Math.floor((complete / total) * 100) : 0 };
}

/** Prerequisite phases that are not finished yet. An empty list means the phase is open. */
export const missingPrerequisites = (done: Done, phase: Phase) =>
  phases.filter((p) => phase.requires.includes(p.key) && stats(done, p.lessons).percent < 100);

const openLessons = (done: Done) =>
  phases
    .filter((p) => !missingPrerequisites(done, p).length)
    .flatMap((p) => p.lessons)
    .filter((l) => !isComplete(done, l));

/** The lesson to resume: the last one visited if unfinished, else the next unfinished one. */
export function continueLesson(done: Done, recent: string[]): Lesson | undefined {
  const last = allLessons.find((l) => l.id === recent[0]);
  if (last && !isComplete(done, last)) return last;
  const after = last ? allLessons.indexOf(last) + 1 : 0;
  return (
    allLessons.slice(after).find((l) => !isComplete(done, l)) ??
    allLessons.find((l) => !isComplete(done, l))
  );
}

export const recommendations = (done: Done, skip?: string, count = 3) =>
  openLessons(done)
    .filter((l) => l.id !== skip && l.group !== MISSIONS)
    .slice(0, count);

/** Tasks passed whose quiz is still unanswered. */
export const pendingQuizzes = (done: Done) =>
  allLessons.filter((l) => l.quiz && done.has(l.id) && !done.has(`q:${l.id}`));

export type Daily = { day: string; id: string };

export const dayOf = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');

/** One open task per calendar day. The choice is saved so it does not change during the day. */
export function dailyChallenge(done: Done, date: Date, saved?: Daily): Daily {
  const day = dayOf(date);
  if (saved?.day === day && allLessons.some((l) => l.id === saved.id)) return saved;
  const open = openLessons(done);
  const pool = open.length ? open : allLessons;
  const seed = [...day].reduce((hash, c) => (hash * 31 + c.charCodeAt(0)) >>> 0, 7);
  return { day, id: pool[seed % pool.length].id };
}

/** Badges for finished phases. They record practice here; they are not certifications. */
const BADGES: [name: string, phase: string][] = [
  ['Terminal Explorer', '02'],
  ['Filesystem Navigator', '03'],
  ['User Administrator', '06'],
  ['Permission Master', '07'],
  ['Process Investigator', '08'],
  ['Service Manager', '09'],
  ['SSH Defender', '10'],
  ['Log Analyst', '11'],
  ['Networking Explorer', '12'],
];

export const badges = (done: Done) => [
  {
    name: 'First Command',
    how: 'Pass any lab task',
    earned: allLessons.some((l) => done.has(l.id)),
  },
  ...BADGES.map(([name, key]) => {
    const phase = phases.find((p) => p.key === key)!;
    return {
      name,
      how: `Finish Phase ${key}: ${phase.title}`,
      earned: stats(done, phase.lessons).percent === 100,
    };
  }),
];
