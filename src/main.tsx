import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { initial, run, get, complete as tab, relink, upgrade, save, type State } from './engine';
import { missions } from './missions';
import { lessons, type Lesson } from './curriculum';
import { phase01 } from './phase01';
import { phase02 } from './phase02';
import { phase03 } from './phase03';
import { phase04_05 } from './phase04-05';
import { phase05 } from './phase05';
import { phase06 } from './phase06';
import { phase07 } from './phase07';
import { phase08 } from './phase08';
import { phase09 } from './phase09';
import { phase10 } from './phase10';
import { phase11 } from './phase11';
import { phase12 } from './phase12';
import { phase13 } from './phase13';
import { phase14 } from './phase14';
import './style.css';

const items: Lesson[] = [
  ...lessons,
  ...phase01,
  ...phase02,
  ...phase03,
  ...phase04_05,
  ...phase05,
  ...phase06,
  ...phase07,
  ...phase08,
  ...phase09,
  ...phase10,
  ...phase11,
  ...phase12,
  ...phase13,
  ...phase14,
  ...missions.map((m) => ({ ...m, group: 'Practice missions', text: [m.learn] })),
];

const groups = [...new Set(items.map((x) => x.group))];
const KEY = 'linuxforge-v1';
const THEME_KEY = 'linuxforge-theme';

function load(): { state: State; done: string[] } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY)!);
    if (Array.isArray(v.done)) {
      relink(v.state);
      get(v.state, v.state.cwd);
      v.state.vars ??= initial().vars;
      v.state.history ??= [];
      v.state.status ??= 0;
      upgrade(v.state);
      return v;
    }
  } catch {
    // ignore corrupted storage
  }
  return { state: initial(), done: [] };
}

function loadTheme(): 'dark' | 'light' {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'light' || t === 'dark') return t;
  } catch {
    // ignore
  }
  return 'dark';
}

