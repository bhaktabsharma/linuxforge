import { href, type Route } from '../router';
import type { stats } from '../progress';
import { ProgressBar } from './ProgressBar';

type Props = {
  route: Route;
  lessonHref: string;
  progress: ReturnType<typeof stats>;
  theme: 'dark' | 'light';
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onToggleTheme: () => void;
  onSearch: () => void;
  onReset: () => void;
};

export function TopBar(props: Props) {
  const { route, progress, theme } = props;
  const links: [label: string, to: string, active: boolean][] = [
    ['Dashboard', href({ page: 'dashboard' }), route.page === 'dashboard'],
    ['Roadmap', href({ page: 'roadmap' }), route.page === 'roadmap'],
    ['Lessons', props.lessonHref, route.page === 'lesson'],
    ['Commands', href({ page: 'commands' }), route.page === 'commands'],
    ['Glossary', href({ page: 'glossary' }), route.page === 'glossary'],
    ['Terminal', href({ page: 'terminal' }), route.page === 'terminal'],
  ];
  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <header className="topbar">
      <div className="topbar-left">
        {route.page === 'lesson' && (
          <button
            type="button"
            className="btn-icon"
            aria-label={props.sidebarOpen ? 'Hide lesson list' : 'Show lesson list'}
            aria-expanded={props.sidebarOpen}
            onClick={props.onToggleSidebar}
          >
            ☰
          </button>
        )}
        <a className="brand" href={href({ page: 'home' })}>
          <svg className="brand-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <rect width="64" height="64" rx="14" fill="#141719" />
            <path
              d="M18 22L30 32L18 42"
              stroke="#22c55e"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M34 42H46" stroke="#86efac" strokeWidth="4.5" strokeLinecap="round" />
          </svg>
          <span className="brand-name">LinuxForge</span>
        </a>
      </div>

      <nav className="main-nav" aria-label="Main">
        {links.map(([label, to, active]) => (
          <a key={label} href={to} aria-current={active ? 'page' : undefined}>
            {label}
          </a>
        ))}
      </nav>

      <div className="topbar-actions">
        <div className="topbar-center">
          <div className="progress-meta">
            <span>
              {progress.complete} of {progress.total} complete
            </span>
          </div>
          <ProgressBar percent={progress.percent} label="Course progress" />
        </div>
        <button type="button" className="btn-ghost" onClick={props.onSearch}>
          Search <kbd>Ctrl K</kbd>
        </button>
        <button
          type="button"
          className="btn-icon"
          aria-label={`Switch to ${nextTheme} theme`}
          title={`Switch to ${nextTheme} theme`}
          onClick={props.onToggleTheme}
        >
          {theme === 'dark' ? '☀' : '☾'}
        </button>
        {(route.page === 'lesson' || route.page === 'terminal') && (
          <button type="button" className="btn-ghost" onClick={props.onReset}>
            Reset lab
          </button>
        )}
      </div>
    </header>
  );
}
