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
import { AppMenuBar } from '../components/studio/AppMenuBar';
import { FilterSortToolbar } from '../components/studio/FilterSortToolbar';
import { LeftSidebar } from '../components/studio/LeftSidebar';
import { PropertiesPanel } from '../components/studio/PropertiesPanel';
import { DesignSettingsModal } from '../components/studio/DesignSettingsModal';
import { ExportModal } from '../components/studio/ExportModal';
import { CustomFieldsModal } from '../components/studio/CustomFieldsModal';
import { ShortcutsModal } from '../components/studio/ShortcutsModal';
import { ProjectManagerModal } from '../components/studio/ProjectManagerModal';
import { BulkImportModal } from '../components/studio/BulkImportModal';
import { PdfAlternativesModal } from '../components/studio/PdfAlternativesModal';
import { ResearchReportModal } from '../components/studio/ResearchReportModal';
import { WorkspaceModal } from '../components/studio/WorkspaceModal';
import { WorkspaceExportModal } from '../components/studio/WorkspaceExportModal';
import { WorkspaceActionModals } from '../components/studio/WorkspaceActionModals';
import { ToastHost } from '../components/common/ToastHost';
import { notify } from '../utils/notify';
import { PharmaceuticalCatalogPage } from '../components/print/PharmaceuticalCatalogPage';
import {
  ProductOverviewWorkspaceRenderer,
  type WorkspaceCardActionType,
} from '../components/print/ProductOverviewWorkspaceRenderer';
import {
  analyzePageLayout,
  getA4PixelSize,
  isCoverPage,
} from '../utils/layoutEngine';
import { buildWorkspaceLayoutPlan } from '../utils/workspaceEngine';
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
    saveProjectAs,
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
    setShowCustomFieldsModal,
    setShowShortcutsModal,
    setShowWorkspaceExportModal,
    setLeftTab,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterCustomFieldKey,
    filterCustomFieldValue,
    filterSortBy,
    viewMode,
    setViewMode,
    filteredPageIndex,
    setFilteredPageIndex,
    saveStatus,
    uiTheme,
    editorSurface,
    activeWorkspaceId,
    activeWorkspacePageIndex,
    selectedWorkspaceProductId,
    setEditorSurface,
    setActiveWorkspacePageIndex,
    setSelectedWorkspaceProductId,
    setWorkspaceInspectorTab,
    setWorkspaceActionModal,
    reorderWorkspaceManualProducts,
    updateWorkspace,
    updateWorkspaceCardOverride,
    duplicateWorkspaceCard,
    excludeProductFromWorkspace,
    removeProductFromWorkspace,
  } = useCatalogStore();

  const [projectManagerOpen, setProjectManagerOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [researchReportOpen, setResearchReportOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [pendingNavTarget, setPendingNavTarget] = useState<'catalog' | 'dashboard' | null>(null);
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
      let widthPx = getA4PixelSize().widthPx;
      let heightPx = getA4PixelSize().heightPx;
      if (editorSurface === 'workspace' && project) {
        const ws =
          (project.workspaces || []).find((w) => w.id === activeWorkspaceId) ||
          project.workspaces?.[0];
        if (ws) {
          const plan = buildWorkspaceLayoutPlan(project, ws);
          widthPx = plan.capacity.pageWidthPx;
          heightPx = plan.capacity.pageHeightPx;
        }
      }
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
  }, [fitMode, setZoom, editorSurface, project, activeWorkspaceId]);

  // Expose unsaved-state + save hook for desktop close-guard and warn on unload
  useEffect(() => {
    window.__umcoHasUnsaved = () =>
      useCatalogStore.getState().saveStatus === 'unsaved';
    window.__umcoSaveNow = () =>
      useCatalogStore.getState().saveNow({ manual: false });

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (useCatalogStore.getState().saveStatus === 'unsaved') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      delete window.__umcoHasUnsaved;
      delete window.__umcoSaveNow;
    };
  }, []);

  // Global Windows & Editor Keyboard Shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (mod && key === 's') {
        e.preventDefault();
        if (e.shiftKey) {
          const st = useCatalogStore.getState();
          if (st.project) {
            const nextName = window.prompt(
              'Save project copy as:',
              `${st.project.name} - Copy`
            );
            if (nextName && nextName.trim()) {
              void saveProjectAs(nextName.trim()).catch((err) =>
                notify.error(
                  'Save As failed',
                  err instanceof Error ? err.message : 'Unable to save copy'
                )
              );
            }
          }
        } else {
          void saveNow({ manual: true });
        }
        return;
      }

      if (mod && key === 'p') {
        e.preventDefault();
        const st = useCatalogStore.getState();
        if (st.editorSurface === 'workspace' && st.activeWorkspaceId) {
          setShowWorkspaceExportModal(true);
        } else {
          setExportDefaultFormat('pdf');
          setExportDefaultScope('book');
          setShowExportModal(true);
        }
        return;
      }

      if (mod && key === 'o') {
        e.preventDefault();
        setProjectManagerOpen(true);
        return;
      }

      if (mod && key === 'n') {
        e.preventDefault();
        setProjectManagerOpen(true);
        setTimeout(() => {
          const inp = document.querySelector<HTMLInputElement>(
            'input[placeholder*="Catalog project name"]'
          );
          inp?.focus();
        }, 60);
        return;
      }

      if (isTextInput) return;

      if (mod && key === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if (mod && key === 'd') {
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
        const sel = st.selectedTarget;
        if (sel?.type === 'product' && pg) {
          const pl = pg.placements.find((x) => x.placementId === sel.placementId);
          const pr = st.project?.products.find((x) => x.id === sel.productId);
          if (pl?.locked || pr?.locked) {
            notify.warning(
              'Product locked',
              'Unlock this product before deleting it.'
            );
            return;
          }
          if (confirm('Remove the selected product row from this page?')) {
            removePlacement(pg.id, sel.placementId);
          }
        }
        return;
      }

      if (e.key === 'Escape') {
        selectTarget(null);
        setShowExportModal(false);
        setShowDesignSettingsModal(false);
        setShowCustomFieldsModal(false);
        setShowShortcutsModal(false);
        setProjectManagerOpen(false);
        setAboutOpen(false);
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    saveNow,
    saveProjectAs,
    undo,
    redo,
    duplicateProduct,
    duplicatePage,
    removePlacement,
    selectTarget,
    setShowExportModal,
    setShowWorkspaceExportModal,
    setShowDesignSettingsModal,
    setShowCustomFieldsModal,
    setShowShortcutsModal,
  ]);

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

  const activeWorkspace = useMemo(
    () =>
      editorSurface === 'workspace' && project
        ? (project.workspaces || []).find((w) => w.id === activeWorkspaceId) ||
          project.workspaces?.[0] ||
          null
        : null,
    [editorSurface, project, activeWorkspaceId]
  );

  const workspacePlan = useMemo(() => {
    if (!project || !activeWorkspace) return null;
    return buildWorkspaceLayoutPlan(project, activeWorkspace);
  }, [project, activeWorkspace]);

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

  const safeWorkspacePageIdx = workspacePlan
    ? Math.max(
        0,
        Math.min(activeWorkspacePageIndex, Math.max(0, workspacePlan.pages.length - 1))
      )
    : 0;

  const performSurfaceNav = (target: 'catalog' | 'dashboard') => {
    if (target === 'catalog') {
      setEditorSurface('catalog');
    } else {
      setProjectManagerOpen(true);
    }
  };

  const handleRequestNavigateSurface = (target: 'catalog' | 'dashboard') => {
    if (editorSurface === 'workspace' && saveStatus === 'unsaved') {
      setPendingNavTarget(target);
      return;
    }
    performSurfaceNav(target);
  };

  const handleWorkspaceCardAction = (
    action: WorkspaceCardActionType,
    instanceKey: string,
    productId: string
  ) => {
    if (!activeWorkspace || !workspacePlan) return;
    switch (action) {
      case 'editLayout':
        setSelectedWorkspaceProductId(instanceKey);
        setWorkspaceInspectorTab('layout');
        setMobileRightOpen(true);
        break;
      case 'changeImage':
        setSelectedWorkspaceProductId(instanceKey);
        setWorkspaceActionModal({ type: 'image', instanceKey, productId });
        break;
      case 'resize':
        setSelectedWorkspaceProductId(instanceKey);
        updateWorkspaceCardOverride(activeWorkspace.id, instanceKey, {
          customOverrideEnabled: true,
        });
        setWorkspaceInspectorTab('layout');
        setMobileRightOpen(true);
        break;
      case 'moveLeft':
      case 'moveRight': {
        const items = workspacePlan.pages.flatMap((pg) => pg.items || []);
        const idx = items.findIndex((it) => it.instanceKey === instanceKey);
        const targetIdx = action === 'moveLeft' ? idx - 1 : idx + 1;
        if (idx >= 0 && targetIdx >= 0 && targetIdx < items.length) {
          reorderWorkspaceManualProducts(
            activeWorkspace.id,
            instanceKey,
            items[targetIdx].instanceKey
          );
        }
        break;
      }
      case 'duplicate':
        duplicateWorkspaceCard(activeWorkspace.id, instanceKey);
        notify.info('Card duplicated', 'Added an extra display card in this workspace.');
        break;
      case 'exclude':
        excludeProductFromWorkspace(activeWorkspace.id, instanceKey);
        notify.info('Excluded from workspace', 'You can restore it anytime from Excluded Products.');
        break;
      case 'remove':
        removeProductFromWorkspace(activeWorkspace.id, instanceKey);
        break;
      case 'replace':
        setWorkspaceActionModal({ type: 'replace', instanceKey, productId });
        break;
      case 'toggleLock': {
        const curLocked = Boolean(activeWorkspace.cardOverrides?.[instanceKey]?.locked);
        updateWorkspaceCardOverride(activeWorkspace.id, instanceKey, {
          locked: !curLocked,
        });
        break;
      }
      case 'resetOverride':
        updateWorkspaceCardOverride(activeWorkspace.id, instanceKey, null);
        break;
      case 'editOriginalProduct':
        setEditorSurface('catalog');
        setLeftTab('products');
        break;
    }
  };

  return (
    <div className="studio-shell" data-theme={uiTheme}>
      <AppMenuBar
        onOpenNewProject={() => {
          setProjectManagerOpen(true);
          setTimeout(() => {
            const inp = document.querySelector<HTMLInputElement>(
              'input[placeholder*="Catalog project name"]'
            );
            inp?.focus();
          }, 60);
        }}
        onOpenProjectManager={() => setProjectManagerOpen(true)}
        onOpenPrintStudio={() => {
          if (editorSurface === 'workspace' && activeWorkspace) {
            setShowWorkspaceExportModal(true);
          } else {
            setExportDefaultFormat('pdf');
            setExportDefaultScope('book');
            setShowExportModal(true);
          }
        }}
        onOpenBulkImport={() => setBulkImportOpen(true)}
        onOpenPdfAlternatives={() => setShowPdfImportModal(true)}
        onOpenAbout={() => setAboutOpen(true)}
      />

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
        onRequestNavigateSurface={handleRequestNavigateSurface}
      />

      {editorSurface === 'catalog' && (
        <FilterSortToolbar
          onOpenExportFiltered={() => {
            setExportDefaultFormat('pdf');
            setExportDefaultScope('filtered');
            setShowExportModal(true);
          }}
        />
      )}

      <div className="studio-workspace">
        <LeftSidebar
          mobileOpen={mobileLeftOpen}
          onCloseMobile={() => setMobileLeftOpen(false)}
        />

        <main
          ref={stageRef}
          className="canvas-stage"
          onClick={() =>
            selectTarget({ type: isCoverPage(activePage) ? 'cover' : 'page' })
          }
          onDragOver={(e) => {
            if (
              !isCoverPage(activePage) &&
              e.dataTransfer.types.includes('application/umco-product-id')
            ) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            if (isCoverPage(activePage)) return;
            const prodId = e.dataTransfer.getData('application/umco-product-id');
            if (prodId && activePage) {
              e.preventDefault();
              addProductToPage(prodId, activePage.id);
            }
          }}
        >
          {editorSurface === 'workspace' && activeWorkspace && workspacePlan ? (
            <>
              {workspacePlan.capacity.isOverflowingSinglePage &&
                activeWorkspace.pageDistribution === 'single-page' && (
                  <div
                    className="canvas-warning-banner"
                    data-testid="workspace-capacity-banner"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <AlertTriangle size={16} />
                      <span>
                        Single-page capacity notice: {workspacePlan.products.length}{' '}
                        products exceed ideal comfortable density (recommended ~
                        {workspacePlan.capacity.estimatedCapacityPerPage} per sheet). All
                        products remain visible ({Math.round(workspacePlan.capacity.appliedScaleFactor * 100)}% scale).
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          updateWorkspace(activeWorkspace.id, (ws) => ({
                            ...ws,
                            design: {
                              ...ws.design,
                              cardGapMm: 1.5,
                              cardPaddingMm: 1.5,
                              imageDetailsGapMm: 1,
                            },
                          }))
                        }
                      >
                        Reduce Spacing
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          updateWorkspace(activeWorkspace.id, (ws) => ({
                            ...ws,
                            design: {
                              ...ws.design,
                              imageHeightMm: Math.max(12, ws.design.imageHeightMm - 5),
                              productNamePt: Math.max(7, ws.design.productNamePt - 1.5),
                              arabicDescPt: Math.max(6, ws.design.arabicDescPt - 1),
                            },
                          }))
                        }
                      >
                        Scale Elements
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          updateWorkspace(activeWorkspace.id, (ws) => ({
                            ...ws,
                            design: {
                              ...ws.design,
                              columns: Math.max(
                                ws.design.columns + 1,
                                workspacePlan.capacity.recommendedColumns
                              ),
                            },
                          }))
                        }
                      >
                        Use {workspacePlan.capacity.recommendedColumns} Columns
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          updateWorkspace(activeWorkspace.id, {
                            pageDistribution: 'multi-page',
                          })
                        }
                      >
                        Split Multi-Page
                      </button>
                    </div>
                  </div>
                )}

              {workspacePlan.pages.length > 1 && (
                <div
                  className="canvas-warning-banner"
                  style={{
                    background: '#f8fafc',
                    borderColor: '#cbd5e1',
                    color: '#1e293b',
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span>
                    Multi-Page Workspace: Sheet {safeWorkspacePageIdx + 1} of{' '}
                    {workspacePlan.pages.length} (
                    {workspacePlan.pages[safeWorkspacePageIdx]?.products.length || 0}{' '}
                    products on this page)
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={safeWorkspacePageIdx === 0}
                      onClick={() =>
                        setActiveWorkspacePageIndex(safeWorkspacePageIdx - 1)
                      }
                    >
                      Prev Sheet
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={safeWorkspacePageIdx >= workspacePlan.pages.length - 1}
                      onClick={() =>
                        setActiveWorkspacePageIndex(safeWorkspacePageIdx + 1)
                      }
                    >
                      Next Sheet
                    </button>
                  </div>
                </div>
              )}

              <div
                className="canvas-page-viewport"
                style={{
                  width: `${workspacePlan.capacity.pageWidthPx * zoom}px`,
                  height: `${workspacePlan.capacity.pageHeightPx * zoom}px`,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  className="canvas-paper-shadow"
                  style={{
                    width: `${workspacePlan.capacity.pageWidthPx}px`,
                    height: `${workspacePlan.capacity.pageHeightPx}px`,
                    transform: `scale(${zoom})`,
                  }}
                >
                  {workspacePlan.pages[safeWorkspacePageIdx] && (
                    <ProductOverviewWorkspaceRenderer
                      project={project}
                      workspace={activeWorkspace}
                      pagePlan={workspacePlan.pages[safeWorkspacePageIdx]}
                      capacity={workspacePlan.capacity}
                      totalPages={workspacePlan.pages.length}
                      interactive={!previewMode}
                      isExportMode={false}
                      selectedProductId={selectedWorkspaceProductId}
                      onSelectProduct={(pid) => {
                        setSelectedWorkspaceProductId(pid || null);
                        if (pid && window.innerWidth <= 1180) {
                          setMobileRightOpen(true);
                        }
                      }}
                      onReorderManualProduct={(dragId, dropId) =>
                        reorderWorkspaceManualProducts(
                          activeWorkspace.id,
                          dragId,
                          dropId
                        )
                      }
                      onCardAction={handleWorkspaceCardAction}
                    />
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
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
            </>
          )}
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
      <WorkspaceModal />
      <WorkspaceExportModal />
      <WorkspaceActionModals />
      <CustomFieldsModal />
      <ShortcutsModal />

      {aboutOpen && (
        <div className="modal-backdrop" onClick={() => setAboutOpen(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 style={{ margin: 0 }}>About UMCO Catalog Studio</h2>
            </div>
            <div className="modal-body" style={{ fontSize: 13, lineHeight: 1.55 }}>
              <strong>UMCO Pharmaceutical Catalog Studio v1.2.0</strong>
              <p style={{ margin: '6px 0' }}>
                Professional Multi-Page Pharmaceutical Catalog Designer, Smart Organizer &amp; PDF Publishing System.
              </p>
              <p style={{ margin: '6px 0', color: 'var(--text-muted)' }}>
                Developed by En-Dhiaa &bull; &copy; 2026 UMCO PHARM
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setAboutOpen(false)}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingNavTarget && (
        <div
          className="modal-backdrop"
          onClick={() => setPendingNavTarget(null)}
        >
          <div
            className="modal-card"
            data-testid="unsaved-nav-warning-modal"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 style={{ margin: 0 }}>Unsaved Changes in Workspace</h2>
            </div>
            <div className="modal-body" style={{ fontSize: 13 }}>
              You have unsaved changes in{' '}
              <strong>{activeWorkspace?.name || 'Product Print Workspace'}</strong>. Save to
              database before switching? Your live workspace edits stay preserved in this session.
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn"
                onClick={() => setPendingNavTarget(null)}
              >
                Stay Here
              </button>
              <button
                type="button"
                className="btn"
                data-testid="unsaved-keep-session-btn"
                onClick={() => {
                  const dest = pendingNavTarget;
                  setPendingNavTarget(null);
                  performSurfaceNav(dest);
                }}
              >
                Switch (Keep Session)
              </button>
              <button
                type="button"
                className="btn btn-primary"
                data-testid="unsaved-save-continue-btn"
                onClick={async () => {
                  const dest = pendingNavTarget;
                  await saveNow();
                  setPendingNavTarget(null);
                  performSurfaceNav(dest);
                }}
              >
                Save &amp; Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Non-Intrusive Application Footer (Section 8) */}
      <footer className="studio-app-footer no-print" data-testid="studio-app-footer">
        <span>
          <strong>UMCO Catalog</strong> • Studio v1.2.1 •{' '}
          {editorSurface === 'workspace' && activeWorkspace
            ? `Product Print Workspace: ${activeWorkspace.name}`
            : `Catalog Book (${project.pages.length} pages)`}
        </span>
        <span>
          Developed by <strong>En-Dhiaa</strong> • &copy; 2026 UMCO PHARM
        </span>
      </footer>
      <ToastHost />
    </div>
  );
};
