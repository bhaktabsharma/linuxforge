import type { Lab, OpenFile } from '../useLab';

export function Editor({ lab, file }: { lab: Lab; file: OpenFile }) {
  return (
    <div className="terminal-window">
      <div className="terminal-chrome">
        <div className="chrome-left">
          <span className="chrome-title mono">Editing {file.path}</span>
          {file.root && <span className="root-badge">root</span>}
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
          value={file.text}
          onChange={(e) => lab.editFile(e.target.value)}
          onKeyDown={(e) => {
            if (e.ctrlKey && e.key === 's') {
              e.preventDefault();
              lab.saveFile();
            }
          }}
        />
        <div className="editor-actions">
          <p className="editor-status" role="status">
            {file.message || (file.text !== file.saved ? 'Modified' : 'No unsaved changes')}
          </p>
          <div className="editor-btns">
            <button type="button" className="btn-primary" onClick={() => lab.saveFile()}>
              Save
            </button>
            <button type="button" onClick={() => lab.closeFile()}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