function PermCalc({ onInsert }: { onInsert: (cmd: string) => void }) {
  const [m, setM] = useState(0o640);
  const octal = m.toString(8).padStart(3, '0');
  const symbolic = Array.from({ length: 9 }, (_, k) => (m & (256 >> k) ? 'rwx'[k % 3] : '-')).join(
    ''
  );

  return (
    <fieldset className="perm-card">
      <legend className="card-label" style={{ width: '100%' }}>
        <span>Interactive Permission Calculator</span>
        <span className="mono">{symbolic}</span>
      </legend>
      <div className="perm-grid">
        {['owner', 'group', 'others'].map((w, i) => (
          <div key={w} className="perm-col">
            <span className="perm-col-title">{w}</span>
            <div className="perm-checks">
              {['r', 'w', 'x'].map((c, j) => {
                const bit = (4 >> j) << (6 - 3 * i);
                return (
                  <label key={c} className="perm-check">
                    <input
                      type="checkbox"
                      aria-label={`${w} ${c}`}
                      checked={!!(m & bit)}
                      onChange={() => setM(m ^ bit)}
                    />
                    <span className="mono">{c}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="perm-output">
        <output className="mono">
          chmod {octal} &nbsp;({symbolic})
        </output>
        <button type="button" className="insert-btn" onClick={() => onInsert(`chmod ${octal} `)}>
          Insert
        </button>
      </div>
    </fieldset>
  );
}

function parseCommandEntry(raw: string): { cmd: string; desc: string } {
  const idx = raw.indexOf(':');
  if (idx === -1) return { cmd: raw, desc: '' };
  return {
    cmd: raw.slice(0, idx).trim(),
    desc: raw.slice(idx + 1).trim(),
  };
}

function App() {
  const [data, setData] = useState(load);
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [line, setLine] = useState('');
  const [log, setLog] = useState(
    'Simulated Linux terminal. Type help to see supported commands.\n'
  );
  const [hist, setHist] = useState<string[]>([]);
  const [pos, setPos] = useState(0);
  const [theme, setTheme] = useState<'dark' | 'light'>(loadTheme);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [ed, setEd] = useState<{
    path: string;
    root: boolean;
    text: string;
    saved: string;
    msg: string;
  } | null>(null);

  const end = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const m = items[at];
  const pick = picks[m.id];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }, [data]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [log]);

  const complete = (x: Lesson) =>
    data.done.includes(x.id) && (!x.quiz || data.done.includes('q:' + x.id));
  const completedCount = useMemo(() => items.filter(complete).length, [data.done]);
  const progressPct = Math.round((completedCount / items.length) * 100);

  const add = (ids: string[]) =>
    setData((d) => ({ ...d, done: [...new Set([...d.done, ...ids])] }));
  const prompt = `student@forge:/${data.state.cwd.join('/')}$`;
  const WARN = 'Unsaved changes. Press Close again to discard them.';

  function insertIntoTerminal(text: string) {
    setLine(text);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function runCommand(cmdText: string) {
    const trimmed = cmdText;
    if (trimmed === 'clear') {
      setLog('');
    } else {
      const r = run(data.state, trimmed);
      const { edit, ...state } = r.state;
      setData((d) => ({ ...d, state }));
      if (edit) {
        let text = '';
        try {
          text = get(state, edit.path).data;
        } catch {
          // new file
        }
        setEd({ ...edit, text, saved: text, msg: '' });
      }
      add(items.filter((x) => x.check(state)).map((x) => x.id));
      setLog((prev) => prev + `${prompt} ${trimmed}\n${r.output}`);
    }
  }

  function saveFile() {
    if (!ed) return;
    const text = ed.text && !ed.text.endsWith('\n') ? ed.text + '\n' : ed.text;
    const r = save(data.state, ed.path, text, ed.root);
    if (r.error) {
      setEd({ ...ed, msg: 'Not saved: ' + r.error });
      return;
    }
    setData((d) => ({ ...d, state: r.state }));
    add(items.filter((x) => x.check(r.state)).map((x) => x.id));
    setEd({ ...ed, text, saved: text, msg: 'Saved.' });
  }

  function enter() {
    runCommand(line);
    const h = line ? [...hist, line] : hist;
    setHist(h);
    setPos(h.length);
    setLine('');
  }

  const normalizedSearch = search.trim().toLowerCase();
  const filteredGroups = useMemo(() => {
    if (!normalizedSearch) return groups;
    return groups.filter((g) =>
      items.some(
        (x) =>
          x.group === g &&
          (x.title.toLowerCase().includes(normalizedSearch) ||
            x.group.toLowerCase().includes(normalizedSearch) ||
            (x.commands?.some((c) => c.toLowerCase().includes(normalizedSearch)) ?? false))
      )
    );
  }, [normalizedSearch]);

  const isTaskDone = data.done.includes(m.id);
  const isLessonComplete = complete(m);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="sidebar-toggle"
            aria-label={sidebarOpen ? 'Hide curriculum sidebar' : 'Show curriculum sidebar'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((v) => !v)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
            </svg>
          </button>

          <div className="brand">
            <svg className="brand-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <rect width="64" height="64" rx="14" fill="#0d151e" />
              <rect x="2" y="2" width="60" height="60" rx="12" stroke="#1e2d3d" strokeWidth="2" />
              <path
                d="M18 22L30 32L18 42"
                stroke="#10b981"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M34 42H46" stroke="#38bdf8" strokeWidth="4.5" strokeLinecap="round" />
            </svg>
            <div className="brand-text">
              <span className="brand-name">LinuxForge</span>
              <span className="brand-sub">Interactive Shell &amp; RHEL Lab</span>
            </div>
          </div>
        </div>

        <div className="topbar-center" aria-label="Course progress">
          <div className="progress-wrap">
            <div className="progress-meta">
              <span>
                {completedCount} of {items.length} complete
              </span>
              <span className="progress-pct">{progressPct}%</span>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn-icon"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? (
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setEd(null);
              setData((d) => ({ ...d, state: initial() }));
              setLog('Lab files reset. Progress kept.\n');
            }}
          >
            Reset lab files
          </button>
        </div>
      </header>

      <div className={`workspace ${sidebarOpen ? '' : 'sidebar-collapsed'}`}>
        {sidebarOpen && (
          <aside className="sidebar" aria-label="Curriculum navigation">
            <div className="sidebar-search">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                aria-label="Filter lessons"
                placeholder="Filter lessons or commands..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {filteredGroups.map((g) => {
              const groupLessons = items
                .map((x, i) => ({ x, i }))
                .filter(
                  ({ x }) =>
                    x.group === g &&
                    (!normalizedSearch ||
                      x.title.toLowerCase().includes(normalizedSearch) ||
                      x.group.toLowerCase().includes(normalizedSearch) ||
                      (x.commands?.some((c) => c.toLowerCase().includes(normalizedSearch)) ??
                        false))
                );
              const groupDone = items.filter((x) => x.group === g && complete(x)).length;
              const groupTotal = items.filter((x) => x.group === g).length;

              return (
                <details
                  key={g}
                  className="phase-group"
                  open={normalizedSearch ? true : m.group === g}
                >
                  <summary className="phase-summary">
                    <span className="phase-title">{g}</span>
                    <span className={`phase-count ${groupDone === groupTotal ? 'all-done' : ''}`}>
                      {groupDone}/{groupTotal}
                    </span>
                  </summary>
                  <nav className="phase-nav" aria-label={g}>
                    {groupLessons.map(({ x, i }) => (
                      <button
                        key={x.id}
                        type="button"
                        className="lesson-btn"
                        aria-pressed={i === at}
                        onClick={() => setAt(i)}
                      >
                        <span className="lesson-btn-label">{x.title}</span>
                        {complete(x) && (
                          <span className="lesson-check" aria-label="Completed">
                            ✓
                          </span>
                        )}
                      </button>
                    ))}
                  </nav>
                </details>
              );
            })}
          </aside>
        )}

        <main className="lesson-pane">
          <div className="lesson-topbar">
            <span className="phase-badge">{m.group}</span>
            <div className="lesson-nav-arrows">
              <button
                type="button"
                className="nav-arrow-btn"
                disabled={at === 0}
                onClick={() => setAt((i) => Math.max(0, i - 1))}
              >
                ← Prev
              </button>
              <button
                type="button"
                className="nav-arrow-btn"
                disabled={at === items.length - 1}
                onClick={() => setAt((i) => Math.min(items.length - 1, i + 1))}
              >
                Next →
              </button>
            </div>
          </div>

          <div className="lesson-header">
            <h1>{m.title}</h1>
            <span className={`status-pill ${isLessonComplete ? 'done' : 'pending'}`}>
              {isLessonComplete ? '✓ Completed' : `Lesson ${at + 1} of ${items.length}`}
            </span>
          </div>

          <div className="lesson-body">
            {m.text.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>

          {m.diagram && (
            <div className="diagram-card">
              <div className="card-label">
                <span>Architecture &amp; Flow</span>
              </div>
              <pre className="diagram-pre mono">{m.diagram}</pre>
            </div>
          )}

          {m.calc && <PermCalc onInsert={insertIntoTerminal} />}

          {m.commands && m.commands.length > 0 && (
            <div className="commands-card">
              <div className="card-label">
                <span>Key Commands</span>
              </div>
              <ul className="commands-list">
                {m.commands.map((raw) => {
                  const { cmd, desc } = parseCommandEntry(raw);
                  return (
                    <li key={raw} className="command-row">
                      <div className="command-info">
                        <code className="command-syntax">{cmd}</code>
                        {desc && <span className="command-desc">{desc}</span>}
                      </div>
                      <button
                        type="button"
                        className="insert-btn"
                        title="Insert into terminal"
                        onClick={() => insertIntoTerminal(cmd.split(' ')[0] + ' ')}
                      >
                        Insert
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="task-card">
            <div className="task-header">
              <span className="task-label">Lab Objective</span>
              {isTaskDone && (
                <span className="status-pill done" role="status">
                  ✓ Task done
                </span>
              )}
            </div>
            <p className="task-text">{m.task}</p>
            <details key={m.id} className="hint-details">
              <summary className="hint-summary">Show hint</summary>
              <div className="hint-box">
                <code className="hint-code">{m.hint}</code>
                <button
                  type="button"
                  className="insert-btn"
                  onClick={() => insertIntoTerminal(m.hint)}
                >
                  Try
                </button>
              </div>
            </details>
          </div>

          {m.quiz && (
            <fieldset className="quiz-card">
              <legend className="card-label" style={{ width: '100%', marginBottom: '0.25rem' }}>
                <span>Knowledge Check</span>
              </legend>
              <div className="quiz-question">{m.quiz.q}</div>
              <div className="quiz-options">
                {m.quiz.options.map((o, i) => {
                  const isPicked = pick === i;
                  const isCorrect = i === m.quiz!.answer;
                  let cls = 'quiz-option';
                  if (isPicked) cls += isCorrect ? ' correct' : ' wrong';
                  return (
                    <button
                      key={o}
                      type="button"
                      className={cls}
                      onClick={() => {
                        setPicks({ ...picks, [m.id]: i });
                        if (isCorrect) add(['q:' + m.id]);
                      }}
                    >
                      <span className="quiz-option-key">{String.fromCharCode(65 + i)}</span>
                      <span>{o}</span>
                    </button>
                  );
                })}
              </div>
              {pick !== undefined && (
                <p
                  className={`quiz-feedback ${pick === m.quiz.answer ? 'correct' : 'wrong'}`}
                  role="status"
                >
                  {pick === m.quiz.answer
                    ? 'Correct. ' + m.quiz.why
                    : 'Not quite. Reread the lesson and try again.'}
                </p>
              )}
            </fieldset>
          )}
        </main>

        <section className="terminal-pane" aria-label="Interactive terminal">
          {ed ? (
            <div className="terminal-window">
              <div className="terminal-chrome">
                <div className="chrome-left">
                  <div className="window-dots" aria-hidden="true">
                    <span className="window-dot dot-red" />
                    <span className="window-dot dot-amber" />
                    <span className="window-dot dot-green" />
                  </div>
                  <span className="chrome-title mono">Editing {ed.path}</span>
                  {ed.root && <span className="root-badge">root</span>}
                </div>
                <span className="kbd-hint">Ctrl+S to save</span>
              </div>

              <div className="editor-body">
                <textarea
                  className="editor-textarea mono"
                  aria-label="File editor"
                  autoFocus
                  spellCheck={false}
                  autoCapitalize="off"
                  value={ed.text}
                  onChange={(e) => setEd({ ...ed, text: e.target.value, msg: '' })}
                  onKeyDown={(e) => {
                    if (e.ctrlKey && e.key === 's') {
                      e.preventDefault();
                      saveFile();
                    }
                  }}
                />
                <div className="editor-actions">
                  <p className="editor-status" role="status">
                    {ed.msg || (ed.text !== ed.saved ? 'Modified' : 'No unsaved changes')}
                  </p>
                  <div className="editor-btns">
                    <button type="button" className="btn-primary" onClick={saveFile}>
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        ed.text !== ed.saved && ed.msg !== WARN
                          ? setEd({ ...ed, msg: WARN })
                          : setEd(null)
                      }
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="terminal-window">
              <div className="terminal-chrome">
                <div className="chrome-left">
                  <div className="window-dots" aria-hidden="true">
                    <span className="window-dot dot-red" />
                    <span className="window-dot dot-amber" />
                    <span className="window-dot dot-green" />
                  </div>
                  <span className="chrome-title mono">
                    student@forge: /{data.state.cwd.join('/')}
                  </span>
                </div>
                <div className="chrome-actions">
                  <button type="button" className="chrome-btn" onClick={() => runCommand('help')}>
                    Help
                  </button>
                  <button type="button" className="chrome-btn" onClick={() => setLog('')}>
                    Clear
                  </button>
                </div>
              </div>

              <div className="terminal-body mono" onClick={() => inputRef.current?.focus()}>
                <pre className="terminal-log" aria-live="polite">
                  {log.split('\n').map((l, idx) => {
                    const isCmd = l.startsWith('student@forge:');
                    const isErr =
                      !isCmd &&
                      (l.includes('No such file') ||
                        l.includes('Permission denied') ||
                        l.includes('command not found') ||
                        l.includes('Not saved'));
                    return (
                      <div
                        key={idx}
                        className={isCmd ? 'term-line-cmd' : isErr ? 'term-line-err' : undefined}
                      >
                        {l}
                      </div>
                    );
                  })}
                </pre>

                <label className="terminal-input-row">
                  <span className="terminal-prompt">{prompt}</span>
                  <input
                    ref={inputRef}
                    className="terminal-input"
                    aria-label="Terminal command"
                    value={line}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(e) => setLine(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') enter();
                      if (e.key === 'Tab' && line && !e.shiftKey) {
                        e.preventDefault();
                        const c = tab(data.state, line);
                        setLine(c.line);
                        if (c.list.length) {
                          setLog((prev) => prev + `${prompt} ${line}\n${c.list.join('  ')}\n`);
                        }
                      }
                      if (e.ctrlKey && e.key === 'l') {
                        e.preventDefault();
                        setLog('');
                      }
                      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        const n = Math.max(
                          0,
                          Math.min(hist.length, pos + (e.key === 'ArrowUp' ? -1 : 1))
                        );
                        setPos(n);
                        setLine(hist[n] ?? '');
                      }
                    }}
                  />
                </label>
                <div ref={end} />
              </div>

              <div className="terminal-footer">
                <div className="quick-cmds">
                  {['ls', 'ls -la', 'pwd', 'whoami', 'help'].map((qc) => (
                    <button
                      key={qc}
                      type="button"
                      className="quick-cmd mono"
                      onClick={() => runCommand(qc)}
                    >
                      {qc}
                    </button>
                  ))}
                </div>
                <span className="kbd-hint">Tab: autocomplete · ↑↓: history · Ctrl+L: clear</span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
