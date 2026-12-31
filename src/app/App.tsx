import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { findLesson } from './course';
import { stats } from './progress';
import { href, useRoute, type Route } from './router';
import { useLab } from './useLab';
import { SearchPalette } from './components/SearchPalette';
import { Sidebar } from './components/Sidebar';
import { TerminalPanel } from './components/Terminal';
import { TopBar } from './components/TopBar';
import { Commands } from './pages/Commands';
import { Dashboard } from './pages/Dashboard';
import { Glossary } from './pages/Glossary';
import { Home } from './pages/Home';
import { LessonPage } from './pages/LessonPage';
import { Roadmap } from './pages/Roadmap';

const THEME_KEY = 'linuxforge-theme';
const MIN_TERMINAL = 360;
const maxTerminal = () => Math.max(MIN_TERMINAL, Math.round(window.innerWidth * 0.65));

type Theme = 'dark' | 'light';

function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // storage is blocked
  }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function pageTitle(route: Route) {
  if (route.page === 'lesson') return findLesson(route.id)?.title ?? 'Page not found';
  const titles = {
    home: 'Learn Linux security',
    dashboard: 'Dashboard',
    roadmap: 'Roadmap',
    terminal: 'Terminal',
    commands: 'Command library',
    glossary: 'Glossary',
  };
  return titles[route.page];
}

export function App() {
  const lab = useLab();
  const route = useRoute();
  const [theme, setTheme] = useState(loadTheme);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 760);
  const [searching, setSearching] = useState(false);
  const [full, setFull] = useState(false);
  const [width, setWidth] = useState<number>();
  const main = useRef<HTMLElement>(null);
  const pane = useRef<HTMLElement>(null);

  const lesson = route.page === 'lesson' ? findLesson(route.id) : undefined;
  const lastLesson = findLesson(lab.data.recent[0] ?? '') ?? findLesson('p00-linux')!;
  const pageKey = `${route.page}/${lesson?.id ?? ''}`;
  const hasTerminal = Boolean(lesson) || route.page === 'terminal';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // storage is blocked
    }
  }, [theme]);

  // A returning learner who opens the site without a page lands on the dashboard.
  useEffect(() => {
    if (!window.location.hash && lab.data.done.length)
      window.location.replace(href({ page: 'dashboard' }));
    // Only on arrival, so later progress must not run this again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new page leaves full screen, and on a phone closes the lesson list.
  const [shownPage, setShownPage] = useState(pageKey);
  if (shownPage !== pageKey) {
    setShownPage(pageKey);
    setFull(false);
    if (window.innerWidth <= 760) setSidebarOpen(false);
  }

  useEffect(() => {
    document.title = `${pageTitle(route)} · LinuxForge`;
  });

  const { visit } = lab;
  useEffect(() => {
    if (lesson) visit(lesson.id);
  }, [lesson, visit]);

  const arrived = useRef(pageKey);
  useEffect(() => {
    if (arrived.current === pageKey) return;
    arrived.current = '';
    window.scrollTo(0, 0);
    // Announce the new page to keyboard and screen reader users.
    if (!document.activeElement?.matches('input, textarea, select'))
      main.current?.focus({ preventScroll: true });
  }, [pageKey]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearching((open) => !open);
      } else if (e.key === 'Escape') setFull(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const clamp = (value: number) => Math.min(maxTerminal(), Math.max(MIN_TERMINAL, value));
  const paneWidth = () => width ?? pane.current?.offsetWidth ?? MIN_TERMINAL;

  function drag(e: PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      setWidth(clamp(window.innerWidth - e.clientX));
  }

  const terminal = (
    <section
      ref={pane}
      className={`terminal-pane ${full ? 'full' : ''}`}
      aria-label="Interactive terminal"
    >
      <TerminalPanel lab={lab} full={full} onToggleFull={() => setFull((f) => !f)} />
    </section>
  );

  function content() {
    if (route.page === 'lesson') {
      if (!lesson) return null;
      return (
        <div
          className={`workspace ${sidebarOpen ? '' : 'sidebar-collapsed'}`}
          style={width ? ({ '--term-w': `${width}px` } as CSSProperties) : undefined}
        >
          {sidebarOpen && <Sidebar current={lesson.id} done={lab.done} />}
          <main ref={main} id="main" className="lesson-pane" tabIndex={-1}>
            <LessonPage key={lesson.id} lesson={lesson} lab={lab} />
          </main>
          <div
            className="resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Terminal width"
            aria-valuemin={MIN_TERMINAL}
            aria-valuemax={maxTerminal()}
            aria-valuenow={width ?? Math.round(window.innerWidth * 0.4)}
            aria-valuetext={width ? `${width} pixels` : 'Default width'}
            tabIndex={0}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={drag}
            onDoubleClick={() => setWidth(undefined)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
              e.preventDefault();
              setWidth(clamp(paneWidth() + (e.key === 'ArrowLeft' ? 32 : -32)));
            }}
          />
          {terminal}
        </div>
      );
    }
    if (route.page === 'terminal')
      return (
        <main ref={main} id="main" className="terminal-page" tabIndex={-1}>
          <h1 className="sr-only">Terminal</h1>
          {terminal}
        </main>
      );
    return (
      <main ref={main} id="main" tabIndex={-1}>
        {route.page === 'home' && <Home started={lab.done.size > 0} />}
        {route.page === 'dashboard' && <Dashboard lab={lab} />}
        {route.page === 'roadmap' && <Roadmap done={lab.done} recent={lab.data.recent} />}
        {route.page === 'commands' && (
          <Commands key={route.name ?? ''} name={route.name} onTry={lab.insert} />
        )}
        {route.page === 'glossary' && <Glossary key={route.term ?? ''} term={route.term} />}
      </main>
    );
  }

  const missing = route.page === 'lesson' && !lesson;

  return (
    <div className={`app-shell ${full && hasTerminal ? 'has-full' : ''}`}>
      <button type="button" className="skip-link" onClick={() => main.current?.focus()}>
        Skip to content
      </button>
      <TopBar
        route={route}
        lessonHref={href({ page: 'lesson', id: (lesson ?? lastLesson).id })}
        progress={stats(lab.done)}
        theme={theme}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onSearch={() => setSearching(true)}
        onReset={lab.reset}
      />
      {missing ? (
        <main ref={main} id="main" className="page" tabIndex={-1}>
          <h1>Page not found</h1>
          <p>
            There is no lesson at this address.{' '}
            <a href={href({ page: 'roadmap' })}>Open the roadmap</a>.
          </p>
        </main>
      ) : (
        content()
      )}
      {searching && <SearchPalette onClose={() => setSearching(false)} />}
    </div>
  );
}
