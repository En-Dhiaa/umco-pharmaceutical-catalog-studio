import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Loader2, X } from 'lucide-react';
import { api } from '../../api/client';
import { useCatalogStore } from '../../store/catalogStore';
import {
  buildFilteredProjectSnapshot,
  filterProducts,
  sortProducts,
} from '../../utils/productFiltering';
import {
  computeBookPageDisplayNumber,
  isCoverPage,
} from '../../utils/layoutEngine';
import type { ExportRequest } from '@shared/types';

interface ExportModalProps {
  defaultFormat: 'pdf' | 'png';
  defaultScope?: ExportRequest['scope'];
}

export const ExportModal: React.FC<ExportModalProps> = ({
  defaultFormat,
  defaultScope = 'book',
}) => {
  const {
    project,
    activePageIndex,
    showExportModal,
    setShowExportModal,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterSortBy,
  } = useCatalogStore();

  const [format, setFormat] = useState<ExportRequest['format']>(defaultFormat);
  const [scope, setScope] = useState<ExportRequest['scope']>(defaultScope);
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([]);
  const [pageRange, setPageRange] = useState('1');
  const [jpgQuality, setJpgQuality] = useState(92);
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [fileName, setFileName] = useState('');
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    if (!project) return [];
    const matched = filterProducts(project.products, {
      query: searchProductQuery,
      formCategory: filterFormCategory,
      therapeuticCategory: filterTherapeuticCategory,
      subcategory: filterSubcategory,
    });
    return sortProducts(matched, filterSortBy, project);
  }, [
    project,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterSortBy,
  ]);

  const filteredSnapshot = useMemo(
    () => (project ? buildFilteredProjectSnapshot(project, filteredProducts) : null),
    [project, filteredProducts]
  );

  useEffect(() => {
    setFormat(defaultFormat);
    setScope(defaultScope);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (project) {
      setFileName(
        defaultScope === 'filtered' ? `${project.name} (Filtered)` : project.name
      );
      setSelectedPageIds(project.pages.map((p) => p.id));
    }
  }, [defaultFormat, defaultScope, showExportModal, project]);

  if (!showExportModal || !project) return null;

  const canTransparentPng =
    (format === 'png' || format === 'images-zip') &&
    project.design.background.mode === 'transparent';

  const productPagesCount = project.pages.filter((p) => !isCoverPage(p)).length;
  const coverCount = project.pages.length - productPagesCount;

  const handleExport = async () => {
    setExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const isFilteredScope = scope === 'filtered' && filteredSnapshot;
      const result = await api.exportCatalog({
        projectId: project.id,
        format,
        scope: isFilteredScope ? 'book' : scope,
        currentPageIndex: activePageIndex,
        selectedPageIds,
        pageRange,
        jpgQuality,
        transparentBackground: canTransparentPng ? transparentBackground : false,
        fileName: fileName.trim() || project.name,
        liveProjectSnapshot: isFilteredScope ? filteredSnapshot : project,
      });

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      setSuccessMsg(
        `Exported ${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'} as ${result.fileName}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowExportModal(false)}>
      <div
        className="modal-card"
        style={{ maxWidth: 560 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>Export Print-Ready Catalog</h2>
          <button
            className="btn btn-icon"
            onClick={() => setShowExportModal(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field-row">
            <label className="field-label">Export Format</label>
            <div className="field-grid-2">
              {(
                [
                  ['pdf', 'Print PDF (A4 Vector)'],
                  ['png', 'PNG Image (300 DPI)'],
                  ['jpg', 'JPG Image (300 DPI)'],
                  ['images-zip', 'All Pages ZIP (PNG)'],
                ] as const
              ).map(([fmt, label]) => (
                <button
                  key={fmt}
                  type="button"
                  className={`btn ${format === fmt ? 'btn-active' : ''}`}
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
              {(
                [
                  [
                    'book',
                    `Full Book (${productPagesCount} product pages${coverCount > 0 ? ` + ${coverCount} cover(s)` : ''})`,
                  ],
                  ['filtered', `Filtered Products (${filteredProducts.length} / ${filteredSnapshot?.pages.length || 1} pages)`],
                  ['current', `Current View (Slot ${activePageIndex + 1})`],
                  ['selected', 'Selected Pages'],
                  ['range', 'Custom Page Range'],
                ] as const
              ).map(([sc, label]) => (
                <button
                  key={sc}
                  type="button"
                  disabled={sc === 'filtered' && filteredProducts.length === 0}
                  className={`btn ${scope === sc ? 'btn-active' : ''}`}
                  onClick={() => {
                    setScope(sc);
                    if (sc === 'filtered') {
                      setFileName(`${project.name} (Filtered)`);
                    } else if (fileName.endsWith('(Filtered)')) {
                      setFileName(project.name);
                    }
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {scope === 'selected' && (
            <div className="prop-section">
              <div className="prop-section-title">Select Pages to Export</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {project.pages.map((pg, idx) => {
                  const checked = selectedPageIds.includes(pg.id);
                  return (
                    <label
                      key={pg.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 12,
                        padding: '4px 8px',
                        borderRadius: 5,
                        border: '1px solid #cbd5e1',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedPageIds((prev) =>
                            checked
                              ? prev.filter((x) => x !== pg.id)
                              : [...prev, pg.id]
                          )
                        }
                      />
                      {isCoverPage(pg)
                        ? pg.pageType === 'front-cover'
                          ? `Front Cover: ${pg.name}`
                          : `Back Cover: ${pg.name}`
                        : `Page ${computeBookPageDisplayNumber(project.pages, idx, project.design)}: ${pg.name}`}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {scope === 'range' && (
            <div className="field-row">
              <label className="field-label">
                Page Range (e.g., 1-2, 4)
              </label>
              <input
                className="input"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="1-3, 5"
              />
            </div>
          )}

          {format === 'jpg' && (
            <div className="field-row">
              <label className="field-label">
                JPG Quality ({jpgQuality}%)
              </label>
              <input
                type="range"
                min={60}
                max={100}
                value={jpgQuality}
                onChange={(e) => setJpgQuality(Number(e.target.value))}
              />
            </div>
          )}

          {(format === 'png' || format === 'images-zip') && (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                opacity:
                  project.design.background.mode === 'transparent' ? 1 : 0.6,
              }}
            >
              <input
                type="checkbox"
                disabled={project.design.background.mode !== 'transparent'}
                checked={canTransparentPng && transparentBackground}
                onChange={(e) => setTransparentBackground(e.target.checked)}
              />
              Export Transparent PNG (requires Transparent page background in Design Settings)
            </label>
          )}

          <div className="field-row">
            <label className="field-label">Output File Name</label>
            <input
              className="input"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="umco-catalog"
            />
          </div>

          {errorMsg && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                padding: 10,
                borderRadius: 6,
                fontSize: 12,
                display: 'flex',
                gap: 8,
              }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              style={{
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                color: '#065f46',
                padding: 10,
                borderRadius: 6,
                fontSize: 12,
                display: 'flex',
                gap: 8,
              }}
            >
              <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={() => setShowExportModal(false)}>
            Close
          </button>
          <button
            className="btn btn-primary"
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            {exporting ? (
              <>
                <Loader2 size={14} /> Rendering via Chromium...
              </>
            ) : (
              <>
                <Download size={14} /> Generate & Download
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
