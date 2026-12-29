import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import { getExportPaperDimensionsMm } from '@shared/defaults';
import type {
  ExportOrientation,
  ExportPaperSize,
  ExportRequest,
} from '@shared/types';
import { api } from '../../api/client';
import { notify } from '../../utils/notify';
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
import { PharmaceuticalCatalogPage } from '../print/PharmaceuticalCatalogPage';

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
    filterCustomFieldKey,
    filterCustomFieldValue,
    filterSortBy,
  } = useCatalogStore();

  const [format, setFormat] = useState<ExportRequest['format']>(defaultFormat);
  const [scope, setScope] = useState<ExportRequest['scope']>(defaultScope);
  const [paperSize, setPaperSize] = useState<ExportPaperSize>('A4');
  const [orientation, setOrientation] = useState<ExportOrientation>('portrait');
  const [customWidthMm, setCustomWidthMm] = useState(210);
  const [customHeightMm, setCustomHeightMm] = useState(297);
  const [dpiPreset, setDpiPreset] = useState<'150' | '300' | '600' | 'custom'>('300');
  const [customDpi, setCustomDpi] = useState(300);
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([]);
  const [pageRange, setPageRange] = useState('1');
  const [jpgQuality, setJpgQuality] = useState(92);
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [useCustomMargins, setUseCustomMargins] = useState(false);
  const [marginTopMm, setMarginTopMm] = useState(4);
  const [marginRightMm, setMarginRightMm] = useState(4);
  const [marginBottomMm, setMarginBottomMm] = useState(4);
  const [marginLeftMm, setMarginLeftMm] = useState(4);
  const [bgOverrideMode, setBgOverrideMode] = useState<'default' | 'white' | 'custom'>('default');
  const [bgOverrideColor, setBgOverrideColor] = useState('#ffffff');
  const [embedFonts, setEmbedFonts] = useState(true);
  const [preserveVectorText, setPreserveVectorText] = useState(true);
  const [previewSlotIdx, setPreviewSlotIdx] = useState(0);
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
      customFieldKey: filterCustomFieldKey,
      customFieldValue: filterCustomFieldValue,
    });
    return sortProducts(matched, filterSortBy, project);
  }, [
    project,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterCustomFieldKey,
    filterCustomFieldValue,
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
      setMarginTopMm(project.design.marginTopMm);
      setMarginRightMm(project.design.marginRightMm);
      setMarginBottomMm(project.design.marginBottomMm);
      setMarginLeftMm(project.design.marginLeftMm);
      setPreviewSlotIdx(Math.max(0, Math.min(activePageIndex, project.pages.length - 1)));
    }
  }, [defaultFormat, defaultScope, showExportModal, project, activePageIndex]);

  const previewProject = useMemo(() => {
    if (!project) return null;
    const base = scope === 'filtered' && filteredSnapshot ? filteredSnapshot : project;
    const bgColor =
      bgOverrideMode === 'white'
        ? '#ffffff'
        : bgOverrideMode === 'custom'
          ? bgOverrideColor
          : undefined;
    if (!useCustomMargins && !bgColor) return base;
    return {
      ...base,
      design: {
        ...base.design,
        ...(useCustomMargins
          ? {
              marginTopMm,
              marginRightMm,
              marginBottomMm,
              marginLeftMm,
            }
          : {}),
        ...(bgColor
          ? {
              background: {
                ...base.design.background,
                mode: 'solid' as const,
                color: bgColor,
              },
            }
          : {}),
      },
    };
  }, [
    project,
    scope,
    filteredSnapshot,
    useCustomMargins,
    marginTopMm,
    marginRightMm,
    marginBottomMm,
    marginLeftMm,
    bgOverrideMode,
    bgOverrideColor,
  ]);

  if (!showExportModal || !project || !previewProject) return null;

  const canTransparentPng =
    (format === 'png' || format === 'images-zip') &&
    previewProject.design.background.mode === 'transparent';

  const effectiveDpi =
    dpiPreset === 'custom'
      ? Math.max(72, Math.min(1200, customDpi || 300))
      : Number(dpiPreset);

  const dimsMm = getExportPaperDimensionsMm(
    paperSize,
    orientation,
    customWidthMm,
    customHeightMm
  );
  const pixelWidth = Math.round((dimsMm.widthMm / 25.4) * effectiveDpi);
  const pixelHeight = Math.round((dimsMm.heightMm / 25.4) * effectiveDpi);

  const productPagesCount = project.pages.filter((p) => !isCoverPage(p)).length;
  const coverCount = project.pages.length - productPagesCount;

  const resolvedPreviewPages =
    scope === 'current'
      ? [project.pages[activePageIndex] || project.pages[0]]
      : scope === 'selected'
        ? project.pages.filter((p) => selectedPageIds.includes(p.id))
        : previewProject.pages;

  const pageCountEstimate = Math.max(
    1,
    scope === 'range'
      ? pageRange
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean).length
      : resolvedPreviewPages.length
  );

  // Heuristic file size estimation based on page count, DPI & format
  const perPageKb =
    format === 'pdf'
      ? 340
      : format === 'jpg'
        ? Math.round((pixelWidth * pixelHeight) / 38000)
        : Math.round((pixelWidth * pixelHeight) / 14000);
  const estTotalKb = Math.max(80, pageCountEstimate * Math.max(90, perPageKb));
  const estSizeLabel =
    estTotalKb >= 1024
      ? `~${(estTotalKb / 1024).toFixed(1)} MB`
      : `~${estTotalKb} KB`;

  const safePreviewPage =
    resolvedPreviewPages[Math.min(previewSlotIdx, Math.max(0, resolvedPreviewPages.length - 1))] ||
    previewProject.pages[0];
  const safePreviewPageIndex = Math.max(
    0,
    previewProject.pages.findIndex((p) => p.id === safePreviewPage?.id)
  );

  const previewZoom = Math.min(310 / ((dimsMm.widthMm * 96) / 25.4), 400 / ((dimsMm.heightMm * 96) / 25.4));

  const handleExport = async () => {
    setExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const isFilteredScope = scope === 'filtered' && filteredSnapshot;
      const bgOverride =
        bgOverrideMode === 'white'
          ? '#ffffff'
          : bgOverrideMode === 'custom'
            ? bgOverrideColor
            : undefined;
      const result = await api.exportCatalog({
        projectId: project.id,
        format,
        scope: isFilteredScope ? 'book' : scope,
        currentPageIndex: activePageIndex,
        selectedPageIds,
        pageRange,
        paperSize,
        orientation,
        customWidthMm: paperSize === 'custom' ? customWidthMm : undefined,
        customHeightMm: paperSize === 'custom' ? customHeightMm : undefined,
        dpi: effectiveDpi,
        jpgQuality,
        transparentBackground: canTransparentPng ? transparentBackground : false,
        marginOverrideMm: useCustomMargins
          ? {
              top: marginTopMm,
              right: marginRightMm,
              bottom: marginBottomMm,
              left: marginLeftMm,
            }
          : undefined,
        backgroundColorOverride: bgOverride,
        embedFonts,
        preserveVectorText,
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

      const msg = `Exported ${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'} (${paperSize} ${orientation} @ ${effectiveDpi} DPI) as ${result.fileName}`;
      setSuccessMsg(msg);
      notify.success('Print export complete', msg, { nativeWhenHidden: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      setErrorMsg(msg);
      notify.error('Export failed', msg, { nativeWhenHidden: true });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowExportModal(false)}>
      <div
        className="modal-card"
        data-testid="smart-print-modal"
        style={{ maxWidth: 960, width: '95vw', maxHeight: '92vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Printer size={16} color="#d9242b" />
            <div>
              <h2 style={{ margin: 0 }}>Smart Print Studio (Ctrl+P)</h2>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Playwright Chromium vector PDF &amp; high-DPI print renderer with live preview
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={() => setShowExportModal(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.15fr) minmax(280px, 0.85fr)',
            gap: 16,
            alignItems: 'start',
          }}
        >
          {/* Left Column: Print & Output Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field-row">
              <label className="field-label">Output Format</label>
              <div className="field-grid-2">
                {(
                  [
                    ['pdf', 'PDF (Vector & Fonts)'],
                    ['png', 'PNG Image'],
                    ['jpg', 'JPG Image'],
                    ['images-zip', 'All Pages ZIP (PNG)'],
                  ] as const
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    data-testid={`print-format-${fmt}`}
                    className={`btn btn-sm ${format === fmt ? 'btn-active' : ''}`}
                    onClick={() => setFormat(fmt)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-grid-2">
              <div className="field-row">
                <label className="field-label">Paper Size</label>
                <select
                  className="select"
                  data-testid="print-paper-size-select"
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as ExportPaperSize)}
                >
                  <option value="A4">A4 (210 × 297 mm)</option>
                  <option value="A3">A3 (297 × 420 mm)</option>
                  <option value="Letter">US Letter (215.9 × 279.4 mm)</option>
                  <option value="Legal">US Legal (215.9 × 355.6 mm)</option>
                  <option value="custom">Custom Dimensions (mm)</option>
                </select>
              </div>

              <div className="field-row">
                <label className="field-label">Orientation</label>
                <div className="field-grid-2">
                  <button
                    type="button"
                    data-testid="print-orient-portrait"
                    className={`btn btn-sm ${orientation === 'portrait' ? 'btn-active' : ''}`}
                    onClick={() => setOrientation('portrait')}
                  >
                    Portrait
                  </button>
                  <button
                    type="button"
                    data-testid="print-orient-landscape"
                    className={`btn btn-sm ${orientation === 'landscape' ? 'btn-active' : ''}`}
                    onClick={() => setOrientation('landscape')}
                  >
                    Landscape
                  </button>
                </div>
              </div>
            </div>

            {paperSize === 'custom' && (
              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Custom Width (mm)</label>
                  <input
                    type="number"
                    min={80}
                    max={1200}
                    className="input"
                    value={customWidthMm}
                    onChange={(e) => setCustomWidthMm(Number(e.target.value) || 210)}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Custom Height (mm)</label>
                  <input
                    type="number"
                    min={80}
                    max={1200}
                    className="input"
                    value={customHeightMm}
                    onChange={(e) => setCustomHeightMm(Number(e.target.value) || 297)}
                  />
                </div>
              </div>
            )}

            <div className="field-row">
              <label className="field-label">Print Quality / Resolution (DPI)</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(['150', '300', '600', 'custom'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    data-testid={`print-dpi-${preset}`}
                    className={`btn btn-sm ${dpiPreset === preset ? 'btn-active' : ''}`}
                    onClick={() => setDpiPreset(preset)}
                  >
                    {preset === 'custom' ? 'Custom DPI' : `${preset} DPI`}
                  </button>
                ))}
                {dpiPreset === 'custom' && (
                  <input
                    type="number"
                    min={72}
                    max={1200}
                    data-testid="print-custom-dpi-input"
                    className="input"
                    style={{ width: 90, height: 28, fontSize: 12 }}
                    value={customDpi}
                    onChange={(e) => setCustomDpi(Number(e.target.value) || 300)}
                  />
                )}
              </div>
            </div>

            <div className="field-row">
              <label className="field-label">Print Scope</label>
              <div className="field-grid-2">
                {(
                  [
                    [
                      'book',
                      `Full Book (${productPagesCount}p${coverCount > 0 ? `+${coverCount}c` : ''})`,
                    ],
                    ['filtered', `Filtered (${filteredProducts.length})`],
                    ['current', `Current View (#${activePageIndex + 1})`],
                    ['selected', 'Selected Pages'],
                    ['range', 'Custom Range'],
                  ] as const
                ).map(([sc, label]) => (
                  <button
                    key={sc}
                    type="button"
                    disabled={sc === 'filtered' && filteredProducts.length === 0}
                    className={`btn btn-sm ${scope === sc ? 'btn-active' : ''}`}
                    onClick={() => {
                      setScope(sc);
                      setPreviewSlotIdx(0);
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
                <div className="prop-section-title">Select Pages</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 90, overflowY: 'auto' }}>
                  {project.pages.map((pg, idx) => {
                    const checked = selectedPageIds.includes(pg.id);
                    return (
                      <label
                        key={pg.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11.5,
                          padding: '3px 7px',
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
                            ? 'Front Cover'
                            : 'Back Cover'
                          : `P.${computeBookPageDisplayNumber(project.pages, idx, project.design)}`}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {scope === 'range' && (
              <div className="field-row">
                <label className="field-label">Page Range (e.g. 1-3, 5)</label>
                <input
                  className="input"
                  value={pageRange}
                  onChange={(e) => setPageRange(e.target.value)}
                  placeholder="1-3, 5"
                />
              </div>
            )}

            {/* Margins & Background */}
            <div className="prop-section" style={{ padding: 8 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={useCustomMargins}
                    onChange={(e) => setUseCustomMargins(e.target.checked)}
                  />
                  Override Page Margins (mm)
                </label>

                <select
                  className="select"
                  style={{ width: 'auto', height: 28, padding: '2px 8px', fontSize: 11.5 }}
                  value={bgOverrideMode}
                  onChange={(e) =>
                    setBgOverrideMode(e.target.value as 'default' | 'white' | 'custom')
                  }
                >
                  <option value="default">Background: Project Default</option>
                  <option value="white">Background: Pure White</option>
                  <option value="custom">Background: Custom Color</option>
                </select>
              </div>

              {bgOverrideMode === 'custom' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span style={{ fontSize: 11.5 }}>Background Color:</span>
                  <input
                    type="color"
                    value={bgOverrideColor}
                    onChange={(e) => setBgOverrideColor(e.target.value)}
                  />
                </div>
              )}

              {useCustomMargins && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: 6,
                    marginTop: 6,
                  }}
                >
                  {(
                    [
                      ['Top', marginTopMm, setMarginTopMm],
                      ['Right', marginRightMm, setMarginRightMm],
                      ['Bottom', marginBottomMm, setMarginBottomMm],
                      ['Left', marginLeftMm, setMarginLeftMm],
                    ] as Array<[string, number, React.Dispatch<React.SetStateAction<number>>]>
                  ).map(([lbl, val, setter]) => (
                    <div key={lbl} className="field-row">
                      <label className="field-label" style={{ fontSize: 10 }}>
                        {lbl}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        step="0.5"
                        className="input"
                        style={{ height: 26, fontSize: 11.5, padding: '2px 5px' }}
                        value={val}
                        onChange={(e) => setter(Number(e.target.value) || 0)}
                      />
                    </div>
                  ))}
                </div>
              )}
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

            {format === 'pdf' && (
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11.5 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={embedFonts}
                    onChange={(e) => setEmbedFonts(e.target.checked)}
                  />
                  Embed Custom Fonts
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={preserveVectorText}
                    onChange={(e) => setPreserveVectorText(e.target.checked)}
                  />
                  Preserve Selectable Vector Text
                </label>
              </div>
            )}

            {(format === 'png' || format === 'images-zip') && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11.5,
                  opacity:
                    previewProject.design.background.mode === 'transparent' ? 1 : 0.6,
                }}
              >
                <input
                  type="checkbox"
                  disabled={previewProject.design.background.mode !== 'transparent'}
                  checked={canTransparentPng && transparentBackground}
                  onChange={(e) => setTransparentBackground(e.target.checked)}
                />
                Transparent PNG Background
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
                  padding: 8,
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
                  padding: 8,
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

          {/* Right Column: Real Scaled Print Preview & Spec Summary */}
          <div
            className="prop-section"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
              padding: 12,
            }}
          >
            <div
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Eye size={13} color="#d9242b" /> Live Print Preview
              </span>
              {resolvedPreviewPages.length > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ height: 22, padding: '0 6px' }}
                    disabled={previewSlotIdx <= 0}
                    onClick={() => setPreviewSlotIdx((i) => Math.max(0, i - 1))}
                  >
                    ‹
                  </button>
                  <span style={{ fontSize: 11 }}>
                    {Math.min(previewSlotIdx + 1, resolvedPreviewPages.length)} /{' '}
                    {resolvedPreviewPages.length}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ height: 22, padding: '0 6px' }}
                    disabled={previewSlotIdx >= resolvedPreviewPages.length - 1}
                    onClick={() =>
                      setPreviewSlotIdx((i) =>
                        Math.min(resolvedPreviewPages.length - 1, i + 1)
                      )
                    }
                  >
                    ›
                  </button>
                </div>
              )}
            </div>

            {safePreviewPage && (
              <div
                style={{
                  width: `${Math.round(((dimsMm.widthMm * 96) / 25.4) * previewZoom)}px`,
                  height: `${Math.round(((dimsMm.heightMm * 96) / 25.4) * previewZoom)}px`,
                  overflow: 'hidden',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 8px 20px rgba(15, 23, 42, 0.14)',
                  background: '#fff',
                }}
              >
                <div
                  style={{
                    transform: `scale(${previewZoom})`,
                    transformOrigin: 'top left',
                    width: `${(210 * 96) / 25.4}px`,
                    height: `${(297 * 96) / 25.4}px`,
                  }}
                >
                  <PharmaceuticalCatalogPage
                    project={previewProject}
                    page={safePreviewPage}
                    pageIndex={safePreviewPageIndex}
                    interactive={false}
                    transparentBackground={canTransparentPng && transparentBackground}
                  />
                </div>
              </div>
            )}

            <div
              data-testid="print-estimate-summary"
              style={{
                width: '100%',
                background: 'var(--bg-panel)',
                border: '1px solid var(--border-color)',
                borderRadius: 7,
                padding: 8,
                fontSize: 11.5,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '4px 10px',
              }}
            >
              <span>
                <strong>Paper:</strong> {paperSize} ({dimsMm.widthMm}×{dimsMm.heightMm}mm)
              </span>
              <span>
                <strong>Pages:</strong> {pageCountEstimate}
              </span>
              <span>
                <strong>DPI:</strong> {effectiveDpi} DPI
              </span>
              <span>
                <strong>Output px:</strong> {pixelWidth}×{pixelHeight}
              </span>
              <span>
                <strong>Format:</strong> {format.toUpperCase()}
              </span>
              <span>
                <strong>Est. Size:</strong> {estSizeLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={() => setShowExportModal(false)}>
            Close
          </button>
          <button
            type="button"
            data-testid="print-generate-btn"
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
                <Download size={14} /> Generate &amp; Download
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
