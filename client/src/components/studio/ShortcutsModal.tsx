import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';

const SHORTCUT_ROWS: Array<{ keys: string; desc: string }> = [
  { keys: 'Ctrl + S', desc: 'Save catalog project to SQLite database' },
  { keys: 'Ctrl + Shift + S', desc: 'Save project as a new copy' },
  { keys: 'Ctrl + P', desc: 'Open Smart Print Studio & Print Preview' },
  { keys: 'Ctrl + O', desc: 'Open Project Manager' },
  { keys: 'Ctrl + N', desc: 'Create a new catalog project' },
  { keys: 'Ctrl + Z', desc: 'Undo last change' },
  { keys: 'Ctrl + Y  /  Ctrl + Shift + Z', desc: 'Redo change' },
  { keys: 'Ctrl + D', desc: 'Duplicate selected product or active page' },
  { keys: 'Delete', desc: 'Remove unlocked selected product row from page' },
  { keys: 'Escape', desc: 'Close modals or clear selection' },
];

export const ShortcutsModal: React.FC = () => {
  const show = useCatalogStore((s) => s.showShortcutsModal);
  const setShow = useCatalogStore((s) => s.setShowShortcutsModal);

  if (!show) return null;

  return (
    <div className="modal-backdrop" onClick={() => setShow(false)}>
      <div
        className="modal-card"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Keyboard size={16} color="#d9242b" />
            <h2 style={{ margin: 0 }}>Keyboard Shortcuts</h2>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={() => setShow(false)}
          >
            <X size={16} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {SHORTCUT_ROWS.map((r) => (
            <div
              key={r.keys}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '6px 8px',
                borderRadius: 6,
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-color)',
                fontSize: 12,
              }}
            >
              <span>{r.desc}</span>
              <kbd
                style={{
                  fontFamily: 'Consolas, monospace',
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 4,
                  background: 'var(--bg-panel)',
                  border: '1px solid var(--border-strong)',
                  whiteSpace: 'nowrap',
                }}
              >
                {r.keys}
              </kbd>
            </div>
          ))}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={() => setShow(false)}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
