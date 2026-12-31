import { useLayoutEffect, useRef, useState } from 'react';
import type { Lab, OpenFile } from '../useLab';
import {
  leaveInsert,
  offsetOf,
  openVim,
  positionOf,
  press,
  toLines,
  toText,
  type Action,
  type Vim,
} from '../vim';

export function VimEditor({ lab, file }: { lab: Lab; file: OpenFile }) {
  const [vim, setVim] = useState<Vim>(() => openVim(file.text));
  const box = useRef<HTMLTextAreaElement>(null);
  const inserting = vim.mode === 'insert';
  const text = vim.lines.join('\n');

  // Show the cursor: a selected character in normal mode, a caret while inserting.
  useLayoutEffect(() => {
    const at = offsetOf(vim.lines, vim.row, vim.col);
    const width = inserting || !vim.lines[vim.row][vim.col] ? 0 : 1;
    box.current?.setSelectionRange(at, at + width);
  }, [vim, inserting]);

  function update(next: Vim, action?: Action) {
    setVim(next);
    const content = toText(next.lines);
    if (action === 'quit') lab.closeFile(true);
    else if (action) lab.saveFile(action === 'write-quit', content);
    else if (content !== file.text) lab.editFile(content);
  }

  function type(key: string) {
    const result = press(vim, key);
    update(result.vim, result.action);
  }

  return (
    <div className="terminal-window">
      <div className="terminal-chrome">
        <div className="chrome-left">
          <span className="chrome-title mono">vi {file.path}</span>
          {file.root && <span className="root-badge">root</span>}
        </div>
        <span className="kbd-hint">Simplified vi</span>
      </div>
      <div className="editor-body">
        <textarea
          ref={box}
          className="editor-textarea mono"
          aria-label="vi editor"
          aria-describedby="vi-status"
          autoFocus
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          value={text}
          onChange={(e) => {
            if (!inserting) return;
            const at = positionOf(e.target.value, e.target.selectionStart);
            update({ ...vim, lines: toLines(e.target.value), ...at });
          }}
          onSelect={(e) => {
            const box = e.currentTarget;
            const at = positionOf(box.value, box.selectionStart);
            if (inserting && (at.row !== vim.row || at.col !== vim.col)) setVim({ ...vim, ...at });
          }}
          onClick={(e) => {
            const at = positionOf(e.currentTarget.value, e.currentTarget.selectionStart);
            setVim({ ...vim, ...at });
          }}
          onBeforeInput={(e) => {
            // Phone keyboards send characters here without a usable keydown.
            if (inserting) return;
            e.preventDefault();
            const data = (e.nativeEvent as InputEvent).data ?? '';
            let next = vim;
            let action: Action;
            for (const key of data) ({ vim: next, action = action } = press(next, key));
            update(next, action);
          }}
          onKeyDown={(e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return;
            if (e.key === 'Escape') {
              e.stopPropagation(); // full screen must not close instead
              e.preventDefault();
              if (inserting) update(leaveInsert(vim));
              else type('Escape');
            } else if (!inserting && (e.key.length === 1 || /^(Arrow|Enter|Back)/.test(e.key))) {
              e.preventDefault();
              type(e.key);
            }
          }}
        />
        <div className="editor-actions">
          <p id="vi-status" className="editor-status mono" role="status">
            {file.message.startsWith('Not saved') ? file.message : vim.message || 'NORMAL'}
          </p>
          <div className="editor-btns">
            <button
              type="button"
              onClick={() => {
                if (inserting) update(leaveInsert(vim));
                else type('Escape');
                box.current?.focus();
              }}
            >
              Esc
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
