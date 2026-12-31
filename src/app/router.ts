// Hash routing: every page has a URL that survives a refresh on a static host.
import { useEffect, useState } from 'react';

export type Route =
  | { page: 'home' | 'dashboard' | 'roadmap' | 'terminal' }
  | { page: 'lesson'; id: string }
  | { page: 'commands'; name?: string }
  | { page: 'glossary'; term?: string };

export function parseRoute(hash: string): Route {
  const [page, ...rest] = hash.replace(/^#\/?/, '').split('/');
  let arg: string | undefined;
  try {
    arg = rest.length ? decodeURIComponent(rest.join('/')) : undefined;
  } catch {
    arg = undefined; // a mistyped escape such as %zz
  }
  if (page === 'dashboard' || page === 'roadmap' || page === 'terminal') return { page };
  if (page === 'lesson' && arg) return { page, id: arg };
  if (page === 'commands') return { page, name: arg };
  if (page === 'glossary') return { page, term: arg };
  return { page: 'home' };
}

export function href(route: Route) {
  if (route.page === 'home') return '#/';
  const arg = 'id' in route ? route.id : 'name' in route ? route.name : undefined;
  const value = 'term' in route ? route.term : arg;
  return `#/${route.page}${value ? `/${encodeURIComponent(value)}` : ''}`;
}

export const go = (route: Route) => {
  window.location.hash = href(route);
};

export function useRoute() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return parseRoute(hash);
}
