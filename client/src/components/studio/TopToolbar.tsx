import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderUp,
  Image as ImageIcon,
  Maximize2,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';

interface TopToolbarProps {
  onOpenProjectManager: () => void;
  onOpenBulkImport: () => void;
  onOpenPdfAlternatives: () => void;
  onOpenResearchReport: () => void;
  onOpenExport: (defaultFormat: 'pdf' | 'png') => void;
  onToggleLeftDrawer: () => void;
  onToggleRightDrawer: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  onOpenProjectManager,
  onOpenBulkImport,
  onOpenPdfAlternatives,
  onOpenResearchReport,
  onOpenExport,
  onToggleLeftDrawer,
  onToggleRightDrawer,
}) => {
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
    saveNow,
    undo,
    redo,
    setZoom,
    setPreviewMode,
    setShowDesignSettingsModal,
  } = useCatalogStore();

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

  return (
    <header className="studio-toolbar">
      <div className="toolbar-group">
        <button
          className="btn btn-icon"
          title="Toggle Sidebar"
          onClick={onToggleLeftDrawer}
        >
          <PanelLeft size={15} />
        </button>

        <div className="brand-mark">
          <span className="brand-pill">UMCO</span>
          <span className="brand-title">Pharmaceutical Catalog Studio</span>
        </div>

        <button
          className="project-name-btn"
          title="Manage Projects"
          onClick={onOpenProjectManager}
        >
          <FolderOpen size={14} color="#d9242b" />
          <span>{project?.name || 'Loading...'}</span>
        </button>

        <div className="hide-on-mobile">{renderSaveBadge()}</div>
      </div>

      <div className="toolbar-group hide-on-mobile">
        <button
          className="btn"
          onClick={() => void saveNow()}
          title="Save Project (Ctrl+S)"
        >
          <Save size={14} /> Save Project
        </button>
        <button
          className="btn btn-icon"
          onClick={undo}
          disabled={undoStack.length === 0}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 size={14} />
        </button>
        <button
          className="btn btn-icon"
          onClick={redo}
          disabled={redoStack.length === 0}
          title="Redo (Ctrl+Shift+Z)"
        >
          <Redo2 size={14} />
        </button>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            borderLeft: '1px solid #e2e8f0',
            paddingLeft: 8,
            marginLeft: 4,
          }}
        >
          <button
            className="btn btn-icon"
            onClick={() => setZoom(zoom - 0.1, false)}
            title="Zoom Out"
          >
            <ZoomOut size={14} />
          </button>
          <span
            style={{
              minWidth: 44,
              textAlign: 'center',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            className="btn btn-icon"
            onClick={() => setZoom(zoom + 0.1, false)}
            title="Zoom In"
          >
            <ZoomIn size={14} />
          </button>
          <button
            className={`btn btn-sm ${fitMode ? 'btn-active' : ''}`}
            onClick={() => setZoom(zoom, true)}
            title="Fit Page to Screen"
          >
            <Maximize2 size={12} /> Fit
          </button>
          <button
            className={`btn btn-sm ${!fitMode && Math.abs(zoom - 1) < 0.02 ? 'btn-active' : ''}`}
            onClick={() => setZoom(1, false)}
            title="Actual 100% Size"
          >
            100%
          </button>
        </div>
      </div>

      <div className="toolbar-group">
        <button
          className={`btn ${previewMode ? 'btn-active' : ''}`}
          onClick={() => setPreviewMode(!previewMode)}
          title="Toggle Clean Page Preview"
        >
          <Eye size={14} />
          <span className="hide-on-mobile">
            {previewMode ? 'Edit Mode' : 'Page Preview'}
          </span>
        </button>

        <button
          className="btn hide-on-mobile"
          onClick={() => {
            if (project) navigate(`/preview/${encodeURIComponent(project.id)}`);
          }}
          title="Open Full Book Preview"
        >
          <BookOpen size={14} /> Book Preview
        </button>

        <button
          className="btn hide-on-mobile"
          onClick={onOpenBulkImport}
          title="Bulk Product Import & Review Dashboard"
        >
          <FolderUp size={14} /> Bulk Import
        </button>

        <button
          className="btn hide-on-mobile"
          data-testid="pdf-alternatives-btn"
          onClick={onOpenPdfAlternatives}
          title="Import & Review Official PDF Alternatives"
        >
          <ShieldCheck size={14} color="#15803d" /> PDF Alternatives
        </button>

        <button
          className="btn hide-on-mobile"
          onClick={onOpenResearchReport}
          title="Internal Pharmaceutical Research Report"
        >
          <FileSpreadsheet size={14} /> Research Report
        </button>

        <button
          className="btn"
          onClick={() => setShowDesignSettingsModal(true)}
          title="Page Design Settings & Fonts"
        >
          <SlidersHorizontal size={14} />
          <span className="hide-on-mobile">Design Settings</span>
        </button>

        <button
          className="btn btn-primary"
          onClick={() => onOpenExport('pdf')}
          title="Export Print-Ready PDF"
        >
          <FileText size={14} />
          <span>Export PDF</span>
        </button>

        <button
          className="btn hide-on-mobile"
          onClick={() => onOpenExport('png')}
          title="Export High-Resolution Images"
        >
          <ImageIcon size={14} />
          <span>Export Images</span>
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
