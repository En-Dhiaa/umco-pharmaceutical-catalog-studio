import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Layers,
  Package,
  Sliders,
} from 'lucide-react';
import { useCatalogStore } from '../store/catalogStore';
import { TopToolbar } from '../components/studio/TopToolbar';
import { FilterSortToolbar } from '../components/studio/FilterSortToolbar';
import { LeftSidebar } from '../components/studio/LeftSidebar';
import { PropertiesPanel } from '../components/studio/PropertiesPanel';
import { DesignSettingsModal } from '../components/studio/DesignSettingsModal';
import { ExportModal } from '../components/studio/ExportModal';
import { ProjectManagerModal } from '../components/studio/ProjectManagerModal';
import { BulkImportModal } from '../components/studio/BulkImportModal';
import { PdfAlternativesModal } from '../components/studio/PdfAlternativesModal';
import { ResearchReportModal } from '../components/studio/ResearchReportModal';
import { PharmaceuticalCatalogPage } from '../components/print/PharmaceuticalCatalogPage';
import {
  analyzePageLayout,
  getA4PixelSize,
} from '../utils/layoutEngine';
import {
  buildFilteredProjectSnapshot,
  filterProducts,
  sortProducts,
} from '../utils/productFiltering';
import type { ExportRequest } from '@shared/types';

