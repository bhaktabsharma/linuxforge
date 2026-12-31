import { useState } from 'react';
import { phases } from '../course';
import { isComplete, stats, type Done } from '../progress';
import { href } from '../router';

export function Sidebar({ current, done }: { current: string; done: Done }) {
  const [filter, setFilter] = useState('');
  const needle = filter.trim().toLowerCase();

  return (
    <aside className="sidebar" aria-label="Curriculum navigation">
      <div className="sidebar-search">
        <input
          type="search"
          aria-label="Filter lessons"
          placeholder="Filter lessons or commands..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      {phases.map((phase) => {
        const matches = phase.lessons.filter((l) =>
          [l.title, l.group, ...(l.commands ?? [])].some((t) => t.toLowerCase().includes(needle))
        );
        if (!matches.length) return null;
        const { complete, total } = stats(done, phase.lessons);
        const here = phase.lessons.some((l) => l.id === current);
        return (
          <details
            key={`${phase.key}-${here}`}
            className="phase-group"
            open={needle ? true : here || undefined}
          >
            <summary className="phase-summary">
              <span className="phase-title">{phase.group}</span>
              <span className={`phase-count ${complete === total ? 'all-done' : ''}`}>
                {complete}/{total}
              </span>
            </summary>
            <nav className="phase-nav" aria-label={phase.group}>
              {matches.map((lesson) => (
                <a
                  key={lesson.id}
                  className="lesson-btn"
                  href={href({ page: 'lesson', id: lesson.id })}
                  aria-current={lesson.id === current ? 'page' : undefined}
                >
                  <span className="lesson-btn-label">{lesson.title}</span>
                  {isComplete(done, lesson) && (
                    <span className="lesson-check" aria-label="Completed">
                      ✓
                    </span>
                  )}
                </a>
              ))}
            </nav>
          </details>
        );
      })}
    </aside>
  );
}
