import { useEffect, useRef } from 'react';
import type { Lab, OpenFile } from '../useLab';

/** less and more: read a long text one screen at a time, and q to leave. */
export function Pager({ lab, file }: { lab: Lab; file: OpenFile }) {
  const body = useRef<HTMLPreElement>(null);
  useEffect(() => body.current?.focus(), []);

  const page = (direction: 1 | -1) =>
    body.current?.scrollBy({ top: direction * body.current.clientHeight * 0.9 });

  return (
    <div className="terminal-window">
      <div className="terminal-chrome">
        <div className="chrome-left">
          <span className="chrome-title mono">Viewing {file.path}</span>
        </div>
        <span className="kbd-hint">Space: next page · b: back · q: quit</span>
      </div>
      <div className="editor-body">
        <pre
          ref={body}
          className="pager-body mono"
          tabIndex={0}
          aria-label="File viewer"
          onKeyDown={(e) => {
            if (e.ctrlKey || e.metaKey) return;
            if (e.key === 'q') {
              e.preventDefault();
              lab.closeFile(true);
            } else if (e.key === ' ' || e.key === 'b') {
              e.preventDefault();
              page(e.key === 'b' ? -1 : 1);
            }
          }}
        >
          {file.text || '(END)'}
        </pre>
        <div className="editor-actions">
          <div className="editor-btns">
            <button type="button" onClick={() => page(-1)}>
              Page up
            </button>
            <button type="button" onClick={() => page(1)}>
              Page down
            </button>
            <button type="button" onClick={() => lab.closeFile(true)}>
              Quit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
