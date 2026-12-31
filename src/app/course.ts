// How the course is organised: phases, their level, career tracks and prerequisites.
import { allLessons, type Lesson } from '../lessons';

export type Level = 'beginner' | 'intermediate';
export type Track = 'foundations' | 'sysadmin' | 'security' | 'dfir';

export const TRACKS: Record<Track, string> = {
  foundations: 'Linux foundations',
  sysadmin: 'System administration',
  security: 'Security operations',
  dfir: 'Digital forensics',
};

export const MISSIONS = 'Practice missions';

type Meta = { level: Level; tracks: Track[]; requires: string[] };
const EVERY: Track[] = ['foundations', 'sysadmin', 'security', 'dfir'];
const OPS: Track[] = ['sysadmin', 'security'];

/** Keyed by the phase number at the start of each lesson group name. */
const META: Record<string, Meta> = {
  '00': { level: 'beginner', tracks: EVERY, requires: [] },
  '01': { level: 'beginner', tracks: EVERY, requires: ['00'] },
  '02': { level: 'beginner', tracks: EVERY, requires: ['01'] },
  '03': { level: 'beginner', tracks: EVERY, requires: ['02'] },
  '04': { level: 'beginner', tracks: EVERY, requires: ['02'] },
  '05': { level: 'beginner', tracks: EVERY, requires: ['03'] },
  '06': { level: 'intermediate', tracks: OPS, requires: ['05'] },
  '07': { level: 'intermediate', tracks: [...OPS, 'dfir'], requires: ['06'] },
  '08': { level: 'intermediate', tracks: [...OPS, 'dfir'], requires: ['05'] },
  '09': { level: 'intermediate', tracks: OPS, requires: ['07', '08'] },
  '10': { level: 'intermediate', tracks: OPS, requires: ['07'] },
  '11': { level: 'intermediate', tracks: [...OPS, 'dfir'], requires: ['05', '09'] },
  '12': { level: 'intermediate', tracks: OPS, requires: ['09'] },
  '13': { level: 'intermediate', tracks: ['sysadmin', 'dfir'], requires: ['07', '10'] },
  '14': { level: 'intermediate', tracks: ['sysadmin'], requires: ['09'] },
};

export type Phase = Meta & { key: string; title: string; group: string; lessons: Lesson[] };

const phaseKey = (group: string) => /^Phase (\d\d)/.exec(group)?.[1] ?? 'missions';

export const phases: Phase[] = [...new Set(allLessons.map((l) => l.group))].map((group) => {
  const key = phaseKey(group);
  const meta = META[key] ?? { level: 'beginner' as const, tracks: EVERY, requires: ['05'] };
  const name = group.replace(/^Phase \d\d: /, '');
  return {
    ...meta,
    key,
    group,
    title: name.charAt(0).toUpperCase() + name.slice(1),
    lessons: allLessons.filter((l) => l.group === group),
  };
});

export const phaseOf = (lesson: Lesson) => phases.find((p) => p.group === lesson.group)!;
export const findLesson = (id: string) => allLessons.find((l) => l.id === id);

/** A rough study time: reading at 180 words a minute, plus three minutes of practice. */
export function minutes(lesson: Lesson) {
  const words = [...lesson.text, lesson.task, ...(lesson.commands ?? []), lesson.quiz?.q ?? '']
    .join(' ')
    .split(/\s+/).length;
  return Math.ceil(words / 180) + 3;
}

export const phaseMinutes = (phase: Phase) => phase.lessons.reduce((n, l) => n + minutes(l), 0);
