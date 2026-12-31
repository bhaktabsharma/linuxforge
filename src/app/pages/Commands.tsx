import { useEffect, useState } from 'react';
import { registry } from '../../engine';
import type { Safety } from '../../docs';
import { findLesson } from '../course';
import { go, href } from '../router';
import { Chip } from '../components/Chip';

const SAFETY: Record<Safety, string> = {
  read: 'Read only',
  change: 'Changes things',
  destructive: 'Can destroy data',
};

export function Commands({ name, onTry }: { name?: string; onTry: (line: string) => void }) {
  const [filter, setFilter] = useState('');
  const [safety, setSafety] = useState<Safety | ''>('');
  const needle = filter.trim().toLowerCase();
  const shown = [...registry.values()]
    .filter(
      (c) =>
        (!safety || c.safety === safety) &&
        `${c.name} ${c.description} ${c.syntax}`.toLowerCase().includes(needle)
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  // Bring the linked command into view. App remounts this page for each link.
  useEffect(() => {
    if (!name) return;
    requestAnimationFrame(() =>
      document.getElementById(`cmd-${name}`)?.scrollIntoView({ block: 'start' })
    );
  }, [name]);

  return (
    <div className="page">
      <h1>Command library</h1>
      <p className="muted">
        Every command the simulator supports. Only the options listed here work; real Linux has many
        more.
      </p>
      <div className="filters">
        <label>
          Find
          <input
            type="search"
            aria-label="Find a command"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
        <label>
          Safety
          <select value={safety} onChange={(e) => setSafety(e.target.value as Safety | '')}>
            <option value="">Any</option>
            {Object.entries(SAFETY).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <span className="muted" role="status">
          {shown.length} commands
        </span>
      </div>

      <ul className="command-library">
        {shown.map((c) => {
          const lesson = findLesson(c.lesson);
          return (
            <li key={c.name} id={`cmd-${c.name}`}>
              <details className={name === c.name ? 'card target' : 'card'} open={name === c.name}>
                <summary>
                  <code>{c.name}</code>
                  <span>{c.description}</span>
                  <Chip tone={c.safety}>{SAFETY[c.safety]}</Chip>
                </summary>
                <p>
                  <strong>Usage:</strong> <code>{c.syntax}</code>
                </p>
                {c.options && (
                  <dl className="option-list">
                    {Object.entries(c.options).map(([flag, meaning]) => (
                      <div key={flag}>
                        <dt>
                          <code>{flag}</code>
                        </dt>
                        <dd>{meaning}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <p>
                  <strong>Examples</strong>
                </p>
                <ul className="commands-list">
                  {c.examples.map((example) => (
                    <li key={example} className="command-row">
                      <code className="command-syntax">{example}</code>
                      <button
                        type="button"
                        className="insert-btn"
                        onClick={() => {
                          onTry(example);
                          go({ page: 'terminal' });
                        }}
                      >
                        Try
                      </button>
                    </li>
                  ))}
                </ul>
                {lesson && (
                  <p>
                    Taught in <a href={href({ page: 'lesson', id: lesson.id })}>{lesson.title}</a>
                  </p>
                )}
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
