import { useState } from 'react';

export function PermCalc({ onInsert }: { onInsert: (command: string) => void }) {
  const [mode, setMode] = useState(0o640);
  const octal = mode.toString(8).padStart(3, '0');
  const symbolic = Array.from({ length: 9 }, (_, k) =>
    mode & (256 >> k) ? 'rwx'[k % 3] : '-'
  ).join('');

  return (
    <fieldset className="perm-card">
      <legend className="card-label full-width">
        <span>Interactive Permission Calculator</span>
        <span className="mono">{symbolic}</span>
      </legend>
      <div className="perm-grid">
        {['owner', 'group', 'others'].map((who, i) => (
          <div key={who} className="perm-col">
            <span className="perm-col-title">{who}</span>
            <div className="perm-checks">
              {['r', 'w', 'x'].map((right, j) => {
                const bit = (4 >> j) << (6 - 3 * i);
                return (
                  <label key={right} className="perm-check">
                    <input
                      type="checkbox"
                      aria-label={`${who} ${right}`}
                      checked={Boolean(mode & bit)}
                      onChange={() => setMode(mode ^ bit)}
                    />
                    <span className="mono">{right}</span>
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
