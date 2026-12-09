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
  GripVertical,
  Image as ImageIcon,
  Plus,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import { analyzePageLayout, isCoverPage } from '../../utils/layoutEngine';
import { ProductInspector } from './ProductInspector';
import { WorkspaceInspector } from './WorkspaceInspector';
import {
  ColumnHeadingsInspector,
  FooterInspector,
  HeaderInspector,
} from './HeaderFooterInspector';

interface SortablePlacementRowProps {
  placementId: string;
  productName: string;
  dosageForm: string;
  allocatedHeightMm: number;
  isOverflowRisk: boolean;
  checked: boolean;
  availablePages: Array<{ id: string; name: string; index: number }>;
  currentPageId: string;
  onToggleChecked: () => void;
  onMoveToPage: (targetPageId: string) => void;
  onSelect: () => void;
  onRemove: () => void;
}

const SortablePlacementRow: React.FC<SortablePlacementRowProps> = ({
  placementId,
  productName,
  dosageForm,
  allocatedHeightMm,
  isOverflowRisk,
  checked,
  availablePages,
  currentPageId,
  onToggleChecked,
  onMoveToPage,
  onSelect,
  onRemove,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: placementId });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '6px 8px',
        background: isOverflowRisk ? '#fef2f2' : '#f8fafc',
        border: `1px solid ${isOverflowRisk ? '#fca5a5' : '#e2e8f0'}`,
        borderRadius: 6,
        cursor: 'pointer',
      }}
      onClick={onSelect}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {availablePages.length > 1 && (
          <input
            type="checkbox"
            checked={checked}
            title="Select for batch move"
            onClick={(e) => e.stopPropagation()}
            onChange={onToggleChecked}
          />
        )}
        <div
          {...attributes}
          {...listeners}
          style={{ cursor: 'grab', color: '#94a3b8' }}
          onClick={(e) => e.stopPropagation()}
        >
          <GripVertical size={13} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {productName}
          </div>
          <div style={{ fontSize: 10.5, color: '#64748b' }}>
            {dosageForm} • ~{allocatedHeightMm} mm
          </div>
        </div>
        <button
          className="btn btn-sm"
          style={{ height: 22, padding: '0 5px', color: '#dc2626' }}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          <Trash2 size={11} />
        </button>
      </div>
      {availablePages.length > 1 && (
        <div
          style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 18 }}
          onClick={(e) => e.stopPropagation()}
        >
          <span style={{ fontSize: 10, color: '#64748b' }}>Move to:</span>
          <select
            className="select"
            style={{ fontSize: 10.5, height: 22, padding: '0 4px', flex: 1 }}
            value={currentPageId}
            onChange={(e) => {
              if (e.target.value !== currentPageId) {
                onMoveToPage(e.target.value);
              }
            }}
          >
            {availablePages.map((pg) => (
              <option key={pg.id} value={pg.id}>
                Page {pg.index + 1}: {pg.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
};

interface PropertiesPanelProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  mobileOpen,
  onCloseMobile,
}) => {
  const {
    project,
    assets,
    activePageIndex,
    selectedTarget,
    selectTarget,
    updatePageMeta,
    updateCoverImage,
    uploadAssetFile,
    deletePage,
    updateDesign,
    reorderPlacements,
    movePlacementToPage,
    moveMultiplePlacementsToPage,
    removePlacement,
    addProduct,
    setShowDesignSettingsModal,
    editorSurface,
    setEditorSurface,
  } = useCatalogStore();

  const [selectedPlacementIds, setSelectedPlacementIds] = useState<string[]>([]);
  const [batchTargetPageId, setBatchTargetPageId] = useState<string>('');
  const coverUploadRef = useRef<HTMLInputElement | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  if (!project) return null;

  if (editorSurface === 'workspace') {
    return (
      <aside className={`right-panel ${mobileOpen ? '' : 'mobile-closed'}`}>
        <div className="right-panel-header">
          <h2>Full Design Control</h2>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              className="btn btn-sm"
              style={{ height: 24, padding: '0 6px' }}
              onClick={() => setEditorSurface('catalog')}
            >
              Catalog Book
            </button>
            <button
              className="btn btn-sm hide-on-desktop"
              style={{ height: 24, padding: '0 6px' }}
              onClick={onCloseMobile}
            >
              <X size={13} />
            </button>
          </div>
        </div>
        <div className="right-panel-body">
          <WorkspaceInspector />
        </div>
      </aside>
    );
  }

  const page = project.pages[activePageIndex];
  if (!page) return null;

  const isCover = isCoverPage(page);
  const analysis = analyzePageLayout(project, page);
  const selectedProduct =
    selectedTarget?.type === 'product'
      ? project.products.find((p) => p.id === selectedTarget.productId)
      : null;

  const title = isCover
    ? page.pageType === 'front-cover'
      ? 'Front Cover (الغلاف الأمامي)'
      : 'Back Cover (الغلاف الخلفي)'
    : selectedTarget?.type === 'product' && selectedProduct
      ? `Product: ${selectedProduct.productName}`
      : selectedTarget?.type === 'header'
        ? 'Header Inspector'
        : selectedTarget?.type === 'columnHeadings'
          ? 'Column Headings'
          : selectedTarget?.type === 'footer' || selectedTarget?.type === 'pageBadge'
            ? 'Footer & Page Number'
            : `Page Layout: ${page.name}`;

  const handlePlacementDragEnd = (e: DragEndEvent) => {
    const overId = e.over?.id;
    if (!overId || e.active.id === overId) return;
    const oldIndex = page.placements.findIndex(
      (pl) => pl.placementId === e.active.id
    );
    const newIndex = page.placements.findIndex(
      (pl) => pl.placementId === overId
    );
    if (oldIndex >= 0 && newIndex >= 0) {
      reorderPlacements(page.id, oldIndex, newIndex);
    }
  };

  return (
    <aside className={`right-panel ${mobileOpen ? '' : 'mobile-closed'}`}>
      <div className="right-panel-header">
        <h2>{title}</h2>
        <div style={{ display: 'flex', gap: 4 }}>
          {selectedTarget && selectedTarget.type !== 'page' && (
            <button
              className="btn btn-sm"
              style={{ height: 24, padding: '0 6px' }}
              onClick={() => selectTarget({ type: 'page' })}
            >
              Back to Page
            </button>
          )}
          <button
            className="btn btn-sm hide-on-desktop"
            style={{ height: 24, padding: '0 6px' }}
            onClick={onCloseMobile}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="right-panel-body">
        {isCover ? (
          <>
            <div className="prop-section">
              <div className="prop-section-title">
                <span>
                  {page.pageType === 'front-cover'
                    ? 'Front Cover Image'
                    : 'Back Cover Image'}
                </span>
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: '#475569',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 6,
                  padding: 8,
                }}
              >
                Covers render as standalone A4 pages without product tables, headers, footers, or page numbers. Full Design global typography/colors never modify covers.
              </div>

              <div className="field-row">
                <label className="field-label">Cover Title</label>
                <input
                  className="input"
                  value={page.name}
                  onChange={(e) =>
                    updatePageMeta(page.id, { name: e.target.value })
                  }
                />
              </div>

              <input
                ref={coverUploadRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.svg"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const asset = await uploadAssetFile(
                    file,
                    'other',
                    `${page.pageType === 'front-cover' ? 'Front Cover' : 'Back Cover'} - ${file.name}`
                  );
                  updateCoverImage(page.id, {
                    url: asset.url,
                    assetId: asset.id,
                    fit: page.coverImage?.fit || 'contain',
                    backgroundColor: page.coverImage?.backgroundColor || '#ffffff',
                    alt: asset.name,
                  });
                  e.target.value = '';
                }}
              />

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  data-testid="upload-cover-image-btn"
                  className="btn btn-primary btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => coverUploadRef.current?.click()}
                >
                  <Upload size={12} />{' '}
                  {page.coverImage?.url ? 'Replace Cover Image' : 'Upload Cover Image'}
                </button>
                {page.coverImage?.url && (
                  <button
                    type="button"
                    data-testid="remove-cover-image-btn"
                    className="btn btn-sm"
                    style={{ color: '#dc2626' }}
                    onClick={() => updateCoverImage(page.id, null)}
                    title="Remove Cover Image"
                  >
                    <Trash2 size={12} /> Remove
                  </button>
                )}
              </div>

              <div className="field-row">
                <label className="field-label">Or Choose Uploaded Image</label>
                <select
                  className="select"
                  value={page.coverImage?.url || ''}
                  onChange={(e) => {
                    const url = e.target.value;
                    if (!url) {
                      updateCoverImage(page.id, null);
                      return;
                    }
                    const asset = assets.find((a) => a.url === url);
                    updateCoverImage(page.id, {
                      url,
                      assetId: asset?.id,
                      fit: page.coverImage?.fit || 'contain',
                      backgroundColor: page.coverImage?.backgroundColor || '#ffffff',
                      alt: asset?.name || page.name,
                    });
                  }}
                >
                  <option value="">-- Select uploaded asset --</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.url}>
                      {a.name} ({a.category})
                    </option>
                  ))}
                </select>
              </div>

              {page.coverImage?.url && (
                <>
                  <div
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: 6,
                      padding: 6,
                      background: page.coverImage.backgroundColor || '#ffffff',
                      height: 140,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    <img
                      src={page.coverImage.url}
                      alt={page.coverImage.alt || page.name}
                      style={{
                        maxWidth: '100%',
                        maxHeight: '100%',
                        objectFit: page.coverImage.fit === 'cover' ? 'cover' : 'contain',
                      }}
                    />
                  </div>

                  <div className="field-row">
                    <label className="field-label">Image Scaling Mode</label>
                    <select
                      className="select"
                      value={page.coverImage.fit}
                      onChange={(e) =>
                        updateCoverImage(page.id, {
                          ...page.coverImage!,
                          fit: e.target.value as 'contain' | 'cover',
                        })
                      }
                    >
                      <option value="contain">Contain (Full Image, No Crop — Recommended)</option>
                      <option value="cover">Cover (Fill A4 Edge-to-Edge)</option>
                    </select>
                  </div>

                  <div className="field-row">
                    <label className="field-label">Page Backdrop Color</label>
                    <div className="color-input-row">
                      <input
                        type="color"
                        className="color-swatch"
                        value={page.coverImage.backgroundColor || '#ffffff'}
                        onChange={(e) =>
                          updateCoverImage(page.id, {
                            ...page.coverImage!,
                            backgroundColor: e.target.value,
                          })
                        }
                      />
                      <input
                        className="input"
                        value={page.coverImage.backgroundColor || '#ffffff'}
                        onChange={(e) =>
                          updateCoverImage(page.id, {
                            ...page.coverImage!,
                            backgroundColor: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                </>
              )}

              <button
                type="button"
                className="btn btn-sm"
                style={{ color: '#dc2626', marginTop: 6 }}
                onClick={() => {
                  if (confirm(`Delete "${page.name}" from the book?`)) {
                    deletePage(page.id);
                  }
                }}
              >
                <Trash2 size={12} /> Delete Cover Page
              </button>
            </div>
          </>
        ) : selectedTarget?.type === 'product' && selectedProduct ? (
          <ProductInspector
            product={selectedProduct}
            placementId={selectedTarget.placementId}
            pageId={page.id}
            initialSubTarget={selectedTarget.subTarget}
          />
        ) : selectedTarget?.type === 'header' ? (
          <HeaderInspector />
        ) : selectedTarget?.type === 'columnHeadings' ? (
          <ColumnHeadingsInspector />
        ) : selectedTarget?.type === 'footer' ||
          selectedTarget?.type === 'pageBadge' ? (
          <FooterInspector />
        ) : (
          <>
            <div className="prop-section">
              <div className="prop-section-title">Page Properties</div>
              <div className="field-row">
                <label className="field-label">Page Name</label>
                <input
                  className="input"
                  value={page.name}
                  onChange={(e) =>
                    updatePageMeta(page.id, { name: e.target.value })
                  }
                />
              </div>
              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Page Number Override</label>
                  <input
                    className="input"
                    placeholder="Auto"
                    value={page.pageNumberOverride ?? ''}
                    onChange={(e) =>
                      updatePageMeta(page.id, {
                        pageNumberOverride: e.target.value || null,
                      })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Row Height Mode</label>
                  <select
                    className="select"
                    value={project.design.rowMode}
                    onChange={(e) =>
                      updateDesign((d) => ({
                        ...d,
                        rowMode: e.target.value as 'auto' | 'equal',
                      }))
                    }
                  >
                    <option value="equal">Equal Heights (Default)</option>
                    <option value="auto">Variable Auto</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="prop-section">
              <div className="prop-section-title">
                <span>Layout Engine Status</span>
                <span>
                  {analysis.totalAllocatedHeightMm} /{' '}
                  {analysis.availableBodyHeightMm} mm
                </span>
              </div>
              {analysis.isPageOverflowing ? (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#991b1b',
                    padding: 8,
                    borderRadius: 6,
                    fontSize: 11.5,
                    display: 'flex',
                    gap: 6,
                  }}
                >
                  <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                  <span>{analysis.suggestions[0]}</span>
                </div>
              ) : (
                <div style={{ fontSize: 11.5, color: '#047857' }}>
                  All {page.placements.length} product rows fit within A4 printable bounds.
                </div>
              )}
            </div>

            <div className="prop-section">
              <div className="prop-section-title">
                <span>Products on This Page</span>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => addProduct({}, true)}
                >
                  <Plus size={12} /> Add Product
                </button>
              </div>
              {project.pages.length > 1 && selectedPlacementIds.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: 6,
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: 6,
                    fontSize: 11,
                  }}
                >
                  <span style={{ fontWeight: 700 }}>
                    Move {selectedPlacementIds.length} selected:
                  </span>
                  <select
                    className="select"
                    style={{ height: 24, fontSize: 11, flex: 1, padding: '0 4px' }}
                    value={
                      batchTargetPageId ||
                      project.pages.find((p) => p.id !== page.id)?.id ||
                      ''
                    }
                    onChange={(e) => setBatchTargetPageId(e.target.value)}
                  >
                    {project.pages
                      .filter((p) => p.id !== page.id && !isCoverPage(p))
                      .map((pg, i) => (
                        <option key={pg.id} value={pg.id}>
                          {pg.name} (Product Page {i + 1})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                    onClick={() => {
                      const target =
                        batchTargetPageId ||
                        project.pages.find((p) => p.id !== page.id)?.id;
                      if (target) {
                        moveMultiplePlacementsToPage(
                          page.id,
                          selectedPlacementIds,
                          target
                        );
                        setSelectedPlacementIds([]);
                      }
                    }}
                  >
                    Move
                  </button>
                </div>
              )}
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handlePlacementDragEnd}
              >
                <SortableContext
                  items={page.placements.map((pl) => pl.placementId)}
                  strategy={verticalListSortingStrategy}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {page.placements.map((pl, idx) => {
                      const prod = project.products.find(
                        (p) => p.id === pl.productId
                      );
                      const rowCalc = analysis.rows[idx];
                      const isChecked = selectedPlacementIds.includes(
                        pl.placementId
                      );
                      return (
                        <SortablePlacementRow
                          key={pl.placementId}
                          placementId={pl.placementId}
                          productName={prod?.productName || 'Missing Product'}
                          dosageForm={prod?.dosageForm || ''}
                          allocatedHeightMm={rowCalc?.allocatedHeightMm ?? 45}
                          isOverflowRisk={Boolean(
                            rowCalc?.estimatedCellOverflow ||
                              rowCalc?.alternativeOverflowRisk
                          )}
                          checked={isChecked}
                          availablePages={project.pages
                            .filter((p) => !isCoverPage(p))
                            .map((p, i) => ({
                              id: p.id,
                              name: p.name,
                              index: i,
                            }))}
                          currentPageId={page.id}
                          onToggleChecked={() =>
                            setSelectedPlacementIds((prev) =>
                              isChecked
                                ? prev.filter((x) => x !== pl.placementId)
                                : [...prev, pl.placementId]
                            )
                          }
                          onMoveToPage={(targetPageId) =>
                            movePlacementToPage(
                              page.id,
                              pl.placementId,
                              targetPageId
                            )
                          }
                          onSelect={() => {
                            if (prod) {
                              selectTarget({
                                type: 'product',
                                placementId: pl.placementId,
                                productId: prod.id,
                                subTarget: 'row',
                              });
                            }
                          }}
                          onRemove={() => removePlacement(page.id, pl.placementId)}
                        />
                      );
                    })}
                  </div>
                </SortableContext>
              </DndContext>
            </div>

            <div className="prop-section">
              <div className="prop-section-title">Quick Edit Shortcuts</div>
              <div className="field-grid-2">
                <button
                  className="btn btn-sm"
                  onClick={() => selectTarget({ type: 'header' })}
                >
                  Edit Header
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => selectTarget({ type: 'footer' })}
                >
                  Edit Footer
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => selectTarget({ type: 'columnHeadings' })}
                >
                  Column Labels
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => setShowDesignSettingsModal(true, 'fullDesign')}
                >
                  <SlidersHorizontal size={12} /> Full Design
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => setShowDesignSettingsModal(true, 'background')}
                >
                  <ImageIcon size={12} /> Background
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
