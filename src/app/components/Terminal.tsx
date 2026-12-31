import { useEffect, useRef, useState } from 'react';
import { applySuggestion, suggestions } from '../sessions';
import { MAX_TABS, type Lab } from '../useLab';
import { Editor } from './Editor';
import { Highlighted } from './Highlighted';
import { Pager } from './Pager';
import { VimEditor } from './VimEditor';

const QUICK = ['ls', 'ls -la', 'pwd', 'whoami', 'help'];

export function TerminalPanel({
  lab,
  full,
  onToggleFull,
}: {
  lab: Lab;
  full: boolean;
  onToggleFull: () => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const overlay = useRef<HTMLSpanElement>(null);
  const [copied, setCopied] = useState('');
  const { active } = lab;
  const hints = suggestions(lab.data.state, active.session, active.line);

  // Scroll only the terminal, never the page around it.
  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [active.log, active.id]);

  // Focus the command line after something was inserted into it from elsewhere.
  const { focusPending, focused } = lab;
  useEffect(() => {
    if (!focusPending) return;
    input.current?.focus();
    focused();
  }, [focusPending, focused]);

  const syncOverlay = () =>
    requestAnimationFrame(() => {
      if (overlay.current && input.current) overlay.current.scrollLeft = input.current.scrollLeft;
    });
  useEffect(() => {
    syncOverlay();
  }, [active.line]);

  async function copy() {
    const text = active.log.map((e) => (e.prompt ? `${e.prompt} ${e.text}` : e.text)).join('');
    try {
      await navigator.clipboard.writeText(text);
      setCopied('Copied');
    } catch {
      setCopied('Copy blocked');
    }
    setTimeout(() => setCopied(''), 1500);
  }

  function switchTab(step: number) {
    const i = lab.tabs.findIndex((t) => t.id === active.id);
    const next = lab.tabs[(i + step + lab.tabs.length) % lab.tabs.length];
    lab.selectTab(next.id);
    document.getElementById(`shell-tab-${next.id}`)?.focus();
  }

  if (lab.file) {
    const View = { nano: Editor, vi: VimEditor, view: Pager }[lab.file.mode ?? 'nano'];
    return <View key={lab.file.path} lab={lab} file={lab.file} />;
  }

  return (
    <div className="terminal-window">
      <div className="terminal-chrome">
        <div className="chrome-left">
          <div className="term-tabs" role="tablist" aria-label="Terminal tabs">
            {lab.tabs.map((t) => (
              <span key={t.id} className={`term-tab ${t.id === active.id ? 'selected' : ''}`}>
                <button
                  type="button"
                  role="tab"
                  id={`shell-tab-${t.id}`}
                  aria-selected={t.id === active.id}
                  tabIndex={t.id === active.id ? 0 : -1}
                  onClick={() => lab.selectTab(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') switchTab(-1);
                    if (e.key === 'ArrowRight') switchTab(1);
                  }}
                >
                  shell {t.id}
                </button>
                {t.id !== 1 && (
                  <button
                    type="button"
                    aria-label={`Close shell ${t.id}`}
                    onClick={() => lab.closeTab(t.id)}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          <button
            type="button"
            className="chrome-btn"
            aria-label="New terminal tab"
            disabled={lab.tabs.length >= MAX_TABS}
            onClick={lab.addTab}
          >
            +
          </button>
        </div>
        <div className="chrome-actions">
          <button type="button" className="chrome-btn" onClick={() => lab.execute('help')}>
            Help
          </button>
          <button type="button" className="chrome-btn" onClick={copy}>
            {copied || 'Copy'}
          </button>
          <button type="button" className="chrome-btn" onClick={lab.clear}>
            Clear
          </button>
          <button type="button" className="chrome-btn" aria-pressed={full} onClick={onToggleFull}>
            {full ? 'Exit full screen' : 'Full screen'}
          </button>
        </div>
      </div>

      <div
        ref={body}
        className="terminal-body mono"
        onClick={() => {
          // Leave a selection alone so that it can be copied.
          if (!window.getSelection()?.toString()) input.current?.focus();
        }}
      >
        <pre className="terminal-log" aria-live="polite">
          {active.log.map((entry, i) =>
            entry.kind === 'cmd' ? (
              <span key={i}>
                <span className="term-line-cmd">{entry.prompt} </span>
                <Highlighted line={entry.text} />
              </span>
            ) : (
              <span key={i} className={entry.kind === 'err' ? 'term-line-err' : undefined}>
                {entry.text}
              </span>
            )
          )}
        </pre>

        <label className="terminal-input-row">
          <span className="terminal-prompt">{lab.prompt}</span>
          <span className="input-wrap">
            <span ref={overlay} className="input-highlight" aria-hidden="true">
              <Highlighted line={active.line} />
            </span>
            <input
              ref={input}
              className="terminal-input"
              aria-label="Terminal command"
              value={active.line}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => lab.setLine(e.target.value)}
              onSelect={syncOverlay}
              onScroll={syncOverlay}
              onKeyDown={(e) => {
                if (e.key === 'Enter') lab.enter();
                // Shift+Tab, or Tab on an empty line, still moves focus away.
                if (e.key === 'Tab' && active.line && !e.shiftKey) {
                  e.preventDefault();
                  lab.complete();
                }
                if (e.ctrlKey && e.key === 'l') {
                  e.preventDefault();
                  lab.clear();
                }
                if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  lab.recall(e.key === 'ArrowUp' ? -1 : 1);
                }
              }}
            />
          </span>
        </label>
      </div>

      <div className="terminal-footer">
        <div className="quick-cmds" aria-label={hints.length ? 'Suggestions' : 'Quick commands'}>
          {hints.length
            ? hints.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="quick-cmd suggestion mono"
                  onClick={() => lab.insert(applySuggestion(active.line, name))}
                >
                  {name}
                </button>
              ))
            : QUICK.map((command) => (
                <button
                  key={command}
                  type="button"
                  className="quick-cmd mono"
                  onClick={() => lab.execute(command)}
                >
                  {command}
                </button>
              ))}
        </div>
        <span className="kbd-hint">Tab: complete · ↑↓: history · Ctrl+K: search</span>
      </div>
    </div>
  );
}
