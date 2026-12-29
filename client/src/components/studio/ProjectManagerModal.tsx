import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import { notify } from '../../utils/notify';

interface ProjectManagerModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  open,
  onClose,
}) => {
  const {
    projects,
    project,
    loadProject,
    createProject,
    renameProject,
    duplicateProject,
    deleteProject,
    importProjectArchive,
  } = useCatalogStore();

  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<'empty' | 'demo'>('empty');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setStatusMessage(null);
    setBusy(true);
    try {
      await createProject(trimmed, newMode);
      setNewName('');
      notify.success('Catalog created', `Opened "${trimmed}".`);
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to create catalog project';
      setStatusMessage(msg);
      notify.error('Failed to create catalog', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    setStatusMessage(null);
    try {
      const { warnings } = await importProjectArchive(file);
      if (warnings.length > 0) {
        setStatusMessage(`Imported with warnings: ${warnings.join('; ')}`);
      } else {
        onClose();
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to import archive'
      );
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Projects & Portable Archive Manager</h2>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="prop-section">
            <div className="prop-section-title">Create New Catalog Project</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 200 }}
                placeholder="Catalog project name..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <select
                className="select"
                style={{ width: 170 }}
                value={newMode}
                onChange={(e) =>
                  setNewMode(e.target.value as 'empty' | 'demo')
                }
              >
                <option value="empty">Empty Project</option>
                <option value="demo">Start From UMCO Demo</option>
              </select>
              <button
                className="btn btn-primary"
                disabled={!newName.trim() || busy}
                onClick={() => void handleCreate()}
              >
                <FilePlus2 size={14} /> {busy ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>

          <div className="prop-section">
            <div className="prop-section-title">
              <span>Import Portable Project (.zip)</span>
              <button
                className="btn btn-sm"
                onClick={() => importInputRef.current?.click()}
              >
                <Upload size={12} /> Import ZIP Archive
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".zip"
                style={{ display: 'none' }}
                onChange={(e) => void handleImport(e.target.files?.[0])}
              />
            </div>
            {statusMessage && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  padding: 8,
                  borderRadius: 6,
                  fontSize: 12,
                }}
              >
                {statusMessage}
              </div>
            )}
          </div>

          <div className="prop-section">
            <div className="prop-section-title">Saved Projects ({projects.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {projects.map((p) => {
                const isActive = project?.id === p.id;
                return (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: 10,
                      borderRadius: 8,
                      border: `1.5px solid ${isActive ? '#d9242b' : '#e2e8f0'}`,
                      background: isActive ? '#fef2f2' : '#f8fafc',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>
                        {p.name}{' '}
                        {p.isDemo && (
                          <span
                            style={{
                              fontSize: 10,
                              background: '#fef3c7',
                              color: '#92400e',
                              padding: '1px 5px',
                              borderRadius: 4,
                            }}
                          >
                            DEMO
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        {p.pageCount} pages • {p.productCount} products • Updated{' '}
                        {new Date(p.updatedAt).toLocaleString()}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {!isActive && (
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={async () => {
                            try {
                              await loadProject(p.id);
                              notify.info('Catalog opened', `Loaded "${p.name}".`);
                              onClose();
                            } catch (err) {
                              const msg =
                                err instanceof Error ? err.message : 'Failed to open project';
                              setStatusMessage(msg);
                              notify.error('Failed to open catalog', msg);
                            }
                          }}
                        >
                          <FolderOpen size={12} /> Open
                        </button>
                      )}
                      <button
                        className="btn btn-sm"
                        title="Rename Project"
                        onClick={async () => {
                          const next = prompt('Rename project:', p.name);
                          if (next?.trim()) {
                            try {
                              await renameProject(p.id, next.trim());
                              notify.success('Project renamed', next.trim());
                            } catch (err) {
                              const msg =
                                err instanceof Error ? err.message : 'Rename failed';
                              setStatusMessage(msg);
                              notify.error('Rename failed', msg);
                            }
                          }
                        }}
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        className="btn btn-sm"
                        title="Duplicate Project"
                        onClick={async () => {
                          try {
                            const dup = await duplicateProject(p.id);
                            notify.success('Project duplicated', `Created "${dup.name}".`);
                          } catch (err) {
                            const msg =
                              err instanceof Error ? err.message : 'Duplicate failed';
                            setStatusMessage(msg);
                            notify.error('Duplicate failed', msg);
                          }
                        }}
                      >
                        <Copy size={12} />
                      </button>
                      <a
                        className="btn btn-sm"
                        href={`/api/projects/${encodeURIComponent(p.id)}/export-archive`}
                        title="Export Portable ZIP Archive"
                        style={{ textDecoration: 'none' }}
                      >
                        <Download size={12} /> ZIP
                      </a>
                      <button
                        className="btn btn-sm"
                        style={{ color: '#dc2626' }}
                        title="Delete Project"
                        onClick={async () => {
                          if (
                            confirm(
                              `Permanently delete project "${p.name}"? This cannot be undone.`
                            )
                          ) {
                            try {
                              await deleteProject(p.id);
                              notify.info('Project deleted', `Removed "${p.name}".`);
                            } catch (err) {
                              const msg =
                                err instanceof Error ? err.message : 'Delete failed';
                              setStatusMessage(msg);
                              notify.error('Delete failed', msg);
                            }
                          }
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
