import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCatalogStore } from '../../store/catalogStore';
import { useToastStore } from '../../store/toastStore';
import { notify } from '../../utils/notify';

export type AppMenuKey = 'file' | 'edit' | 'view' | 'help' | null;

interface AppMenuBarProps {
  onOpenNewProject: () => void;
  onOpenProjectManager: () => void;
  onOpenPrintStudio: () => void;
  onOpenBulkImport: () => void;
  onOpenPdfAlternatives: () => void;
  onOpenAbout: () => void;
}

export const AppMenuBar: React.FC<AppMenuBarProps> = ({
  onOpenNewProject,
  onOpenProjectManager,
  onOpenPrintStudio,
  onOpenBulkImport,
  onOpenPdfAlternatives,
  onOpenAbout,
}) => {
  const navigate = useNavigate();
  const {
    project,
    undoStack,
    redoStack,
    zoom,
    fitMode,
    previewMode,
    uiTheme,
    editorSurface,
    activeWorkspaceId,
    saveNow,
    saveProjectAs,
    undo,
    redo,
    setZoom,
    setPreviewMode,
    setUiTheme,
    setShowCustomFieldsModal,
    setShowShortcutsModal,
    setEditorSurface,
    addProduct,
  } = useCatalogStore();

  const soundMuted = useToastStore((s) => s.soundMuted);
  const toggleSoundMuted = useToastStore((s) => s.toggleSoundMuted);

  const [openMenu, setOpenMenu] = useState<AppMenuKey>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const isDesktop = Boolean(window.umcoDesktop?.isDesktop);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const runExecCommand = (cmd: string) => {
    setOpenMenu(null);
    try {
      document.execCommand(cmd);
    } catch {
      // Browser clipboard restriction
    }
  };

  const handleSaveAs = async () => {
    setOpenMenu(null);
    if (!project) return;
    const suggested = `${project.name} - Copy`;
    const nextName = window.prompt('Save project copy as:', suggested);
    if (nextName && nextName.trim()) {
      try {
        await saveProjectAs(nextName.trim());
      } catch (err) {
        notify.error(
          'Save As failed',
          err instanceof Error ? err.message : 'Unable to save project copy'
        );
      }
    }
  };

  const handleBackupDb = async () => {
    setOpenMenu(null);
    if (!window.umcoDesktop?.backupDatabase) return;
    const res = await window.umcoDesktop.backupDatabase();
    if (res.ok && res.path) {
      notify.success('Backup saved', res.path);
    } else if (!res.canceled && res.error) {
      notify.error('Backup failed', res.error);
    }
  };

  const handleToggleFullscreen = () => {
    setOpenMenu(null);
    if (window.umcoDesktop?.windowAction) {
      void window.umcoDesktop.windowAction('toggle-fullscreen');
      return;
    }
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const toggleMenu = (key: Exclude<AppMenuKey, null>) =>
    setOpenMenu((prev) => (prev === key ? null : key));

  return (
    <div
      ref={barRef}
      dir="ltr"
      className="app-menubar no-print"
      data-testid="app-menubar"
      role="menubar"
      aria-label="Application menu"
    >
      {/* File */}
      <div className="app-menu-item-wrap">
        <button
          type="button"
          role="menuitem"
          data-testid="menu-file"
          className={`app-menu-trigger ${openMenu === 'file' ? 'open' : ''}`}
          onClick={() => toggleMenu('file')}
          onMouseEnter={() => openMenu && setOpenMenu('file')}
        >
          File
        </button>
        {openMenu === 'file' && (
          <div className="app-menu-dropdown" data-testid="menu-file-dropdown">
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                onOpenNewProject();
              }}
            >
              <span>New Catalog Project...</span>
              <kbd>Ctrl+N</kbd>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                onOpenProjectManager();
              }}
            >
              <span>Open Project...</span>
              <kbd>Ctrl+O</kbd>
            </button>
            <div className="app-menu-sep" />
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                void saveNow({ manual: true });
              }}
            >
              <span>Save</span>
              <kbd>Ctrl+S</kbd>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => void handleSaveAs()}
            >
              <span>Save As...</span>
              <kbd>Ctrl+Shift+S</kbd>
            </button>
            <div className="app-menu-sep" />
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                onOpenPrintStudio();
              }}
            >
              <span>Smart Print Studio...</span>
              <kbd>Ctrl+P</kbd>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                onOpenBulkImport();
              }}
            >
              <span>Import Products (DOCX / Folder)...</span>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                onOpenPdfAlternatives();
              }}
            >
              <span>Import PDF Alternatives...</span>
            </button>
            {project && (
              <a
                className="app-menu-entry"
                href={`/api/projects/${encodeURIComponent(project.id)}/export-archive`}
                onClick={() => setOpenMenu(null)}
              >
                <span>Export Portable Archive (.zip)</span>
              </a>
            )}
            {isDesktop && (
              <>
                <div className="app-menu-sep" />
                <button
                  type="button"
                  className="app-menu-entry"
                  onClick={() => void handleBackupDb()}
                >
                  <span>Backup Database...</span>
                </button>
                <button
                  type="button"
                  className="app-menu-entry"
                  onClick={() => {
                    setOpenMenu(null);
                    void window.umcoDesktop?.openUserDataFolder?.();
                  }}
                >
                  <span>Open User Data Folder</span>
                </button>
                <button
                  type="button"
                  className="app-menu-entry"
                  onClick={() => {
                    setOpenMenu(null);
                    void window.umcoDesktop?.openLogsFolder?.();
                  }}
                >
                  <span>Open Logs Folder</span>
                </button>
                <div className="app-menu-sep" />
                <button
                  type="button"
                  className="app-menu-entry danger"
                  onClick={() => {
                    setOpenMenu(null);
                    void window.umcoDesktop?.windowAction?.('quit');
                  }}
                >
                  <span>Exit</span>
                  <kbd>Alt+F4</kbd>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Edit */}
      <div className="app-menu-item-wrap">
        <button
          type="button"
          role="menuitem"
          data-testid="menu-edit"
          className={`app-menu-trigger ${openMenu === 'edit' ? 'open' : ''}`}
          onClick={() => toggleMenu('edit')}
          onMouseEnter={() => openMenu && setOpenMenu('edit')}
        >
          Edit
        </button>
        {openMenu === 'edit' && (
          <div className="app-menu-dropdown" data-testid="menu-edit-dropdown">
            <button
              type="button"
              className="app-menu-entry"
              disabled={undoStack.length === 0}
              onClick={() => {
                setOpenMenu(null);
                undo();
              }}
            >
              <span>Undo</span>
              <kbd>Ctrl+Z</kbd>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              disabled={redoStack.length === 0}
              onClick={() => {
                setOpenMenu(null);
                redo();
              }}
            >
              <span>Redo</span>
              <kbd>Ctrl+Y</kbd>
            </button>
            <div className="app-menu-sep" />
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => runExecCommand('cut')}
            >
              <span>Cut</span>
              <kbd>Ctrl+X</kbd>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => runExecCommand('copy')}
            >
              <span>Copy</span>
              <kbd>Ctrl+C</kbd>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => runExecCommand('paste')}
            >
              <span>Paste</span>
              <kbd>Ctrl+V</kbd>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => runExecCommand('selectAll')}
            >
              <span>Select All</span>
              <kbd>Ctrl+A</kbd>
            </button>
            <div className="app-menu-sep" />
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                addProduct({}, true);
              }}
            >
              <span>Add New Product</span>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                setShowCustomFieldsModal(true);
              }}
            >
              <span>Custom Fields &amp; Columns...</span>
            </button>
          </div>
        )}
      </div>

      {/* View */}
      <div className="app-menu-item-wrap">
        <button
          type="button"
          role="menuitem"
          data-testid="menu-view"
          className={`app-menu-trigger ${openMenu === 'view' ? 'open' : ''}`}
          onClick={() => toggleMenu('view')}
          onMouseEnter={() => openMenu && setOpenMenu('view')}
        >
          View
        </button>
        {openMenu === 'view' && (
          <div className="app-menu-dropdown" data-testid="menu-view-dropdown">
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                setEditorSurface('catalog');
              }}
            >
              <span>Catalog Book Editor</span>
              <span>{editorSurface === 'catalog' ? '✓' : ''}</span>
            </button>
            {(project?.workspaces?.length || 0) > 0 && (
              <button
                type="button"
                className="app-menu-entry"
                onClick={() => {
                  setOpenMenu(null);
                  setEditorSurface(
                    'workspace',
                    activeWorkspaceId || project?.workspaces?.[0]?.id
                  );
                }}
              >
                <span>Product Print Workspace</span>
                <span>{editorSurface === 'workspace' ? '✓' : ''}</span>
              </button>
            )}
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                if (project) navigate(`/preview/${encodeURIComponent(project.id)}`);
              }}
            >
              <span>Full Book Preview</span>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                setPreviewMode(!previewMode);
              }}
            >
              <span>{previewMode ? 'Exit Clean Canvas Preview' : 'Clean Canvas Preview'}</span>
            </button>
            <div className="app-menu-sep" />
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                setZoom(zoom, true);
              }}
            >
              <span>Fit Page to Screen</span>
              <span>{fitMode ? '✓' : ''}</span>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                setZoom(1, false);
              }}
            >
              <span>Actual Size (100%)</span>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                setZoom(zoom + 0.1, false);
              }}
            >
              <span>Zoom In</span>
              <span>+10%</span>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                setZoom(zoom - 0.1, false);
              }}
            >
              <span>Zoom Out</span>
              <span>-10%</span>
            </button>
            <div className="app-menu-sep" />
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                setUiTheme(uiTheme === 'light' ? 'dark' : 'light');
              }}
            >
              <span>Switch to {uiTheme === 'light' ? 'Dark' : 'Light'} UI Theme</span>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                const nextMuted = toggleSoundMuted();
                setOpenMenu(null);
                notify.info(nextMuted ? 'Sounds muted' : 'Sounds enabled');
              }}
            >
              <span>{soundMuted ? 'Unmute UI Sounds' : 'Mute UI Sounds'}</span>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={handleToggleFullscreen}
            >
              <span>Toggle Fullscreen</span>
              <kbd>F11</kbd>
            </button>
            {isDesktop && (
              <>
                <div className="app-menu-sep" />
                <button
                  type="button"
                  className="app-menu-entry"
                  onClick={() => {
                    setOpenMenu(null);
                    void window.umcoDesktop?.windowAction?.('reload');
                  }}
                >
                  <span>Reload Window</span>
                  <kbd>Ctrl+R</kbd>
                </button>
                <button
                  type="button"
                  className="app-menu-entry"
                  onClick={() => {
                    setOpenMenu(null);
                    void window.umcoDesktop?.windowAction?.('toggle-devtools');
                  }}
                >
                  <span>Developer Tools</span>
                  <kbd>Ctrl+Shift+I</kbd>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Help */}
      <div className="app-menu-item-wrap">
        <button
          type="button"
          role="menuitem"
          data-testid="menu-help"
          className={`app-menu-trigger ${openMenu === 'help' ? 'open' : ''}`}
          onClick={() => toggleMenu('help')}
          onMouseEnter={() => openMenu && setOpenMenu('help')}
        >
          Help
        </button>
        {openMenu === 'help' && (
          <div className="app-menu-dropdown" data-testid="menu-help-dropdown">
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                setShowShortcutsModal(true);
              }}
            >
              <span>Keyboard Shortcuts</span>
            </button>
            <button
              type="button"
              className="app-menu-entry"
              onClick={() => {
                setOpenMenu(null);
                onOpenAbout();
              }}
            >
              <span>About UMCO Catalog Studio</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
