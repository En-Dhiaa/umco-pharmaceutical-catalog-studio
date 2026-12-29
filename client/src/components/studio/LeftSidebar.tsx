import React, { useRef, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  Copy,
  FilePlus2,
  GripVertical,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Package,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import { getWorkspaceDimensionsMm } from '@shared/defaults';
import { useCatalogStore } from '../../store/catalogStore';
import { PharmaceuticalCatalogPage } from '../print/PharmaceuticalCatalogPage';
import { notify } from '../../utils/notify';
import {
  analyzePageLayout,
  computeBookPageDisplayNumber,
  isCoverPage,
} from '../../utils/layoutEngine';
import { filterProducts, sortProducts } from '../../utils/productFiltering';
import type { AssetItem, CatalogPage, CatalogProject } from '@shared/types';

interface SortablePageItemProps {
  project: CatalogProject;
  page: CatalogPage;
  index: number;
  active: boolean;
  canDelete: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const SortablePageItem: React.FC<SortablePageItemProps> = ({
  project,
  page,
  index,
  active,
  canDelete,
  onSelect,
  onDuplicate,
  onDelete,
}) => {
  const isCover = isCoverPage(page);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: page.id, disabled: isCover });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const pageNum = computeBookPageDisplayNumber(project.pages, index, project.design);
  const analysis = analyzePageLayout(project, page);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`page-thumb-card ${active ? 'active' : ''}`}
      onClick={onSelect}
    >
      <div
        {...(isCover ? {} : attributes)}
        {...(isCover ? {} : listeners)}
        style={{
          cursor: isCover ? 'default' : 'grab',
          color: '#94a3b8',
          padding: '2px 0',
          opacity: isCover ? 0.35 : 1,
        }}
        title={isCover ? 'Cover stays fixed at book boundary' : 'Drag to reorder page'}
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical size={14} />
      </div>

      <div className="page-mini-preview">
        <div className="page-mini-scaler">
          <PharmaceuticalCatalogPage
            project={project}
            page={page}
            pageIndex={index}
          />
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          {isCover ? (
            <span
              style={{
                background: page.pageType === 'front-cover' ? '#dbeafe' : '#ede9fe',
                color: page.pageType === 'front-cover' ? '#1d4ed8' : '#6d28d9',
                padding: '1px 6px',
                borderRadius: 4,
                fontSize: 10.5,
              }}
            >
              {page.pageType === 'front-cover' ? 'Front Cover' : 'Back Cover'}
            </span>
          ) : (
            <span>Page {pageNum}</span>
          )}
          {analysis.isPageOverflowing && (
            <span title="Page content overflow">
              <AlertTriangle size={12} color="#dc2626" />
            </span>
          )}
        </div>
        <div
          style={{
            fontSize: 11,
            color: '#64748b',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {page.name}
        </div>
        <div style={{ fontSize: 10.5, color: '#475569', marginTop: 2 }}>
          {isCover
            ? page.coverImage?.url
              ? 'Full Cover Image'
              : 'No Cover Image Yet'
            : `${page.placements.length} ${
                page.placements.length === 1 ? 'product' : 'products'
              }`}
        </div>
        <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
          {!isCover && (
            <button
              className="btn btn-sm"
              style={{ height: 22, padding: '0 6px' }}
              title="Duplicate Page"
              onClick={(e) => {
                e.stopPropagation();
                onDuplicate();
              }}
            >
              <Copy size={11} />
            </button>
          )}
          <button
            className="btn btn-sm"
            style={{ height: 22, padding: '0 6px', color: '#dc2626' }}
            disabled={!canDelete}
            title={
              isCover
                ? 'Delete Cover Page'
                : canDelete
                  ? 'Delete Page'
                  : 'Cannot delete last product page'
            }
            onClick={(e) => {
              e.stopPropagation();
              if (confirm(`Delete "${page.name}"?`)) onDelete();
            }}
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
    </div>
  );
};

