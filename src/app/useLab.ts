// The learner's lab: the simulated machine, saved progress, terminal tabs and the open file.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { get, initial, relink, save, upgrade, type Chunk, type State } from '../engine';
import { allLessons, type Lesson } from '../lessons';
import type { Daily } from './progress';
import { completeInSession, newSession, runInSession, type Session } from './sessions';

const KEY = 'linuxforge-v1';
const LOG_LIMIT = 600;
export const MAX_TABS = 5;

export type Data = { state: State; done: string[]; recent: string[]; daily?: Daily };
export type Entry = { kind: 'cmd' | Chunk['stream']; text: string; prompt?: string };
export type Tab = {
  id: number;
  /** Undefined for the first tab, whose session is part of the saved state. */
  session?: Session;
  log: Entry[];
  line: string;
  typed: string[];
  position: number;
};
export type OpenFile = {
  path: string;
  root: boolean;
  text: string;
  saved: string;
  message: string;
  mode?: 'vi' | 'view';
};

const note = (text: string): Entry => ({ kind: 'out', text });
const newTab = (id: number, greeting: string, session?: Session): Tab => ({
  id,
  session,
  log: [note(`${greeting}\n`)],
  line: '',
  typed: [],
  position: 0,
});
const WELCOME = 'Simulated Linux terminal. Type help to see supported commands.';

function load(): Data {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    if (Array.isArray(saved.done)) {
      const state = saved.state as State;
      relink(state);
      get(state, `/${state.cwd.join('/')}`);
      state.vars ??= initial().vars;
      state.history ??= [];
      state.status ??= 0;
      upgrade(state);
      return { ...saved, state, recent: saved.recent ?? [] };
    }
  } catch {
    // Nothing saved yet, storage is blocked, or the saved lab is damaged.
  }
  return { state: initial(), done: [], recent: [] };
}

const passed = (state: State) => allLessons.filter((l) => l.check(state)).map((l) => l.id);
const merge = (done: string[], more: string[]) => [...new Set([...done, ...more])];

/** Keep output that lacks a final newline from running into the next prompt. */
const append = (log: Entry[], entries: Entry[]) => {
  const open = log.length && !log[log.length - 1].text.endsWith('\n');
  return [...log, ...(open ? [note('\n')] : []), ...entries].slice(-LOG_LIMIT);
};

export function useLab() {
  const [data, setData] = useState(load);
  const [tabs, setTabs] = useState<Tab[]>(() => [newTab(1, WELCOME)]);
  const [activeId, setActiveId] = useState(1);
  const [file, setFile] = useState<OpenFile | null>(null);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [focusPending, setFocusPending] = useState(false);
  const done = useMemo(() => new Set(data.done), [data.done]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // Storage is full or blocked: the lab still works for this visit.
    }
  }, [data]);

  // Stable identities, so that effects can depend on them.
  const focused = useCallback(() => setFocusPending(false), []);
  const visit = useCallback((id: string) => {
    setData((d) =>
      d.recent[0] === id
        ? d
        : { ...d, recent: [id, ...d.recent.filter((x) => x !== id)].slice(0, 5) }
    );
  }, []);
  const saveDaily = useCallback((daily: Daily) => {
    setData((d) => (d.daily?.day === daily.day && d.daily.id === daily.id ? d : { ...d, daily }));
  }, []);

  const editFile = useCallback(
    (text: string) => setFile((f) => f && { ...f, text, message: '' }),
    []
  );

  const closeFile = useCallback((force = false) => {
    setFile((f) => {
      if (!f) return f;
      const warning = 'Unsaved changes. Press Close again to discard them.';
      return !force && f.text !== f.saved && f.message !== warning
        ? { ...f, message: warning }
        : null;
    });
  }, []);

  const saveFile = useCallback(
    (close = false, content?: string) => {
      if (!file) return;
      const typed = content ?? file.text;
      const text = typed && !typed.endsWith('\n') ? `${typed}\n` : typed;
      const result = save(data.state, file.path, text, file.root);
      if (result.error) {
        setFile({ ...file, text, message: `Not saved: ${result.error}` });
        return;
      }
      setData((d) => ({ ...d, state: result.state, done: merge(d.done, passed(result.state)) }));
      setFile(close ? null : { ...file, text, saved: text, message: 'Saved.' });
    },
    [file, data.state]
  );

  const active = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const cwd = (active.session ?? data.state).cwd;
  const prompt = `student@forge:/${cwd.join('/')}$`;

  const patch = (id: number, change: (tab: Tab) => Partial<Tab>) =>
    setTabs((all) => all.map((t) => (t.id === id ? { ...t, ...change(t) } : t)));

  function execute(command: string) {
    if (command.trim() === 'clear') {
      patch(active.id, () => ({ log: [] }));
      return;
    }
    const result = runInSession(data.state, active.session, command);
    setData((d) => ({ ...d, state: result.shared, done: merge(d.done, passed(result.after)) }));
    if (result.edit) setFile({ ...result.edit, saved: result.edit.text, message: '' });
    patch(active.id, (t) => ({
      session: result.session,
      log: append(t.log, [
        { kind: 'cmd', prompt, text: `${command}\n` },
        ...result.chunks.map(({ stream, text }) => ({ kind: stream, text })),
      ]),
    }));
  }

  return {
    data,
    done,
    tabs,
    active,
    prompt,
    cwd,
    file,
    picks,
    focusPending,
    execute,
    focused,
    selectTab: setActiveId,
    setLine: (line: string) => patch(active.id, () => ({ line })),
    enter() {
      const { id, line } = active;
      execute(line);
      patch(id, (t) => {
        const typed = line ? [...t.typed, line] : t.typed;
        return { typed, position: typed.length, line: '' };
      });
    },
    recall(step: -1 | 1) {
      patch(active.id, (t) => {
        const position = Math.max(0, Math.min(t.typed.length, t.position + step));
        return { position, line: t.typed[position] ?? '' };
      });
    },
    complete() {
      const completion = completeInSession(data.state, active.session, active.line);
      patch(active.id, (t) => ({
        line: completion.line,
        log: completion.list.length
          ? append(t.log, [
              { kind: 'cmd', prompt, text: `${t.line}\n` },
              note(`${completion.list.join('  ')}\n`),
            ])
          : t.log,
      }));
    },
    clear: () => patch(active.id, () => ({ log: [] })),
    addTab() {
      if (tabs.length >= MAX_TABS) return;
      const id = Math.max(...tabs.map((t) => t.id)) + 1;
      const greeting = `Shell ${id}: same machine, its own directory, variables and history.`;
      setTabs([...tabs, newTab(id, greeting, newSession())]);
      setActiveId(id);
    },
    closeTab(id: number) {
      if (id === 1) return;
      setTabs((all) => all.filter((t) => t.id !== id));
      if (id === activeId) setActiveId(1);
    },
    /** Put text on the command line without running it. */
    insert(line: string) {
      patch(active.id, () => ({ line }));
      setFocusPending(true);
    },
    reset() {
      setFile(null);
      setData((d) => ({ ...d, state: initial() }));
      setTabs([newTab(1, 'Lab files reset. Progress kept.')]);
      setActiveId(1);
    },
    editFile,
    closeFile,
    saveFile,
    answerQuiz(lesson: Lesson, choice: number) {
      setPicks((p) => ({ ...p, [lesson.id]: choice }));
      if (choice === lesson.quiz?.answer)
        setData((d) => ({ ...d, done: merge(d.done, [`q:${lesson.id}`]) }));
    },
    visit,
    saveDaily,
  };
}

export type Lab = ReturnType<typeof useLab>;
