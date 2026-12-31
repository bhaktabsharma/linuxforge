// The Ctrl+K search over pages, lessons, commands and glossary terms.
import { registry } from '../engine';
import { allLessons } from '../lessons';
import { GLOSSARY } from './glossary';
import { href } from './router';

export type Hit = {
  kind: 'Page' | 'Lesson' | 'Command' | 'Term';
  title: string;
  detail: string;
  href: string;
};

const PAGES: Hit[] = (
  [
    ['Dashboard', 'Progress and what to do next', { page: 'dashboard' }],
    ['Roadmap', 'All phases and lessons', { page: 'roadmap' }],
    ['Terminal', 'Free practice', { page: 'terminal' }],
    ['Command library', 'Every supported command', { page: 'commands' }],
    ['Glossary', 'Linux terms explained', { page: 'glossary' }],
  ] as const
).map(([title, detail, route]) => ({ kind: 'Page', title, detail, href: href(route) }));

const index = (): Hit[] => [
  ...PAGES,
  ...allLessons.map((l) => ({
    kind: 'Lesson' as const,
    title: l.title,
    detail: l.group,
    href: href({ page: 'lesson', id: l.id }),
  })),
  ...[...registry.values()].map((c) => ({
    kind: 'Command' as const,
    title: c.name,
    detail: c.description,
    href: href({ page: 'commands', name: c.name }),
  })),
  ...GLOSSARY.map(([term, meaning]) => ({
    kind: 'Term' as const,
    title: term,
    detail: meaning,
    href: href({ page: 'glossary', term }),
  })),
];

let cached: Hit[] | undefined;

export function search(query: string, limit = 12): Hit[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return PAGES;
  cached ??= index();
  const score = (hit: Hit) => {
    const title = hit.title.toLowerCase();
    if (title === needle) return 0;
    if (title.startsWith(needle)) return 1;
    if (title.includes(needle)) return 2;
    return hit.detail.toLowerCase().includes(needle) ? 3 : -1;
  };
  return cached
    .map((hit) => ({ hit, rank: score(hit) }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ hit }) => hit);
}