export const StudioPage: React.FC = () => {
  const { projectId } = useParams<{ projectId?: string }>();
  const {
    loading,
    error,
    project,
    activePageIndex,
    selectedTarget,
    zoom,
    fitMode,
    previewMode,
    bootstrap,
    selectTarget,
    setZoom,
    setActivePageIndex,
    saveNow,
    undo,
    redo,
    duplicateProduct,
    duplicatePage,
    removePlacement,
    addPage,
    movePlacementToPage,
    addProductToPage,
    updateHeader,
    updateProduct,
    setShowExportModal,
    setShowDesignSettingsModal,
    setShowPdfImportModal,
    showPdfImportModal,
    setLeftTab,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterSortBy,
    viewMode,
    setViewMode,
    filteredPageIndex,
    setFilteredPageIndex,
  } = useCatalogStore();

  const [projectManagerOpen, setProjectManagerOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [researchReportOpen, setResearchReportOpen] = useState(false);
  const [exportDefaultFormat, setExportDefaultFormat] = useState<'pdf' | 'png'>('pdf');
  const [exportDefaultScope, setExportDefaultScope] = useState<ExportRequest['scope']>('book');
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);
  const [cellOverflowIds, setCellOverflowIds] = useState<string[]>([]);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void bootstrap(projectId);
  }, [projectId, bootstrap]);

  // Fit-to-screen zoom calculation
  useEffect(() => {
    if (!fitMode) return;
    const el = stageRef.current;
    if (!el) return;
    const computeFit = () => {
      const { widthPx, heightPx } = getA4PixelSize();
      const pad = window.innerWidth <= 768 ? 24 : 56;
      const availW = Math.max(240, el.clientWidth - pad);
      const availH = Math.max(300, el.clientHeight - pad);
      const nextZoom = Math.min(availW / widthPx, availH / heightPx, 1.15);
      setZoom(Number(nextZoom.toFixed(2)), true);
    };
    computeFit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(computeFit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitMode, setZoom]);

  // Global keyboard shortcuts (disabled when typing in inputs)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveNow();
        return;
      }

      if (isTextInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const st = useCatalogStore.getState();
        if (st.selectedTarget?.type === 'product') {
          duplicateProduct(st.selectedTarget.productId);
        } else if (st.project?.pages[st.activePageIndex]) {
          duplicatePage(st.project.pages[st.activePageIndex].id);
        }
        return;
      }

      if (e.key === 'Delete') {
        const st = useCatalogStore.getState();
        const pg = st.project?.pages[st.activePageIndex];
        if (st.selectedTarget?.type === 'product' && pg) {
          if (confirm('Remove the selected product row from this page?')) {
            removePlacement(pg.id, st.selectedTarget.placementId);
          }
        }
        return;
      }

      if (e.key === 'Escape') {
        selectTarget(null);
        setShowExportModal(false);
        setShowDesignSettingsModal(false);
        setProjectManagerOpen(false);
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    saveNow,
    undo,
    redo,
    duplicateProduct,
    duplicatePage,
    removePlacement,
    selectTarget,
    setShowExportModal,
    setShowDesignSettingsModal,
  ]);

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

  if (loading) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 15,
          fontWeight: 600,
          color: '#334155',
        }}
      >
        Loading UMCO Pharmaceutical Catalog Studio...
      </div>
    );
  }

  if (error || !project) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          color: '#b91c1c',
        }}
      >
        <div>Error: {error || 'Unable to load catalog project.'}</div>
        <button className="btn btn-primary" onClick={() => void bootstrap()}>
          Retry
        </button>
      </div>
    );
  }

  const isFilteredView = viewMode === 'filtered' && filteredSnapshot !== null;
  const activeProjectForCanvas = isFilteredView ? filteredSnapshot : project;
  const safeFilteredIdx = isFilteredView
    ? Math.min(filteredPageIndex, Math.max(0, filteredSnapshot.pages.length - 1))
    : 0;
  const activePage = isFilteredView
    ? filteredSnapshot.pages[safeFilteredIdx]
    : project.pages[activePageIndex] || project.pages[0];
  const { widthPx, heightPx } = getA4PixelSize();
  const analysis = analyzePageLayout(activeProjectForCanvas, activePage);
  const hasAnyOverflow =
    analysis.isPageOverflowing || cellOverflowIds.length > 0;

  return (
    <div className="studio-shell">
      <TopToolbar
        onOpenProjectManager={() => setProjectManagerOpen(true)}
        onOpenBulkImport={() => setBulkImportOpen(true)}
        onOpenPdfAlternatives={() => setShowPdfImportModal(true)}
        onOpenResearchReport={() => setResearchReportOpen(true)}
        onOpenExport={(fmt) => {
          setExportDefaultFormat(fmt);
          setExportDefaultScope('book');
          setShowExportModal(true);
        }}
        onToggleLeftDrawer={() => setMobileLeftOpen((v) => !v)}
        onToggleRightDrawer={() => setMobileRightOpen((v) => !v)}
      />

      <FilterSortToolbar
        onOpenExportFiltered={() => {
          setExportDefaultFormat('pdf');
          setExportDefaultScope('filtered');
          setShowExportModal(true);
        }}
      />

      <div className="studio-workspace">
        <LeftSidebar
          mobileOpen={mobileLeftOpen}
          onCloseMobile={() => setMobileLeftOpen(false)}
        />

        <main
          ref={stageRef}
          className="canvas-stage"
          onClick={() => selectTarget({ type: 'page' })}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('application/umco-product-id')) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            const prodId = e.dataTransfer.getData('application/umco-product-id');
            if (prodId && activePage) {
              e.preventDefault();
              addProductToPage(prodId, activePage.id);
            }
          }}
        >
          {isFilteredView && (
            <div
              className="canvas-warning-banner"
              style={{
                background: '#eff6ff',
                borderColor: '#93c5fd',
                color: '#1e3a8a',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>
                  <strong>Filtered View (Read-Only):</strong> Showing{' '}
                  {filteredProducts.length} matched products across{' '}
                  {filteredSnapshot.pages.length}{' '}
                  {filteredSnapshot.pages.length === 1 ? 'page' : 'pages'}.
                  Complete saved book ({project.products.length} products) is untouched.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={safeFilteredIdx === 0}
                  onClick={() => setFilteredPageIndex(safeFilteredIdx - 1)}
                >
                  Prev
                </button>
                <span style={{ fontSize: 11.5, fontWeight: 700 }}>
                  {safeFilteredIdx + 1} / {filteredSnapshot.pages.length}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={safeFilteredIdx >= filteredSnapshot.pages.length - 1}
                  onClick={() => setFilteredPageIndex(safeFilteredIdx + 1)}
                >
                  Next
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setViewMode('book')}
                >
                  Back to Complete Book
                </button>
              </div>
            </div>
          )}

          {hasAnyOverflow && !previewMode && !isFilteredView && (
            <div className="canvas-warning-banner" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertTriangle size={16} />
                <span>
                  {analysis.isPageOverflowing
                    ? `Page overflow (${analysis.overflowAmountMm} mm over A4 height).`
                    : `${cellOverflowIds.length} product cell(s) have overflowing alternatives/text.`}
                </span>
              </div>
              {activePage.placements.length > 1 && (
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    const lastPl =
                      activePage.placements[activePage.placements.length - 1];
                    if (!lastPl) return;
                    const nextPage = project.pages[activePageIndex + 1];
                    if (nextPage) {
                      movePlacementToPage(
                        activePage.id,
                        lastPl.placementId,
                        nextPage.id
                      );
                    } else {
                      addPage();
                      const created =
                        useCatalogStore.getState().project?.pages.at(-1);
                      if (created) {
                        movePlacementToPage(
                          activePage.id,
                          lastPl.placementId,
                          created.id
                        );
                      }
                    }
                  }}
                >
                  Move Last Product to Next Page
                </button>
              )}
            </div>
          )}

          <div
            className="canvas-page-viewport"
            style={{
              width: `${widthPx * zoom}px`,
              height: `${heightPx * zoom}px`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="canvas-paper-shadow"
              style={{
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                transform: `scale(${zoom})`,
              }}
            >
              <PharmaceuticalCatalogPage
                project={activeProjectForCanvas}
                page={activePage}
                pageIndex={isFilteredView ? safeFilteredIdx : activePageIndex}
                interactive={!previewMode && !isFilteredView}
                selectedTarget={isFilteredView ? null : selectedTarget}
                onSelect={(target) => {
                  if (isFilteredView) return;
                  selectTarget(target);
                  if (window.innerWidth <= 1180) {
                    setMobileRightOpen(true);
                  }
                }}
                onInlineUpdateHeader={(arabicTitle) =>
                  updateHeader({ arabicTitle }, false)
                }
                onInlineUpdateProductField={(prodId, field, value) =>
                  updateProduct(prodId, { [field]: value })
                }
                onCellOverflowDetected={setCellOverflowIds}
              />
            </div>
          </div>
        </main>

        <PropertiesPanel
          mobileOpen={mobileRightOpen}
          onCloseMobile={() => setMobileRightOpen(false)}
        />
      </div>

      {/* Tablet/Mobile bottom control bar */}
      <div className="mobile-drawer-bar">
        <button
          className="btn btn-sm"
          onClick={() => {
            setLeftTab('pages');
            setMobileLeftOpen((v) => !v);
            setMobileRightOpen(false);
          }}
        >
          <Layers size={13} /> Pages
        </button>
        <button
          className="btn btn-sm"
          onClick={() => {
            setLeftTab('products');
            setMobileLeftOpen((v) => !v);
            setMobileRightOpen(false);
          }}
        >
          <Package size={13} /> Products
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            className="btn btn-sm"
            disabled={activePageIndex === 0}
            onClick={() => setActivePageIndex(activePageIndex - 1)}
          >
            <ChevronLeft size={13} />
          </button>
          <span style={{ fontSize: 12, fontWeight: 700 }}>
            {activePageIndex + 1}/{project.pages.length}
          </span>
          <button
            className="btn btn-sm"
            disabled={activePageIndex >= project.pages.length - 1}
            onClick={() => setActivePageIndex(activePageIndex + 1)}
          >
            <ChevronRight size={13} />
          </button>
        </div>
        <button
          className="btn btn-sm btn-primary"
          onClick={() => {
            setMobileRightOpen((v) => !v);
            setMobileLeftOpen(false);
          }}
        >
          <Sliders size={13} /> Edit
        </button>
      </div>

      <DesignSettingsModal />
      <ExportModal
        defaultFormat={exportDefaultFormat}
        defaultScope={exportDefaultScope}
      />
      <ProjectManagerModal
        open={projectManagerOpen}
        onClose={() => setProjectManagerOpen(false)}
      />
      <BulkImportModal
        open={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
      />
      <PdfAlternativesModal
        open={showPdfImportModal}
        onClose={() => setShowPdfImportModal(false)}
      />
      <ResearchReportModal
        open={researchReportOpen}
        onClose={() => setResearchReportOpen(false)}
      />
    </div>
  );
};
