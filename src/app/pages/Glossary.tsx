import { useEffect, useState } from 'react';
import { GLOSSARY } from '../glossary';

const anchor = (term: string) => `term-${term.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

export function Glossary({ term }: { term?: string }) {
  const [filter, setFilter] = useState('');
  const needle = filter.trim().toLowerCase();
  const shown = GLOSSARY.filter(([t, meaning]) => `${t} ${meaning}`.toLowerCase().includes(needle));

  useEffect(() => {
    if (!term) return;
    requestAnimationFrame(() =>
      document.getElementById(anchor(term))?.scrollIntoView({ block: 'center' })
    );
  }, [term]);

  return (
    <div className="page narrow">
      <h1>Glossary</h1>
      <div className="filters">
        <label>
          Find
          <input
            type="search"
            aria-label="Find a term"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
        <span className="muted" role="status">
          {shown.length} terms
        </span>
      </div>
      <dl className="glossary">
        {shown.map(([t, meaning]) => (
          <div key={t} id={anchor(t)} className={t === term ? 'target' : undefined}>
            <dt>{t}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