interface LeftSidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  mobileOpen,
  onCloseMobile,
}) => {
  const {
    project,
    assets,
    templates,
    activePageIndex,
    leftTab,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterCustomFieldKey,
    filterCustomFieldValue,
    filterSortBy,
    selectedTarget,
    editorSurface,
    activeWorkspaceId,
    setLeftTab,
    setEditorSurface,
    setShowWorkspaceSetupModal,
    duplicateWorkspace,
    deleteWorkspace,
    setActivePageIndex,
    setSearchProductQuery,
    addPage,
    addFrontCoverPage,
    addBackCoverPage,
    duplicatePage,
    deletePage,
    reorderPages,
    addProduct,
    duplicateProduct,
    deleteProduct,
    addProductToPage,
    updateProduct,
    uploadAssetFile,
    deleteAssetById,
    saveAsTemplate,
    applyTemplate,
    deleteTemplateById,
    updateDesign,
  } = useCatalogStore();

  const [assetFilter, setAssetFilter] = useState<'all' | AssetItem['category']>('all');
  const [addPageMenuOpen, setAddPageMenuOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  if (!project) return null;

  const activePage = project.pages[activePageIndex];

  const handlePageDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = project.pages.findIndex((p) => p.id === active.id);
    const newIndex = project.pages.findIndex((p) => p.id === over.id);
    if (oldIndex >= 0 && newIndex >= 0) {
      reorderPages(oldIndex, newIndex);
    }
  };

  const handleAssetFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const cat: AssetItem['category'] =
        assetFilter === 'all' ? 'product' : assetFilter;
      const fileList = Array.from(files);
      for (const f of fileList) {
        await uploadAssetFile(f, cat);
      }
      notify.success(
        fileList.length === 1 ? 'Image uploaded' : 'Images uploaded',
        `${fileList.length} ${fileList.length === 1 ? 'file' : 'files'} added to Assets.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      notify.error('Upload failed', msg);
    } finally {
      setUploading(false);
    }
  };

  const applyAssetToSelection = (asset: AssetItem) => {
    if (selectedTarget?.type === 'product') {
      const prod = project.products.find((p) => p.id === selectedTarget.productId);
      if (prod) {
        updateProduct(prod.id, {
          productImages: [
            {
              id: `img-${Date.now()}`,
              assetId: asset.id,
              url: asset.url,
              fit: 'contain',
              positionX: 50,
              positionY: 50,
              scale: 1,
              paddingMm: 3,
              widthPct: 100,
              heightPct: 100,
              alt: asset.name,
            },
          ],
        });
        return;
      }
    }
    if (asset.category === 'background') {
      updateDesign((d) => ({
        ...d,
        background: { ...d.background, mode: 'image', imageUrl: asset.url },
      }));
      return;
    }
    if (asset.category === 'logo') {
      updateDesign((d) => ({
        ...d,
        header: { ...d.header, showLogo: true, logoAssetUrl: asset.url },
      }));
      return;
    }
    notify.info('Select a product row', 'Click a product row on the page first to replace its package image.');
  };

  const filteredProducts = sortProducts(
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

  const filteredAssets = assets.filter((a) =>
    assetFilter === 'all' ? true : a.category === assetFilter
  );

  return (
    <aside className={`left-sidebar ${mobileOpen ? '' : 'mobile-closed'}`}>
      <div className="sidebar-tabs">
        <button
          className={`sidebar-tab-btn ${leftTab === 'pages' ? 'active' : ''}`}
          onClick={() => setLeftTab('pages')}
        >
          <Layers size={14} />
          <span>Pages</span>
        </button>
        <button
          className={`sidebar-tab-btn ${leftTab === 'products' ? 'active' : ''}`}
          onClick={() => setLeftTab('products')}
        >
          <Package size={14} />
          <span>Products</span>
        </button>
        <button
          className={`sidebar-tab-btn ${leftTab === 'assets' ? 'active' : ''}`}
          onClick={() => setLeftTab('assets')}
        >
          <ImageIcon size={14} />
          <span>Assets</span>
        </button>
        <button
          className={`sidebar-tab-btn ${leftTab === 'templates' ? 'active' : ''}`}
          onClick={() => setLeftTab('templates')}
        >
          <LayoutTemplate size={14} />
          <span>Templates</span>
        </button>
        <button
          className={`sidebar-tab-btn ${leftTab === 'workspaces' ? 'active' : ''}`}
          data-testid="sidebar-tab-workspaces"
          onClick={() => setLeftTab('workspaces')}
        >
          <LayoutGrid size={14} />
          <span>Workspace</span>
        </button>
      </div>

      <div className="sidebar-body">
        {leftTab === 'pages' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
              <div>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
                  {project.pages.filter((p) => !isCoverPage(p)).length}{' '}
                  {project.pages.filter((p) => !isCoverPage(p)).length === 1
                    ? 'Product Page'
                    : 'Product Pages'}
                </span>
                {project.pages.some((p) => isCoverPage(p)) && (
                  <div style={{ fontSize: 10, color: '#1d4ed8', fontWeight: 600 }}>
                    +{project.pages.filter((p) => isCoverPage(p)).length} Cover(s)
                  </div>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  data-testid="add-page-btn"
                  className="btn btn-primary btn-sm"
                  onClick={() => setAddPageMenuOpen((v) => !v)}
                >
                  <FilePlus2 size={13} /> Add Page
                </button>
                {addPageMenuOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 'calc(100% + 4px)',
                      width: 215,
                      background: '#fff',
                      border: '1px solid #cbd5e1',
                      borderRadius: 8,
                      boxShadow: '0 10px 25px rgba(15,23,42,0.16)',
                      zIndex: 50,
                      padding: 6,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <button
                      type="button"
                      data-testid="add-product-page-btn"
                      className="btn btn-sm"
                      style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                      onClick={() => {
                        addPage();
                        setAddPageMenuOpen(false);
                      }}
                    >
                      <FilePlus2 size={12} /> Product Page
                    </button>
                    <button
                      type="button"
                      data-testid="add-front-cover-btn"
                      className="btn btn-sm"
                      style={{ justifyContent: 'space-between', textAlign: 'left' }}
                      onClick={() => {
                        addFrontCoverPage();
                        setAddPageMenuOpen(false);
                        onCloseMobile();
                      }}
                    >
                      <span>Front Cover (غلاف أمامي)</span>
                      {project.pages.some((p) => p.pageType === 'front-cover') && (
                        <span style={{ fontSize: 9.5, color: '#15803d', fontWeight: 700 }}>
                          Edit
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      data-testid="add-back-cover-btn"
                      className="btn btn-sm"
                      style={{ justifyContent: 'space-between', textAlign: 'left' }}
                      onClick={() => {
                        addBackCoverPage();
                        setAddPageMenuOpen(false);
                        onCloseMobile();
                      }}
                    >
                      <span>Back Cover (غلاف خلفي)</span>
                      {project.pages.some((p) => p.pageType === 'back-cover') && (
                        <span style={{ fontSize: 9.5, color: '#15803d', fontWeight: 700 }}>
                          Edit
                        </span>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handlePageDragEnd}
            >
              <SortableContext
                items={project.pages.map((p) => p.id)}
                strategy={verticalListSortingStrategy}
              >
                {project.pages.map((pg, idx) => {
                  const prodPagesCount = project.pages.filter(
                    (p) => !isCoverPage(p)
                  ).length;
                  const canDeletePage = isCoverPage(pg) ? true : prodPagesCount > 1;
                  return (
                    <SortablePageItem
                      key={pg.id}
                      project={project}
                      page={pg}
                      index={idx}
                      active={idx === activePageIndex}
                      canDelete={canDeletePage}
                      onSelect={() => {
                        setActivePageIndex(idx);
                        onCloseMobile();
                      }}
                      onDuplicate={() => duplicatePage(pg.id)}
                      onDelete={() => deletePage(pg.id)}
                    />
                  );
                })}
              </SortableContext>
            </DndContext>
          </>
        )}

        {leftTab === 'products' && (
          <>
            <div style={{ display: 'flex', gap: 6 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={13}
                  style={{
                    position: 'absolute',
                    left: 8,
                    top: 9,
                    color: '#94a3b8',
                  }}
                />
                <input
                  className="input"
                  style={{ paddingLeft: 26 }}
                  placeholder="Search products, ingredients..."
                  value={searchProductQuery}
                  onChange={(e) => setSearchProductQuery(e.target.value)}
                />
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => addProduct({}, true)}
                title="Create New Product & Add to Current Page"
              >
                <Plus size={13} /> New
              </button>
            </div>

            {filteredProducts.map((prod) => {
              const placedPages = project.pages
                .map((pg, idx) => ({
                  pageId: pg.id,
                  pageNum: computeBookPageDisplayNumber(
                    project.pages,
                    idx,
                    project.design
                  ),
                  hasIt:
                    !isCoverPage(pg) &&
                    pg.placements.some((pl) => pl.productId === prod.id),
                }))
                .filter((x) => x.hasIt);

              return (
                <div
                  key={prod.id}
                  className="product-list-card"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/umco-product-id', prod.id);
                  }}
                >
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div
                      style={{
                        width: 40,
                        height: 44,
                        background: '#f8fafc',
                        borderRadius: 4,
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        flexShrink: 0,
                      }}
                    >
                      {prod.productImages[0] ? (
                        <img
                          src={prod.productImages[0].url}
                          alt={prod.productName}
                          style={{
                            maxWidth: '100%',
                            maxHeight: '100%',
                            objectFit: 'contain',
                          }}
                        />
                      ) : (
                        <Package size={16} color="#94a3b8" />
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12.5,
                          fontWeight: 700,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {prod.productName}
                        {prod.isDemo && (
                          <span
                            style={{
                              marginLeft: 5,
                              fontSize: 9.5,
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
                        {prod.dosageForm} • {prod.activeIngredients.length} ing •{' '}
                        {prod.alternatives.length} alt
                      </div>
                      {prod.therapeuticCategory && (
                        <div style={{ fontSize: 10, color: '#475569' }}>
                          {prod.therapeuticCategory}
                        </div>
                      )}
                      {placedPages.length > 0 && (
                        <div style={{ fontSize: 10, color: '#047857', marginTop: 1 }}>
                          On Page: {placedPages.map((p) => p.pageNum).join(', ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => {
                        if (activePage) addProductToPage(prod.id, activePage.id);
                      }}
                      title="Insert onto current page"
                    >
                      <Plus size={11} /> Add to Page
                    </button>
                    <button
                      className="btn btn-sm"
                      title="Duplicate Product"
                      onClick={() => duplicateProduct(prod.id)}
                    >
                      <Copy size={11} />
                    </button>
                    <button
                      className="btn btn-sm"
                      style={{ color: '#dc2626' }}
                      title="Delete Product"
                      onClick={() => {
                        if (
                          confirm(
                            `Delete product "${prod.productName}" from the catalog?`
                          )
                        ) {
                          deleteProduct(prod.id);
                        }
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {leftTab === 'assets' && (
          <>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {(['all', 'product', 'logo', 'background'] as const).map((cat) => (
                <button
                  key={cat}
                  className={`btn btn-sm ${assetFilter === cat ? 'btn-active' : ''}`}
                  onClick={() => setAssetFilter(cat)}
                >
                  {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                </button>
              ))}
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleAssetFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: '1.5px dashed #cbd5e1',
                borderRadius: 8,
                padding: '12px 10px',
                textAlign: 'center',
                cursor: 'pointer',
                background: '#f8fafc',
                fontSize: 11.5,
                color: '#475569',
              }}
            >
              <Upload size={16} style={{ marginBottom: 4 }} />
              <div>
                {uploading
                  ? 'Uploading image...'
                  : 'Click or drop PNG, JPG, WebP, SVG'}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.webp,.svg"
                style={{ display: 'none' }}
                onChange={(e) => void handleAssetFiles(e.target.files)}
              />
            </div>

            <div className="asset-grid">
              {filteredAssets.map((asset) => (
                <div key={asset.id} className="asset-card">
                  <div className="asset-thumb">
                    <img src={asset.url} alt={asset.name} />
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={asset.name}
                  >
                    {asset.name}
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="btn btn-sm"
                      style={{ flex: 1, height: 24, fontSize: 10.5 }}
                      onClick={() => applyAssetToSelection(asset)}
                    >
                      Use
                    </button>
                    {!asset.isBuiltin && (
                      <button
                        className="btn btn-sm"
                        style={{ height: 24, padding: '0 6px', color: '#dc2626' }}
                        onClick={() => {
                          if (confirm(`Delete asset "${asset.name}"?`)) {
                            void deleteAssetById(asset.id);
                          }
                        }}
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {leftTab === 'templates' && (
          <>
            <div className="prop-section">
              <div className="prop-section-title">Save Current Layout</div>
              <input
                className="input"
                placeholder="Template name..."
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
              />
              <input
                className="input"
                placeholder="Short description..."
                value={tplDesc}
                onChange={(e) => setTplDesc(e.target.value)}
              />
              <button
                className="btn btn-primary btn-sm"
                disabled={!tplName.trim()}
                onClick={async () => {
                  await saveAsTemplate(tplName.trim(), tplDesc.trim());
                  setTplName('');
                  setTplDesc('');
                }}
              >
                <Plus size={12} /> Save Design Template
              </button>
            </div>

            {templates.map((tpl) => (
              <div key={tpl.id} className="product-list-card">
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{tpl.name}</div>
                {tpl.description && (
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {tpl.description}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                  <button
                    className="btn btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      if (
                        confirm(
                          `Apply template "${tpl.name}" to current project design settings?`
                        )
                      ) {
                        applyTemplate(tpl);
                      }
                    }}
                  >
                    Apply Template
                  </button>
                  {!tpl.isBuiltin && (
                    <button
                      className="btn btn-sm"
                      style={{ color: '#dc2626' }}
                      onClick={() => void deleteTemplateById(tpl.id)}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </>
        )}

        {leftTab === 'workspaces' && (
          <>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
                {(project.workspaces || []).length}{' '}
                {(project.workspaces || []).length === 1 ? 'Workspace' : 'Workspaces'}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                data-testid="sidebar-add-workspace-btn"
                onClick={() => setShowWorkspaceSetupModal(true, null)}
              >
                <Plus size={12} /> Add Workspace
              </button>
            </div>

            {(project.workspaces || []).length === 0 ? (
              <div
                className="product-list-card"
                style={{ textAlign: 'center', padding: 16, fontSize: 12, color: '#64748b' }}
              >
                <div style={{ marginBottom: 8 }}>
                  No Product Overview Workspaces yet. Create a free-layout A3 or A4
                  sheet showing all selected UMCO products on one page.
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setShowWorkspaceSetupModal(true, null)}
                >
                  <Plus size={12} /> Add Workspace
                </button>
              </div>
            ) : (
              (project.workspaces || []).map((ws) => {
                const isActive =
                  editorSurface === 'workspace' && activeWorkspaceId === ws.id;
                const dims = getWorkspaceDimensionsMm(
                  ws.pageSize,
                  ws.orientation,
                  ws.customWidthMm,
                  ws.customHeightMm
                );
                const count =
                  ws.selectionMode === 'all'
                    ? project.products.length
                    : ws.selectedProductIds.length;
                return (
                  <div
                    key={ws.id}
                    className={`product-list-card ${isActive ? 'active' : ''}`}
                    style={{
                      borderColor: isActive ? '#c81d25' : undefined,
                      background: isActive ? '#fef2f2' : undefined,
                      cursor: 'pointer',
                    }}
                    onClick={() => setEditorSurface('workspace', ws.id)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <div style={{ fontSize: 12.5, fontWeight: 700 }}>{ws.name}</div>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 4,
                          background: '#fee2e2',
                          color: '#991b1b',
                        }}
                      >
                        {ws.pageSize} {ws.orientation === 'landscape' ? 'Land' : 'Port'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>
                      {dims.widthMm} × {dims.heightMm} mm · {count} products · {ws.layoutMode}
                    </div>
                    <div
                      style={{ display: 'flex', gap: 4, marginTop: 4 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ flex: 1 }}
                        onClick={() => setEditorSurface('workspace', ws.id)}
                      >
                        {isActive ? 'Active' : 'Open'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        title="Edit Workspace Setup & Products"
                        onClick={() => setShowWorkspaceSetupModal(true, ws.id)}
                      >
                        <Settings2 size={11} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        title="Duplicate Workspace"
                        onClick={() => duplicateWorkspace(ws.id)}
                      >
                        <Copy size={11} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ color: '#dc2626' }}
                        title="Delete Workspace"
                        onClick={() => {
                          if (
                            confirm(
                              `Delete workspace "${ws.name}"? Original catalog products remain safe.`
                            )
                          ) {
                            deleteWorkspace(ws.id);
                          }
                        }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}
      </div>
    </aside>
  );
};
