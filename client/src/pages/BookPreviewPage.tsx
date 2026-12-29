import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Edit3, FileText, Layers, ZoomIn, ZoomOut } from 'lucide-react';
import { useCatalogStore } from '../store/catalogStore';
import { PharmaceuticalCatalogPage } from '../components/print/PharmaceuticalCatalogPage';
import {
  computeBookPageDisplayNumber,
  getA4PixelSize,
  isCoverPage,
} from '../utils/layoutEngine';
import {
  buildFilteredProjectSnapshot,
  filterProducts,
  sortProducts,
} from '../utils/productFiltering';
import { ExportModal } from '../components/studio/ExportModal';
import { ToastHost } from '../components/common/ToastHost';

export const BookPreviewPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const {
    project,
    loading,
    bootstrap,
    setActivePageIndex,
    setShowExportModal,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterCustomFieldKey,
    filterCustomFieldValue,
    filterSortBy,
    viewMode,
    setViewMode,
  } = useCatalogStore();
  const [zoom, setZoom] = useState(0.58);
  const [exportScope, setExportScope] = useState<'book' | 'filtered'>('book');

  useEffect(() => {
    if (!project || (projectId && project.id !== projectId)) {
      void bootstrap(projectId);
    }
  }, [projectId, project, bootstrap]);

  const hasActiveFilter =
    Boolean(searchProductQuery.trim()) ||
    filterFormCategory !== 'all' ||
    filterTherapeuticCategory !== 'all' ||
    filterSubcategory !== 'all' ||
    filterCustomFieldKey !== 'all';

  const displayProject = useMemo(() => {
    if (!project) return null;
    if (viewMode === 'filtered' || hasActiveFilter) {
      if (viewMode === 'filtered') {
        const matched = sortProducts(
          filterProducts(project.products, {
            query: searchProductQuery,
            formCategory: filterFormCategory,
            therapeuticCategory: filterTherapeuticCategory,
            subcategory: filterSubcategory,
            customFieldKey: filterCustomFieldKey,
            customFieldValue: filterCustomFieldValue,
          }),
          filterSortBy,
          project
        );
        return buildFilteredProjectSnapshot(project, matched);
      }
    }
    return project;
  }, [
    project,
    viewMode,
    hasActiveFilter,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterCustomFieldKey,
    filterCustomFieldValue,
    filterSortBy,
  ]);

  if (loading || !project || !displayProject) {
    return (
      <div style={{ padding: 40, textAlign: 'center', fontWeight: 600 }}>
        Loading Book Preview...
      </div>
    );
  }

  const { widthPx, heightPx } = getA4PixelSize();

  const productPagesCount = project.pages.filter((p) => !isCoverPage(p)).length;
  const coverCount = project.pages.length - productPagesCount;

  return (
    <div className="book-preview-shell">
      <header className="studio-toolbar" style={{ position: 'sticky', top: 0 }}>
        <div className="toolbar-group">
          <button
            className="btn"
            onClick={() => navigate(`/studio/${encodeURIComponent(project.id)}`)}
          >
            <ArrowLeft size={14} /> Back to Studio
          </button>
          <span style={{ fontWeight: 700, fontSize: 13.5 }}>
            {viewMode === 'filtered' ? 'Filtered Preview' : 'Complete Book Preview'} —{' '}
            {displayProject.name} (
            {viewMode === 'filtered'
              ? `${displayProject.pages.length} pages`
              : `${productPagesCount} product pages${coverCount > 0 ? ` + ${coverCount} cover(s)` : ''}`}
            )
          </span>
        </div>

        <div className="toolbar-group">
          {hasActiveFilter && (
            <div style={{ display: 'inline-flex', gap: 4 }}>
              <button
                type="button"
                className={`btn btn-sm ${viewMode === 'book' ? 'btn-active' : ''}`}
                onClick={() => setViewMode('book')}
              >
                <BookOpen size={12} /> Complete Book ({project.pages.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${viewMode === 'filtered' ? 'btn-active' : ''}`}
                onClick={() => setViewMode('filtered')}
              >
                <Layers size={12} /> Filtered View
              </button>
            </div>
          )}
          <button className="btn btn-icon" onClick={() => setZoom((z) => Math.max(0.25, z - 0.1))}>
            <ZoomOut size={14} />
          </button>
          <span style={{ minWidth: 42, textAlign: 'center', fontSize: 12, fontWeight: 600 }}>
            {Math.round(zoom * 100)}%
          </span>
          <button className="btn btn-icon" onClick={() => setZoom((z) => Math.min(1.2, z + 0.1))}>
            <ZoomIn size={14} />
          </button>
          {viewMode === 'filtered' && (
            <button
              className="btn"
              onClick={() => {
                setExportScope('filtered');
                setShowExportModal(true);
              }}
            >
              <FileText size={14} /> Export Filtered Products
            </button>
          )}
          <button
            className="btn btn-primary"
            onClick={() => {
              setExportScope('book');
              setShowExportModal(true);
            }}
          >
            <FileText size={14} /> Export Complete Book PDF
          </button>
        </div>
      </header>

      <div className="book-preview-grid">
        {displayProject.pages.map((page, index) => {
          const isCover = isCoverPage(page);
          const num = computeBookPageDisplayNumber(
            displayProject.pages,
            index,
            displayProject.design
          );
          const caption = isCover
            ? page.pageType === 'front-cover'
              ? `Front Cover — ${page.name}`
              : `Back Cover — ${page.name}`
            : `Page ${num} — ${page.name}`;
          return (
            <div key={page.id} className="book-preview-card">
              <div
                className="book-preview-frame"
                style={{
                  width: `${widthPx * zoom}px`,
                  height: `${heightPx * zoom}px`,
                }}
                onClick={() => {
                  if (viewMode === 'book') {
                    setActivePageIndex(index);
                  }
                  navigate(`/studio/${encodeURIComponent(project.id)}`);
                }}
                title="Click to edit in Studio"
              >
                <div
                  style={{
                    width: `${widthPx}px`,
                    height: `${heightPx}px`,
                    transform: `scale(${zoom})`,
                    transformOrigin: 'top left',
                  }}
                >
                  <PharmaceuticalCatalogPage
                    project={displayProject}
                    page={page}
                    pageIndex={index}
                    interactive={false}
                  />
                </div>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                <span>{caption}</span>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    if (viewMode === 'book') {
                      setActivePageIndex(index);
                    }
                    navigate(`/studio/${encodeURIComponent(project.id)}`);
                  }}
                >
                  <Edit3 size={11} /> Edit
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <ExportModal defaultFormat="pdf" defaultScope={exportScope} />
      <ToastHost />
    </div>
  );
};
