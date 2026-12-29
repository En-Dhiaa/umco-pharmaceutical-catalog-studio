import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderUp,
  Grid,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Maximize2,
  Moon,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  PlusSquare,
  Redo2,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  useCatalogStore,
  type WorkspaceInspectorSection,
} from '../../store/catalogStore';
import { useToastStore } from '../../store/toastStore';
import { notify } from '../../utils/notify';

interface TopToolbarProps {
  onOpenProjectManager: () => void;
  onOpenBulkImport: () => void;
  onOpenPdfAlternatives: () => void;
  onOpenResearchReport: () => void;
  onOpenExport: (defaultFormat: 'pdf' | 'png') => void;
  onToggleLeftDrawer: () => void;
  onToggleRightDrawer: () => void;
  onRequestNavigateSurface: (target: 'catalog' | 'dashboard') => void;
}

type DropdownKey = 'manage' | 'design' | 'view' | 'more' | 'tools' | null;

export const TopToolbar: React.FC<TopToolbarProps> = ({
  onOpenProjectManager,
  onOpenBulkImport,
  onOpenPdfAlternatives,
  onOpenResearchReport,
  onOpenExport,
  onToggleLeftDrawer,
  onToggleRightDrawer,
  onRequestNavigateSurface,
}) => {
  const soundMuted = useToastStore((s) => s.soundMuted);
  const toggleSoundMuted = useToastStore((s) => s.toggleSoundMuted);

  const navigate = useNavigate();
  const {
    project,
    saveStatus,
    saveError,
    undoStack,
    redoStack,
    zoom,
    fitMode,
    previewMode,
    editorSurface,
    activeWorkspaceId,
    selectedWorkspaceProductId,
    uiTheme,
    saveNow,
    undo,
    redo,
    setZoom,
    setPreviewMode,
    setShowDesignSettingsModal,
    setEditorSurface,
    setActiveWorkspaceId,
    setShowWorkspaceSetupModal,
    setShowWorkspaceExportModal,
    setShowWorkspacePreviewModal,
    setWorkspaceInspectorTab,
    setWorkspaceActionModal,
    duplicateWorkspace,
    deleteWorkspace,
    autoArrangeWorkspace,
    updateWorkspace,
    resetWorkspaceDesign,
    setUiTheme,
  } = useCatalogStore();

  const [openMenu, setOpenMenu] = useState<DropdownKey>(null);
  const barRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    setOpenMenu(null);
  }, [editorSurface]);

  const hasWorkspaces = (project?.workspaces?.length || 0) > 0;
  const activeWorkspace =
    editorSurface === 'workspace' && project
      ? (project.workspaces || []).find((w) => w.id === activeWorkspaceId) ||
        project.workspaces?.[0] ||
        null
      : null;

  const excludedCount = activeWorkspace?.excludedProductIds?.length || 0;

  const toggleMenu = (key: Exclude<DropdownKey, null>) =>
    setOpenMenu((prev) => (prev === key ? null : key));

  const renderSaveBadge = () => {
    if (saveStatus === 'saving') {
      return (
        <span className="save-badge saving">
          <Clock size={12} /> Saving...
        </span>
      );
    }
    if (saveStatus === 'unsaved') {
      return (
        <span className="save-badge unsaved">
          <Clock size={12} /> Unsaved Changes
        </span>
      );
    }
    if (saveStatus === 'failed') {
      return (
        <span className="save-badge failed" title={saveError || 'Save failed'}>
          <AlertCircle size={12} /> Save Failed
        </span>
      );
    }
    return (
      <span className="save-badge saved">
        <CheckCircle2 size={12} /> Saved
      </span>
    );
  };

  const jumpToWorkspaceSection = (tab: WorkspaceInspectorSection) => {
    setWorkspaceInspectorTab(tab);
    setOpenMenu(null);
  };

  // Dedicated Clean Workspace Header (Sections 5 & 6)
  if (editorSurface === 'workspace' && activeWorkspace) {
    return (
      <header ref={barRef} className="studio-toolbar" data-testid="workspace-header">
        {/* Left Navigation Breadcrumb: Dashboard -> Catalog Book -> Product Print Workspace -> Name */}
        <div className="toolbar-group toolbar-left-group">
          <button
            className="btn btn-icon"
            title="Toggle Left Panel"
            onClick={onToggleLeftDrawer}
          >
            <PanelLeft size={15} />
          </button>

          <nav className="studio-breadcrumb" aria-label="Workspace navigation">
            <button
              type="button"
              className="btn btn-sm hide-on-mobile"
              data-testid="nav-dashboard-btn"
              title="Open Projects Dashboard"
              onClick={() => onRequestNavigateSurface('dashboard')}
            >
              <Home size={12} />
              <span>Dashboard</span>
            </button>
            <span className="studio-crumb-sep hide-on-mobile">/</span>
            <button
              type="button"
              className="back-book-pill"
              data-testid="back-to-catalog-book-btn"
              title="Return to Traditional Catalog Book Pages"
              onClick={() => onRequestNavigateSurface('catalog')}
            >
              <ArrowLeft size={13} />
              <BookOpen size={13} />
              <span className="hide-on-mobile">Catalog Book</span>
              <span className="show-only-mobile">Book</span>
            </button>
            <span className="studio-crumb-sep hide-on-mobile">/</span>
            <select
              className="select ws-switcher-select hide-on-mobile"
              data-testid="ws-switcher-select"
              value={activeWorkspace.id}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
            >
              {(project?.workspaces || []).map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name} ({ws.pageSize})
                </option>
              ))}
            </select>
          </nav>
        </div>

        {/* Right: Level-1 Primary Actions + Categorized Menus */}
        <div className="toolbar-group toolbar-right-group">
          <div className="hide-on-mobile">{renderSaveBadge()}</div>

          <button
            type="button"
            className="btn"
            onClick={() => void saveNow({ manual: true })}
            title="Save Project (Ctrl+S)"
          >
            <Save size={14} />
            <span className="hide-on-mobile">Save</span>
          </button>

          <button
            type="button"
            className="btn btn-icon hide-on-mobile"
            onClick={undo}
            disabled={undoStack.length === 0}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="btn btn-icon hide-on-mobile"
            onClick={redo}
            disabled={redoStack.length === 0}
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 size={14} />
          </button>

          <span className="toolbar-divider hide-on-mobile" />

          {/* Manage Menu */}
          <div className="toolbar-dropdown-wrap hide-on-mobile">
            <button
              type="button"
              className="btn"
              data-testid="ws-menu-manage"
              onClick={() => toggleMenu('manage')}
              title="Manage products, exclusions, replacements, and workspaces"
            >
              <Layers size={14} />
              <span>Manage</span>
              <ChevronDown size={12} />
            </button>
            {openMenu === 'manage' && (
              <div className="toolbar-dropdown-menu">
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    const nextMuted = toggleSoundMuted();
                    setOpenMenu(null);
                    notify.info(nextMuted ? 'Sounds muted' : 'Sounds enabled');
                  }}
                >
                  <span>{soundMuted ? 'Unmute UI Sounds' : 'Mute UI Sounds'}</span>
                  {soundMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    setShowWorkspaceSetupModal(true, activeWorkspace.id);
                  }}
                >
                  <span>Add / Select Products</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  data-testid="ws-menu-excluded"
                  onClick={() => {
                    setOpenMenu(null);
                    setWorkspaceActionModal({ type: 'excluded' });
                  }}
                >
                  <span>Excluded Products</span>
                  <span style={{ fontSize: 11, opacity: 0.75 }}>({excludedCount})</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  disabled={!selectedWorkspaceProductId}
                  onClick={() => {
                    setOpenMenu(null);
                    if (selectedWorkspaceProductId) {
                      setWorkspaceActionModal({
                        type: 'replace',
                        instanceKey: selectedWorkspaceProductId,
                        productId: selectedWorkspaceProductId,
                      });
                    }
                  }}
                >
                  <span>Replace Selected Product</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    autoArrangeWorkspace(activeWorkspace.id);
                  }}
                >
                  <span>Reorder / Auto Arrange</span>
                </button>
                <div className="toolbar-dropdown-sep" />
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    duplicateWorkspace(activeWorkspace.id);
                  }}
                >
                  <span>Duplicate Workspace</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  data-testid="add-workspace-btn"
                  onClick={() => {
                    setOpenMenu(null);
                    setShowWorkspaceSetupModal(true, null);
                  }}
                >
                  <span>Add New Workspace</span>
                </button>
              </div>
            )}
          </div>

          {/* Design Menu */}
          <div className="toolbar-dropdown-wrap hide-on-mobile">
            <button
              type="button"
              className="btn"
              data-testid="ws-menu-design"
              onClick={() => toggleMenu('design')}
              title="Full Design Control, Product Layout, Typography, Images & Presets"
            >
              <SlidersHorizontal size={14} color="#d9242b" />
              <span>Design</span>
              <ChevronDown size={12} />
            </button>
            {openMenu === 'design' && (
              <div className="toolbar-dropdown-menu">
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => jumpToWorkspaceSection('layout')}
                >
                  <span>Product Layout</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => jumpToWorkspaceSection('typography')}
                >
                  <span>Full Design Control — Typography</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => jumpToWorkspaceSection('images')}
                >
                  <span>Product Images & Containers</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => jumpToWorkspaceSection('background')}
                >
                  <span>Background & Page</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => jumpToWorkspaceSection('advanced')}
                >
                  <span>Design Presets & Advanced</span>
                </button>
              </div>
            )}
          </div>

          {/* View Menu */}
          <div className="toolbar-dropdown-wrap hide-on-mobile">
            <button
              type="button"
              className="btn"
              data-testid="ws-menu-view"
              onClick={() => toggleMenu('view')}
              title="Zoom, Planning Grid, Guides & View Mode"
            >
              <Grid size={14} />
              <span>View</span>
              <ChevronDown size={12} />
            </button>
            {openMenu === 'view' && (
              <div className="toolbar-dropdown-menu">
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setZoom(zoom, true);
                    setOpenMenu(null);
                  }}
                >
                  <span>Fit Page to Screen</span>
                  <span>{fitMode ? 'Active' : ''}</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setZoom(1, false);
                    setOpenMenu(null);
                  }}
                >
                  <span>Actual 100% Size</span>
                  <span>{Math.round(zoom * 100)}%</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => setZoom(zoom + 0.1, false)}
                >
                  <span>Zoom In (+)</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => setZoom(zoom - 0.1, false)}
                >
                  <span>Zoom Out (-)</span>
                </button>
                <div className="toolbar-dropdown-sep" />
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    updateWorkspace(activeWorkspace.id, (ws) => ({
                      ...ws,
                      planningGrid: {
                        ...ws.planningGrid,
                        enabled: !ws.planningGrid.enabled,
                      },
                    }));
                    setOpenMenu(null);
                  }}
                >
                  <span>
                    {activeWorkspace.planningGrid.enabled
                      ? 'Disable Planning Grid'
                      : 'Enable Planning Grid'}
                  </span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    updateWorkspace(activeWorkspace.id, (ws) => ({
                      ...ws,
                      planningGrid: {
                        ...ws.planningGrid,
                        showGuideLinesInEditor: !ws.planningGrid.showGuideLinesInEditor,
                      },
                    }));
                    setOpenMenu(null);
                  }}
                >
                  <span>
                    {activeWorkspace.planningGrid.showGuideLinesInEditor
                      ? 'Hide Grid Guides'
                      : 'Show Grid Guides'}
                  </span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setPreviewMode(!previewMode);
                    setOpenMenu(null);
                  }}
                >
                  <span>{previewMode ? 'Exit Clean Canvas' : 'Clean Canvas Preview'}</span>
                </button>
              </div>
            )}
          </div>

          {/* More Menu */}
          <div className="toolbar-dropdown-wrap hide-on-mobile">
            <button
              type="button"
              className="btn"
              data-testid="ws-menu-more"
              onClick={() => toggleMenu('more')}
              title="Advanced Settings, Reset, Theme & Info"
            >
              <MoreHorizontal size={14} />
              <span>More</span>
            </button>
            {openMenu === 'more' && (
              <div className="toolbar-dropdown-menu">
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => jumpToWorkspaceSection('advanced')}
                >
                  <span>Advanced Settings & Grid</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setUiTheme(uiTheme === 'light' ? 'dark' : 'light');
                    setOpenMenu(null);
                  }}
                >
                  <span>Switch to {uiTheme === 'light' ? 'Dark' : 'Light'} UI Theme</span>
                  {uiTheme === 'light' ? <Moon size={12} /> : <Sun size={12} />}
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    const nextMuted = toggleSoundMuted();
                    setOpenMenu(null);
                    notify.info(nextMuted ? 'Sounds muted' : 'Sounds enabled');
                  }}
                >
                  <span>{soundMuted ? 'Unmute UI Sounds' : 'Mute UI Sounds'}</span>
                  {soundMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    setShowWorkspaceSetupModal(true, activeWorkspace.id);
                  }}
                >
                  <span>Workspace Information & Page Setup</span>
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    resetWorkspaceDesign(activeWorkspace.id);
                  }}
                >
                  <span>Reset Design to Default</span>
                  <RotateCcw size={12} />
                </button>
                <div className="toolbar-dropdown-sep" />
                <button
                  type="button"
                  className="toolbar-dropdown-item danger"
                  onClick={() => {
                    setOpenMenu(null);
                    if (
                      confirm(
                        `Delete Workspace "${activeWorkspace.name}"? Original catalog products remain safe.`
                      )
                    ) {
                      deleteWorkspace(activeWorkspace.id);
                    }
                  }}
                >
                  <span>Delete Workspace</span>
                  <Trash2 size={12} />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn hide-on-mobile"
            data-testid="ws-preview-btn"
            onClick={() => setShowWorkspacePreviewModal(true)}
            title="Live Workspace Print Preview"
          >
            <Eye size={14} />
            <span>Preview</span>
          </button>

          <button
            type="button"
            className="btn btn-primary"
            data-testid="ws-export-btn"
            onClick={() => setShowWorkspaceExportModal(true)}
            title="Export Workspace PDF, PNG, JPG, or ZIP"
          >
            <Download size={14} />
            <span>Export</span>
          </button>

          <button
            className="btn btn-icon"
            title="Toggle Workspace Designer Inspector"
            onClick={onToggleRightDrawer}
          >
            <PanelRight size={15} />
          </button>
        </div>
      </header>
    );
  }

  // Catalog Book Mode Clean & Organized Header (Section 7)
  return (
    <header ref={barRef} className="studio-toolbar" data-testid="catalog-header">
      <div className="toolbar-group toolbar-left-group">
        <button
          className="btn btn-icon"
          title="Toggle Sidebar"
          onClick={onToggleLeftDrawer}
        >
          <PanelLeft size={15} />
        </button>

        <div className="brand-mark">
          <span className="brand-pill">UMCO</span>
          <span className="brand-title">Catalog Studio</span>
        </div>

        <button
          className="project-name-btn"
          title="Dashboard & Projects Manager"
          onClick={onOpenProjectManager}
          style={{ maxWidth: hasWorkspaces ? 155 : 220 }}
        >
          <FolderOpen size={14} color="#d9242b" />
          <span>{project?.name || 'Loading...'}</span>
        </button>

        <div className="hide-on-mobile">{renderSaveBadge()}</div>

        {hasWorkspaces && (
          <div
            className="hide-on-mobile"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: 'var(--bg-subtle)',
              borderRadius: 6,
              padding: 2,
              border: '1px solid var(--border-strong)',
              marginLeft: 4,
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              data-testid="surface-catalog-btn"
              className="btn btn-sm btn-active"
              style={{ height: 24, border: 'none' }}
              onClick={() => setEditorSurface('catalog')}
            >
              <span>Catalog</span>
              <span className="hide-below-1180"> Book</span>
            </button>
            <button
              type="button"
              data-testid="surface-workspace-btn"
              className="btn btn-sm"
              style={{ height: 24, border: 'none' }}
              onClick={() =>
                setEditorSurface(
                  'workspace',
                  activeWorkspaceId || project?.workspaces?.[0]?.id
                )
              }
            >
              <LayoutGrid size={12} />
              <span className="hide-below-1180">Print </span>
              <span>Workspace</span>
            </button>
          </div>
        )}
      </div>

      <div className="toolbar-group toolbar-right-group">
        <button
          className="btn hide-on-mobile"
          onClick={() => void saveNow({ manual: true })}
          title="Save Project (Ctrl+S)"
        >
          <Save size={14} /> Save
        </button>
        <button
          className="btn btn-icon hide-on-mobile"
          onClick={undo}
          disabled={undoStack.length === 0}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 size={14} />
        </button>
        <button
          className="btn btn-icon hide-on-mobile"
          onClick={redo}
          disabled={redoStack.length === 0}
          title="Redo (Ctrl+Shift+Z)"
        >
          <Redo2 size={14} />
        </button>

        <span className="toolbar-divider hide-on-mobile" />

        <button
          className="btn"
          data-testid="add-workspace-btn"
          onClick={() => setShowWorkspaceSetupModal(true, null)}
          title="Create Product Print Workspace"
        >
          <PlusSquare size={14} color="#c81d25" />
          <span className="hide-below-1180">Add </span>
          <span>Workspace</span>
        </button>

        {/* Categorized Design Menu (Full Design + Page Design Settings) */}
        <div className="toolbar-dropdown-wrap hide-on-mobile">
          <button
            type="button"
            className="btn"
            data-testid="catalog-menu-design"
            onClick={() => toggleMenu('design')}
            title="Full Design & Page Settings"
          >
            <SlidersHorizontal size={14} color="#d9242b" />
            <span>Design</span>
            <ChevronDown size={12} />
          </button>
          {openMenu === 'design' && (
            <div className="toolbar-dropdown-menu">
              <button
                type="button"
                className="toolbar-dropdown-item"
                data-testid="full-design-btn"
                onClick={() => {
                  setOpenMenu(null);
                  setShowDesignSettingsModal(true, 'fullDesign');
                }}
              >
                <span>Full Design — Typography &amp; Colors</span>
                <SlidersHorizontal size={13} color="#d9242b" />
              </button>
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => {
                  setOpenMenu(null);
                  setShowDesignSettingsModal(true, 'background');
                }}
              >
                <span>Design Settings &amp; Fonts</span>
                <Settings size={13} />
              </button>
            </div>
          )}
        </div>

        {/* Categorized View Menu (Book Preview, Page Preview, Zoom) */}
        <div className="toolbar-dropdown-wrap hide-on-mobile">
          <button
            type="button"
            className="btn"
            data-testid="catalog-menu-view"
            onClick={() => toggleMenu('view')}
            title="Book Preview, Page Preview & Zoom Controls"
          >
            <Eye size={14} />
            <span>View ({Math.round(zoom * 100)}%)</span>
            <ChevronDown size={12} />
          </button>
          {openMenu === 'view' && (
            <div className="toolbar-dropdown-menu">
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => {
                  setOpenMenu(null);
                  if (project) navigate(`/preview/${encodeURIComponent(project.id)}`);
                }}
              >
                <span>Book Preview</span>
                <BookOpen size={13} />
              </button>
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => {
                  setPreviewMode(!previewMode);
                  setOpenMenu(null);
                }}
              >
                <span>{previewMode ? 'Exit Page Preview' : 'Page Preview Mode'}</span>
                <Eye size={13} />
              </button>
              <div className="toolbar-dropdown-sep" />
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => {
                  setZoom(zoom, true);
                  setOpenMenu(null);
                }}
              >
                <span>Fit Page to Screen</span>
                <span>{fitMode ? 'Active' : ''}</span>
              </button>
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => {
                  setZoom(1, false);
                  setOpenMenu(null);
                }}
              >
                <span>Zoom 100% Actual Size</span>
              </button>
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => setZoom(zoom + 0.1, false)}
              >
                <span>Zoom In (+)</span>
                <ZoomIn size={13} />
              </button>
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => setZoom(zoom - 0.1, false)}
              >
                <span>Zoom Out (-)</span>
                <ZoomOut size={13} />
              </button>
            </div>
          )}
        </div>

        {/* Grouped Import & Catalog Tools Menu */}
        <div className="toolbar-dropdown-wrap hide-on-mobile">
          <button
            type="button"
            className="btn"
            data-testid="catalog-tools-menu"
            onClick={() => toggleMenu('tools')}
            title="Import, PDF Alternatives, Research Report & Theme"
          >
            <Wrench size={14} />
            <span>Tools</span>
            <ChevronDown size={12} />
          </button>
          {openMenu === 'tools' && (
            <div className="toolbar-dropdown-menu">
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenBulkImport();
                }}
              >
                <span>Bulk Product Import</span>
                <FolderUp size={13} />
              </button>
              <button
                type="button"
                className="toolbar-dropdown-item"
                data-testid="pdf-alternatives-btn"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenPdfAlternatives();
                }}
              >
                <span>Official PDF Alternatives</span>
                <ShieldCheck size={13} color="#15803d" />
              </button>
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenResearchReport();
                }}
              >
                <span>Pharmaceutical Research Report</span>
                <FileSpreadsheet size={13} />
              </button>
              <div className="toolbar-dropdown-sep" />
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => {
                  setUiTheme(uiTheme === 'light' ? 'dark' : 'light');
                  setOpenMenu(null);
                }}
              >
                <span>Switch to {uiTheme === 'light' ? 'Dark' : 'Light'} UI Theme</span>
                {uiTheme === 'light' ? <Moon size={13} /> : <Sun size={13} />}
              </button>
              <button
                type="button"
                className="toolbar-dropdown-item"
                onClick={() => {
                  const nextMuted = toggleSoundMuted();
                  setOpenMenu(null);
                  notify.info(nextMuted ? 'Sounds muted' : 'Sounds enabled');
                }}
              >
                <span>{soundMuted ? 'Unmute UI Sounds' : 'Mute UI Sounds'}</span>
                {soundMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              </button>
            </div>
          )}
        </div>

        <button
          className="btn btn-primary"
          onClick={() => onOpenExport('pdf')}
          title="Export PDF or 300 DPI Images"
        >
          <FileText size={14} />
          <span>Export</span>
        </button>

        <button
          className="btn btn-icon"
          title="Toggle Properties Inspector"
          onClick={onToggleRightDrawer}
        >
          <PanelRight size={15} />
        </button>
      </div>
    </header>
  );
};
