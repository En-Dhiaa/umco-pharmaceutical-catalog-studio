import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { WorkspaceExportRequest } from '@shared/types';
import { api } from '../../api/client';
import { notify } from '../../utils/notify';
import { useCatalogStore } from '../../store/catalogStore';
import { buildWorkspaceLayoutPlan } from '../../utils/workspaceEngine';
import { ProductOverviewWorkspaceRenderer } from '../print/ProductOverviewWorkspaceRenderer';

export const WorkspaceExportModal: React.FC = () => {
  const {
    project,
    activeWorkspaceId,
    activeWorkspacePageIndex,
    showWorkspaceExportModal,
    showWorkspacePreviewModal,
    setShowWorkspaceExportModal,
    setShowWorkspacePreviewModal,
  } = useCatalogStore();

  const isOpen = showWorkspaceExportModal || showWorkspacePreviewModal;

  const workspace = useMemo(
    () =>
      (project?.workspaces || []).find((w) => w.id === activeWorkspaceId) || null,
    [project, activeWorkspaceId]
  );

  const plan = useMemo(() => {
    if (!project || !workspace) return null;
    return buildWorkspaceLayoutPlan(project, workspace);
  }, [project, workspace]);

  const [format, setFormat] =
    useState<WorkspaceExportRequest['format']>('pdf');
  const [scope, setScope] = useState<WorkspaceExportRequest['scope']>('all');
  const [dpi, setDpi] = useState<number>(300);
  const [jpgQuality, setJpgQuality] = useState(92);
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [fileName, setFileName] = useState('');
  const [previewZoom, setPreviewZoom] = useState(0.55);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !workspace) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setFileName(workspace.name);
    setPreviewZoom(workspace.pageSize === 'A3' ? 0.42 : 0.62);
  }, [isOpen, workspace]);

  if (!isOpen || !project || !workspace || !plan) return null;

  const closeAll = () => {
    setShowWorkspaceExportModal(false);
    setShowWorkspacePreviewModal(false);
  };

  const canTransparentPng =
    (format === 'png' || format === 'images-zip') &&
    workspace.design.backgroundMode === 'transparent';

  const handleExport = async () => {
    setExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await api.exportWorkspace({
        projectId: project.id,
        workspaceId: workspace.id,
        format,
        scope,
        currentPageIndex: activeWorkspacePageIndex,
        dpi,
        jpgQuality,
        transparentBackground: canTransparentPng ? transparentBackground : false,
        fileName: fileName.trim() || workspace.name,
        liveWorkspaceSnapshot: workspace,
        liveProjectSnapshot: project,
      });

      const url = URL.createObjectURL(res.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      const msg = `Exported ${res.pageCount} workspace ${res.pageCount === 1 ? 'page' : 'pages'} as ${res.fileName}`;
      setSuccessMsg(msg);
      notify.success('Workspace export ready', msg, { nativeWhenHidden: true });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Workspace export failed';
      setErrorMsg(msg);
      notify.error('Workspace export failed', msg, { nativeWhenHidden: true });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={closeAll}>
      <div
        className="modal-card"
        data-testid="workspace-preview-export-modal"
        style={{ maxWidth: 1080, width: '95vw', maxHeight: '92vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 style={{ margin: 0 }}>
              Workspace Preview & Export — {workspace.name}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#6b7280' }}>
              {workspace.pageSize} {workspace.orientation} ({plan.capacity.pageWidthMm} ×{' '}
              {plan.capacity.pageHeightMm} mm) · {plan.products.length} products ·{' '}
              {plan.pages.length} {plan.pages.length === 1 ? 'page' : 'pages'} ·
              Planning guides & alternatives excluded
            </p>
          </div>
          <button type="button" className="btn btn-icon" onClick={closeAll}>
            <X size={16} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{
            display: 'grid',
            gridTemplateColumns: '1.5fr 320px',
            gap: 16,
            overflow: 'hidden',
            flex: 1,
          }}
        >
          {/* Left: High-fidelity Print Preview Canvas */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              background: '#e5e7eb',
              borderRadius: 8,
              border: '1px solid #d1d5db',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 12px',
                background: '#f9fafb',
                borderBottom: '1px solid #e5e7eb',
                fontSize: 12,
              }}
            >
              <span>Live Print Preview (Export Mode — Guides Hidden)</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setPreviewZoom((z) => Math.max(0.2, Number((z - 0.1).toFixed(2))))
                  }
                >
                  <ZoomOut size={13} />
                </button>
                <span style={{ minWidth: 42, textAlign: 'center', fontWeight: 600 }}>
                  {Math.round(previewZoom * 100)}%
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setPreviewZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))
                  }
                >
                  <ZoomIn size={13} />
                </button>
              </div>
            </div>

            <div
              style={{
                flex: 1,
                overflow: 'auto',
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 20,
              }}
            >
              {plan.pages.map((pagePlan) => (
                <div
                  key={`ws-preview-${pagePlan.pageIndex}`}
                  style={{
                    width: plan.capacity.pageWidthPx * previewZoom,
                    height: plan.capacity.pageHeightPx * previewZoom,
                    flexShrink: 0,
                    position: 'relative',
                    boxShadow: '0 8px 28px rgba(0,0,0,0.18)',
                    background: '#fff',
                  }}
                >
                  <div
                    style={{
                      transform: `scale(${previewZoom})`,
                      transformOrigin: 'top left',
                      width: plan.capacity.pageWidthPx,
                      height: plan.capacity.pageHeightPx,
                    }}
                  >
                    <ProductOverviewWorkspaceRenderer
                      project={project}
                      workspace={workspace}
                      pagePlan={pagePlan}
                      capacity={plan.capacity}
                      totalPages={plan.pages.length}
                      isExportMode={true}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Export Settings */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
            <div className="field-row">
              <label className="field-label">Export Format</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(
                  [
                    ['pdf', `Export Workspace to PDF (${workspace.pageSize})`],
                    ['png', 'Export as High-Res PNG (300 DPI)'],
                    ['jpg', 'Export as High-Res JPG (300 DPI)'],
                    ['images-zip', 'Export All Workspace Pages (ZIP)'],
                  ] as const
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    data-testid={`ws-export-format-${fmt}`}
                    className={`btn ${format === fmt ? 'btn-active' : ''}`}
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => setFormat(fmt)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-row">
              <label className="field-label">Page Scope</label>
              <div className="field-grid-2">
                <button
                  type="button"
                  className={`btn btn-sm ${scope === 'all' ? 'btn-active' : ''}`}
                  onClick={() => setScope('all')}
                >
                  All Pages ({plan.pages.length})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${scope === 'current' ? 'btn-active' : ''}`}
                  onClick={() => setScope('current')}
                >
                  Current Page ({activeWorkspacePageIndex + 1})
                </button>
              </div>
            </div>

            <div className="field-row">
              <label className="field-label">Image Resolution (DPI)</label>
              <div style={{ display: 'flex', gap: 6 }}>
                {[150, 300, 600].map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`btn btn-sm ${dpi === val ? 'btn-active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setDpi(val)}
                  >
                    {val} DPI
                  </button>
                ))}
              </div>
            </div>

            {format === 'jpg' && (
              <div className="field-row">
                <label className="field-label">JPG Quality ({jpgQuality}%)</label>
                <input
                  type="range"
                  min={60}
                  max={100}
                  value={jpgQuality}
                  onChange={(e) => setJpgQuality(Number(e.target.value))}
                />
              </div>
            )}

            {canTransparentPng && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={transparentBackground}
                  onChange={(e) => setTransparentBackground(e.target.checked)}
                />
                Export Transparent PNG Background
              </label>
            )}

            <div className="field-row">
              <label className="field-label">Output File Name</label>
              <input
                className="input"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="umco-workspace"
              />
            </div>

            {errorMsg && (
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  fontSize: 12,
                }}
              >
                <AlertCircle size={15} /> {errorMsg}
              </div>
            )}

            {successMsg && (
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  fontSize: 12,
                }}
              >
                <CheckCircle2 size={15} /> {successMsg}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={closeAll}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            data-testid="ws-export-run-btn"
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            {exporting ? (
              <>
                <Loader2 size={14} className="spin" /> Rendering...
              </>
            ) : (
              <>
                <Download size={14} /> Download Export
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
