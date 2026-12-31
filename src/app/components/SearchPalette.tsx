import { useEffect, useRef, useState } from 'react';
import { search } from '../search';

export function SearchPalette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const hits = search(query);

  // Give the focus back to wherever it was when the palette closes.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus();
  }, []);

  useEffect(() => {
    list.current?.children[selected]?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  function open(href: string) {
    onClose();
    window.location.hash = href;
  }

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          autoFocus
          role="combobox"
          aria-label="Search lessons, commands and terms"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={hits[selected] ? `hit-${selected}` : undefined}
          placeholder="Search lessons, commands and terms…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Tab') e.preventDefault(); // focus stays in the dialog
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const step = e.key === 'ArrowDown' ? 1 : -1;
              setSelected((i) => (i + step + hits.length) % (hits.length || 1));
            }
            if (e.key === 'Enter' && hits[selected]) open(hits[selected].href);
          }}
        />
        <ul id="palette-results" role="listbox" ref={list}>
          {hits.map((hit, i) => (
            <li
              key={hit.kind + hit.title + hit.detail}
              id={`hit-${i}`}
              role="option"
              aria-selected={i === selected}
              onMouseMove={() => setSelected(i)}
              onClick={() => open(hit.href)}
            >
              <span className="hit-kind">{hit.kind}</span>
              <span className="hit-title">{hit.title}</span>
              <span className="hit-detail">{hit.detail}</span>
            </li>
          ))}
        </ul>
        {!hits.length && <p className="empty">Nothing matches “{query}”.</p>}
      </div>
    </div>
  );
}
