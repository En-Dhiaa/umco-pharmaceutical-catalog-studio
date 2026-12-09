import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Search,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type {
  Product,
  ProductOverviewWorkspace,
  WorkspaceLayoutMode,
  WorkspaceOrientation,
  WorkspaceOrderingMode,
  WorkspacePageDistribution,
  WorkspacePageSize,
} from '@shared/types';
import { createDefaultWorkspace, getWorkspaceDimensionsMm } from '@shared/defaults';
import { useCatalogStore } from '../../store/catalogStore';
import { normalizeSearchText } from '../../utils/productFiltering';
import {
  classifyWorkspaceExactForm,
  getDynamicWorkspaceCategories,
  getDynamicWorkspaceForms,
} from '../../utils/workspaceEngine';

function workspaceProductMatchesQuery(product: Product, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const ingText = (product.activeIngredients || [])
    .map((ing) => `${ing.name} ${ing.amount} ${ing.unit}`)
    .join(' ');
  const haystack = normalizeSearchText(
    [
      product.productName,
      product.productNameArabic,
      product.dosageForm,
      product.therapeuticCategory || '',
      product.subcategory || '',
      product.therapeuticUse || '',
      product.arabicDescription || '',
      ingText,
    ].join(' ')
  );
  return q
    .split(' ')
    .filter(Boolean)
    .every((tok) => haystack.includes(tok));
}

function applyPriorityPresetList(
  allForms: string[],
  preferredOrder: string[]
): string[] {
  const presentMap = new Map(allForms.map((f) => [f.toLowerCase(), f]));
  const result: string[] = [];
  for (const pref of preferredOrder) {
    const actual = presentMap.get(pref.toLowerCase());
    if (actual && !result.includes(actual)) result.push(actual);
  }
  for (const f of allForms) {
    if (!result.includes(f)) result.push(f);
  }
  return result;
}

export const WorkspaceModal: React.FC = () => {
  const {
    project,
    assets,
    showWorkspaceSetupModal,
    editingWorkspaceId,
    setShowWorkspaceSetupModal,
    createWorkspace,
    updateWorkspace,
    uploadAssetFile,
  } = useCatalogStore();

  const existingWorkspace = useMemo(
    () =>
      editingWorkspaceId
        ? (project?.workspaces || []).find((w) => w.id === editingWorkspaceId) ||
          null
        : null,
    [project, editingWorkspaceId]
  );

  const [name, setName] = useState('UMCO Product Overview Sheet');
  const [headerTitle, setHeaderTitle] = useState('منتجات يمكو فارم - النظرة الشاملة');
  const [headerSubtitle, setHeaderSubtitle] = useState(
    'Complete UMCO Pharmaceutical Product Range'
  );
  const [pageSize, setPageSize] = useState<WorkspacePageSize>('A3');
  const [orientation, setOrientation] =
    useState<WorkspaceOrientation>('portrait');
  const [customWidthMm, setCustomWidthMm] = useState(297);
  const [customHeightMm, setCustomHeightMm] = useState(420);
  const [layoutMode, setLayoutMode] = useState<WorkspaceLayoutMode>('cards');
  const [pageDistribution, setPageDistribution] =
    useState<WorkspacePageDistribution>('single-page');
  const [columns, setColumns] = useState(6);
  const [cardGapMm, setCardGapMm] = useState(3.2);
  const [marginMm, setMarginMm] = useState(10);

  const [bgMode, setBgMode] = useState<'solid' | 'image' | 'transparent'>(
    'solid'
  );
  const [bgColor, setBgColor] = useState('#ffffff');
  const [bgImageUrl, setBgImageUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [showLogo, setShowLogo] = useState(true);
  const [showHeader, setShowHeader] = useState(true);

  const [selectionMode, setSelectionMode] = useState<'all' | 'selected'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [orderingMode, setOrderingMode] =
    useState<WorkspaceOrderingMode>('form-priority');
  const [formPriority, setFormPriority] = useState<string[]>([]);

  // Picker filters
  const [searchQuery, setSearchQuery] = useState('');
  const [formFilter, setFormFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [uploadingAsset, setUploadingAsset] = useState(false);

  const dynamicForms = useMemo(
    () => (project ? getDynamicWorkspaceForms(project.products) : []),
    [project]
  );
  const dynamicCategories = useMemo(
    () => (project ? getDynamicWorkspaceCategories(project.products) : []),
    [project]
  );

  useEffect(() => {
    if (!showWorkspaceSetupModal || !project) return;

    if (existingWorkspace) {
      setName(existingWorkspace.name);
      setHeaderTitle(existingWorkspace.design.headerTitle);
      setHeaderSubtitle(existingWorkspace.design.headerSubtitle);
      setPageSize(existingWorkspace.pageSize);
      setOrientation(existingWorkspace.orientation);
      setCustomWidthMm(existingWorkspace.customWidthMm ?? 297);
      setCustomHeightMm(existingWorkspace.customHeightMm ?? 420);
      setLayoutMode(existingWorkspace.layoutMode);
      setPageDistribution(existingWorkspace.pageDistribution);
      setColumns(existingWorkspace.design.columns);
      setCardGapMm(existingWorkspace.design.cardGapMm);
      setMarginMm(existingWorkspace.design.marginsMm.top);
      setBgMode(existingWorkspace.design.backgroundMode);
      setBgColor(existingWorkspace.design.backgroundColor);
      setBgImageUrl(existingWorkspace.design.backgroundImageUrl);
      setLogoUrl(existingWorkspace.design.logoUrl);
      setShowLogo(existingWorkspace.design.showLogo);
      setShowHeader(existingWorkspace.design.showHeader);
      setSelectionMode(existingWorkspace.selectionMode);
      setSelectedIds(existingWorkspace.selectedProductIds);
      setOrderingMode(existingWorkspace.ordering.mode);
      setFormPriority(
        getDynamicWorkspaceForms(
          project.products,
          existingWorkspace.ordering.formPriority
        )
      );
    } else {
      const nextNum = (project.workspaces?.length || 0) + 1;
      const def = createDefaultWorkspace('temp', `Product Overview ${nextNum}`, {
        pageSize: 'A3',
        orientation: 'portrait',
      });
      setName(def.name);
      setHeaderTitle(def.design.headerTitle);
      setHeaderSubtitle(def.design.headerSubtitle);
      setPageSize(def.pageSize);
      setOrientation(def.orientation);
      setCustomWidthMm(297);
      setCustomHeightMm(420);
      setLayoutMode(def.layoutMode);
      setPageDistribution(def.pageDistribution);
      setColumns(def.design.columns);
      setCardGapMm(def.design.cardGapMm);
      setMarginMm(def.design.marginsMm.top);
      setBgMode('solid');
      setBgColor('#ffffff');
      setBgImageUrl('');
      setLogoUrl(
        project.design.header.logoAssetUrl ||
          project.design.footer.logoCustomUrl ||
          ''
      );
      setShowLogo(true);
      setShowHeader(true);
      setSelectionMode('all');
      setSelectedIds(project.products.map((p) => p.id));
      setOrderingMode('form-priority');
      setFormPriority(dynamicForms);
    }
    setSearchQuery('');
    setFormFilter('all');
    setCategoryFilter('all');
  }, [showWorkspaceSetupModal, existingWorkspace, project, dynamicForms]);

  const filteredPickerProducts = useMemo(() => {
    if (!project) return [];
    return project.products.filter((prod) => {
      if (formFilter !== 'all' && classifyWorkspaceExactForm(prod) !== formFilter) {
        return false;
      }
      if (
        categoryFilter !== 'all' &&
        ((prod.therapeuticCategory || '').trim() || 'Uncategorized') !==
          categoryFilter
      ) {
        return false;
      }
      return workspaceProductMatchesQuery(prod, searchQuery);
    });
  }, [project, formFilter, categoryFilter, searchQuery]);

  if (!showWorkspaceSetupModal || !project) return null;

  const dims = getWorkspaceDimensionsMm(
    pageSize,
    orientation,
    customWidthMm,
    customHeightMm
  );

  const applyRecommendedColsForPage = (
    nextSize: WorkspacePageSize,
    nextOrient: WorkspaceOrientation
  ) => {
    if (nextSize === 'A3') {
      setColumns(nextOrient === 'landscape' ? 8 : 6);
    } else if (nextSize === 'A4') {
      setColumns(nextOrient === 'landscape' ? 5 : 4);
    }
  };

  const toggleProductSelection = (id: string) => {
    setSelectionMode('selected');
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllCatalog = () => {
    setSelectionMode('selected');
    setSelectedIds(project.products.map((p) => p.id));
  };

  const handleSelectFiltered = () => {
    setSelectionMode('selected');
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const p of filteredPickerProducts) next.add(p.id);
      return [...next];
    });
  };

  const handleClearSelection = () => {
    setSelectionMode('selected');
    setSelectedIds([]);
  };

  const movePriorityItem = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= formPriority.length) return;
    const copy = [...formPriority];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setFormPriority(copy);
  };

  const handleAssetUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'background' | 'logo'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAsset(true);
    try {
      const uploaded = await uploadAssetFile(file, kind, file.name);
      if (kind === 'background') {
        setBgImageUrl(uploaded.url);
        setBgMode('image');
      } else {
        setLogoUrl(uploaded.url);
        setShowLogo(true);
      }
    } finally {
      setUploadingAsset(false);
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim() || 'UMCO Product Overview Sheet';
    const nextMargins = {
      top: marginMm,
      right: marginMm,
      bottom: marginMm,
      left: marginMm,
    };

    if (existingWorkspace) {
      updateWorkspace(existingWorkspace.id, (ws) => ({
        ...ws,
        name: trimmedName,
        pageSize,
        orientation,
        customWidthMm: pageSize === 'custom' ? customWidthMm : ws.customWidthMm,
        customHeightMm: pageSize === 'custom' ? customHeightMm : ws.customHeightMm,
        layoutMode,
        pageDistribution,
        selectionMode,
        selectedProductIds: selectedIds,
        ordering: {
          ...ws.ordering,
          mode: orderingMode,
          formPriority,
        },
        design: {
          ...ws.design,
          columns,
          cardGapMm,
          marginsMm: nextMargins,
          backgroundMode: bgMode,
          backgroundColor: bgColor,
          backgroundImageUrl: bgImageUrl,
          showHeader,
          headerTitle: headerTitle.trim() || trimmedName,
          headerSubtitle,
          showLogo,
          logoUrl,
        },
      }));
    } else {
      const base = createDefaultWorkspace('temp', trimmedName, {
        pageSize,
        orientation,
      });
      createWorkspace(trimmedName, {
        pageSize,
        orientation,
        customWidthMm: pageSize === 'custom' ? customWidthMm : undefined,
        customHeightMm: pageSize === 'custom' ? customHeightMm : undefined,
        layoutMode,
        pageDistribution,
        selectionMode,
        selectedProductIds: selectedIds,
        ordering: {
          mode: orderingMode,
          formPriority,
          categoryPriority: dynamicCategories,
          secondarySort: 'productName',
          manualProductIds: project.products.map((p) => p.id),
        },
        design: {
          ...base.design,
          columns,
          cardGapMm,
          marginsMm: nextMargins,
          backgroundMode: bgMode,
          backgroundColor: bgColor,
          backgroundImageUrl: bgImageUrl,
          showHeader,
          headerTitle: headerTitle.trim() || trimmedName,
          headerSubtitle,
          showLogo,
          logoUrl,
        },
      });
    }

    setShowWorkspaceSetupModal(false, null);
  };

  const activeCount =
    selectionMode === 'all' ? project.products.length : selectedIds.length;

  return (
    <div
      className="modal-backdrop"
      onClick={() => setShowWorkspaceSetupModal(false, null)}
    >
      <div
        className="modal-card"
        data-testid="workspace-setup-modal"
        style={{ maxWidth: 920, width: '94vw', maxHeight: '90vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 style={{ margin: 0 }}>
              {existingWorkspace
                ? 'Edit Product Overview Workspace'
                : 'Add Product Overview Workspace'}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#6b7280' }}>
              Free-layout multi-product sheet ({dims.widthMm} × {dims.heightMm} mm ·{' '}
              {orientation}) — Alternative Products excluded automatically.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={() => setShowWorkspaceSetupModal(false, null)}
          >
            <X size={16} />
          </button>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}
        >
          <div
            className="modal-body"
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1.15fr',
              gap: 16,
              overflowY: 'auto',
            }}
          >
            {/* Left column: Page geometry, background & ordering */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="prop-section">
                <div className="prop-section-title">1. Page Size & Orientation</div>
                <div className="field-row">
                  <label className="field-label">Workspace Name</label>
                  <input
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. UMCO All Creams & Gels A3"
                    required
                  />
                </div>

                <div className="field-row">
                  <label className="field-label">
                    Paper Size ({dims.widthMm} × {dims.heightMm} mm)
                  </label>
                  <div className="field-grid-3">
                    {(['A3', 'A4', 'custom'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        className={`btn ${pageSize === sz ? 'btn-active' : ''}`}
                        onClick={() => {
                          setPageSize(sz);
                          applyRecommendedColsForPage(sz, orientation);
                        }}
                      >
                        {sz === 'custom' ? 'Custom' : sz}
                      </button>
                    ))}
                  </div>
                </div>

                {pageSize === 'custom' && (
                  <div className="field-grid-2">
                    <div className="field-row">
                      <label className="field-label">Width (mm)</label>
                      <input
                        className="input"
                        type="number"
                        min={100}
                        max={1200}
                        value={customWidthMm}
                        onChange={(e) =>
                          setCustomWidthMm(Math.max(100, Number(e.target.value) || 297))
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">Height (mm)</label>
                      <input
                        className="input"
                        type="number"
                        min={100}
                        max={1200}
                        value={customHeightMm}
                        onChange={(e) =>
                          setCustomHeightMm(Math.max(100, Number(e.target.value) || 420))
                        }
                      />
                    </div>
                  </div>
                )}

                <div className="field-row">
                  <label className="field-label">Orientation</label>
                  <div className="field-grid-2">
                    <button
                      type="button"
                      className={`btn ${orientation === 'portrait' ? 'btn-active' : ''}`}
                      onClick={() => {
                        setOrientation('portrait');
                        applyRecommendedColsForPage(pageSize, 'portrait');
                      }}
                    >
                      Portrait (عمودي)
                    </button>
                    <button
                      type="button"
                      className={`btn ${orientation === 'landscape' ? 'btn-active' : ''}`}
                      onClick={() => {
                        setOrientation('landscape');
                        applyRecommendedColsForPage(pageSize, 'landscape');
                      }}
                    >
                      Landscape (أفقي)
                    </button>
                  </div>
                </div>

                <div className="field-grid-3">
                  <div className="field-row">
                    <label className="field-label">Layout Style</label>
                    <select
                      className="select"
                      value={layoutMode}
                      onChange={(e) =>
                        setLayoutMode(e.target.value as WorkspaceLayoutMode)
                      }
                    >
                      <option value="cards">Product Cards</option>
                      <option value="grid">Grid Layout</option>
                      <option value="compact">Compact Product</option>
                      <option value="image-details">Image + Details</option>
                      <option value="grouped-form">Grouped by Form</option>
                      <option value="grouped-category">Grouped by Category</option>
                    </select>
                  </div>
                  <div className="field-row">
                    <label className="field-label">Columns</label>
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={10}
                      value={columns}
                      onChange={(e) =>
                        setColumns(Math.max(1, Math.min(10, Number(e.target.value) || 4)))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <label className="field-label">Margins (mm)</label>
                    <input
                      className="input"
                      type="number"
                      min={0}
                      max={40}
                      value={marginMm}
                      onChange={(e) =>
                        setMarginMm(Math.max(0, Math.min(40, Number(e.target.value) || 0)))
                      }
                    />
                  </div>
                </div>

                <div className="field-grid-2">
                  <div className="field-row">
                    <label className="field-label">Page Flow</label>
                    <select
                      className="select"
                      value={pageDistribution}
                      onChange={(e) =>
                        setPageDistribution(
                          e.target.value as WorkspacePageDistribution
                        )
                      }
                    >
                      <option value="single-page">Single Sheet (All Fit)</option>
                      <option value="multi-page">Multi-Page Workspace</option>
                    </select>
                  </div>
                  <div className="field-row">
                    <label className="field-label">Card Spacing (mm)</label>
                    <input
                      className="input"
                      type="number"
                      step="any"
                      min={1}
                      max={20}
                      value={cardGapMm}
                      onChange={(e) =>
                        setCardGapMm(Math.max(1, Math.min(20, Number(e.target.value) || 3)))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="prop-section">
                <div className="prop-section-title">2. Header, Logo & Background</div>
                <div className="field-row">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={showHeader}
                      onChange={(e) => setShowHeader(e.target.checked)}
                    />
                    Show Workspace Header Banner
                  </label>
                </div>
                {showHeader && (
                  <>
                    <div className="field-row">
                      <label className="field-label">Header Title</label>
                      <input
                        className="input"
                        dir="auto"
                        value={headerTitle}
                        onChange={(e) => setHeaderTitle(e.target.value)}
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">Subtitle</label>
                      <input
                        className="input"
                        dir="auto"
                        value={headerSubtitle}
                        onChange={(e) => setHeaderSubtitle(e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div className="field-grid-2">
                  <div className="field-row">
                    <label className="field-label">Background Mode</label>
                    <select
                      className="select"
                      value={bgMode}
                      onChange={(e) =>
                        setBgMode(e.target.value as 'solid' | 'image' | 'transparent')
                      }
                    >
                      <option value="solid">Solid Color</option>
                      <option value="image">Background Image</option>
                      <option value="transparent">Transparent</option>
                    </select>
                  </div>
                  {bgMode === 'solid' && (
                    <div className="field-row">
                      <label className="field-label">Background Color</label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          type="color"
                          value={bgColor}
                          onChange={(e) => setBgColor(e.target.value)}
                          style={{ width: 34, height: 30, padding: 0, border: 'none' }}
                        />
                        <input
                          className="input"
                          value={bgColor}
                          onChange={(e) => setBgColor(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                  {bgMode === 'image' && (
                    <div className="field-row">
                      <label className="field-label">Upload Background</label>
                      <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                        <Upload size={13} />
                        {uploadingAsset ? 'Uploading...' : 'Upload Image'}
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(e) => void handleAssetUpload(e, 'background')}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {bgMode === 'image' && assets.some((a) => a.category === 'background') && (
                  <div className="field-row">
                    <label className="field-label">Or Choose Uploaded Background</label>
                    <select
                      className="select"
                      value={bgImageUrl}
                      onChange={(e) => setBgImageUrl(e.target.value)}
                    >
                      <option value="">-- Select asset --</option>
                      {assets
                        .filter((a) => a.category === 'background')
                        .map((a) => (
                          <option key={a.id} value={a.url}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="field-grid-2" style={{ alignItems: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={showLogo}
                      onChange={(e) => setShowLogo(e.target.checked)}
                    />
                    Show Company Logo
                  </label>
                  <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={13} /> Upload Logo
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => void handleAssetUpload(e, 'logo')}
                    />
                  </label>
                </div>
              </div>

              <div className="prop-section">
                <div className="prop-section-title">3. Product Ordering & Priority</div>
                <div className="field-row">
                  <select
                    className="select"
                    value={orderingMode}
                    onChange={(e) =>
                      setOrderingMode(e.target.value as WorkspaceOrderingMode)
                    }
                  >
                    <option value="form-priority">
                      Dosage Form Priority (e.g. Creams → Gels → Ointments)
                    </option>
                    <option value="category-priority">Therapeutic Category Priority</option>
                    <option value="manual">Manual Order (Drag & Drop)</option>
                  </select>
                </div>

                {orderingMode === 'form-priority' && (
                  <>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          setFormPriority(
                            applyPriorityPresetList(dynamicForms, [
                              'Cream',
                              'Gel',
                              'Ointment',
                            ])
                          )
                        }
                      >
                        Creams → Gels → Ointments
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          setFormPriority(
                            applyPriorityPresetList(dynamicForms, [
                              'Gel',
                              'Cream',
                              'Solution',
                            ])
                          )
                        }
                      >
                        Gels → Creams → Solutions
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          setFormPriority(
                            applyPriorityPresetList(dynamicForms, [
                              'Drops',
                              'Spray',
                              'Solution',
                            ])
                          )
                        }
                      >
                        Drops → Sprays → Solutions
                      </button>
                    </div>
                    <div
                      style={{
                        maxHeight: 130,
                        overflowY: 'auto',
                        border: '1px solid #e5e7eb',
                        borderRadius: 6,
                        padding: 6,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      {formPriority.map((form, idx) => (
                        <div
                          key={form}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: 12,
                            padding: '3px 6px',
                            background: '#f9fafb',
                            borderRadius: 4,
                          }}
                        >
                          <span>
                            <strong>{idx + 1}.</strong> {form}
                          </span>
                          <span style={{ display: 'flex', gap: 4 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={idx === 0}
                              onClick={() => movePriorityItem(idx, -1)}
                              style={{ padding: '1px 6px' }}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={idx === formPriority.length - 1}
                              onClick={() => movePriorityItem(idx, 1)}
                              style={{ padding: '1px 6px' }}
                            >
                              ↓
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Right column: Product Selection (references existing DB products, NO duplicates) */}
            <div className="prop-section" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <div className="prop-section-title">
                4. Select Products ({activeCount} / {project.products.length} Included)
              </div>

              <div className="field-grid-2" style={{ marginBottom: 8 }}>
                <button
                  type="button"
                  data-testid="ws-include-all-btn"
                  className={`btn ${selectionMode === 'all' ? 'btn-active' : ''}`}
                  onClick={() => setSelectionMode('all')}
                >
                  Include All Products ({project.products.length})
                </button>
                <button
                  type="button"
                  data-testid="ws-selected-only-btn"
                  className={`btn ${selectionMode === 'selected' ? 'btn-active' : ''}`}
                  onClick={() => setSelectionMode('selected')}
                >
                  Selected Products Only ({selectedIds.length})
                </button>
              </div>

              {selectionMode === 'all' && (
                <div
                  style={{
                    fontSize: 12,
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    color: '#1e3a8a',
                    padding: '8px 10px',
                    borderRadius: 6,
                    marginBottom: 8,
                  }}
                >
                  All {project.products.length} original UMCO database products will be rendered
                  using live references (edits to catalog products sync automatically, no
                  duplicates).
                </div>
              )}

              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search
                    size={14}
                    style={{ position: 'absolute', left: 8, top: 9, color: '#6b7280' }}
                  />
                  <input
                    className="input"
                    style={{ paddingLeft: 28 }}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Arabic/English name or active ingredient..."
                  />
                </div>
                <select
                  className="select"
                  style={{ width: 125 }}
                  value={formFilter}
                  onChange={(e) => setFormFilter(e.target.value)}
                >
                  <option value="all">All Forms</option>
                  {dynamicForms.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  style={{ width: 145 }}
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="all">All Specialties</option>
                  {dynamicCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleSelectAllCatalog}
                >
                  Select All ({project.products.length})
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleSelectFiltered}
                >
                  Add Filtered ({filteredPickerProducts.length})
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleClearSelection}
                >
                  Clear Selection
                </button>
              </div>

              <div
                style={{
                  flex: 1,
                  minHeight: 280,
                  maxHeight: 420,
                  overflowY: 'auto',
                  border: '1px solid #e5e7eb',
                  borderRadius: 6,
                  padding: 6,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  opacity: selectionMode === 'all' ? 0.72 : 1,
                }}
              >
                {filteredPickerProducts.map((prod) => {
                  const isChecked =
                    selectionMode === 'all' || selectedIds.includes(prod.id);
                  const imgUrl = prod.productImages[0]?.url;
                  const exactForm = classifyWorkspaceExactForm(prod);
                  return (
                    <label
                      key={prod.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '5px 8px',
                        borderRadius: 5,
                        border: isChecked
                          ? '1px solid #fca5a5'
                          : '1px solid transparent',
                        background: isChecked ? '#fef2f2' : '#ffffff',
                        cursor: 'pointer',
                        fontSize: 12,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleProductSelection(prod.id)}
                        style={{ display: 'none' }}
                      />
                      {isChecked ? (
                        <CheckSquare size={15} color="#c81d25" />
                      ) : (
                        <Square size={15} color="#9ca3af" />
                      )}
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={prod.productName}
                          style={{
                            width: 26,
                            height: 26,
                            objectFit: 'contain',
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 26,
                            height: 26,
                            background: '#f3f4f6',
                            borderRadius: 4,
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: '#111827' }}>
                          {prod.productName}{' '}
                          {prod.productNameArabic ? (
                            <span dir="rtl" style={{ fontWeight: 600, color: '#4b5563' }}>
                              — {prod.productNameArabic}
                            </span>
                          ) : null}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: '#6b7280',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {prod.activeIngredients
                            .map((i) => `${i.name} ${i.amount}${i.unit}`)
                            .join(', ') || 'No active ingredients listed'}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 4,
                          background: '#fee2e2',
                          color: '#991b1b',
                          flexShrink: 0,
                        }}
                      >
                        {exactForm}
                      </span>
                    </label>
                  );
                })}
                {filteredPickerProducts.length === 0 && (
                  <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: '#6b7280' }}>
                    No products match your search criteria.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn"
              onClick={() => setShowWorkspaceSetupModal(false, null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              data-testid="workspace-save-btn"
              disabled={selectionMode === 'selected' && selectedIds.length === 0}
            >
              {existingWorkspace
                ? 'Save Workspace Settings'
                : 'Create Product Overview Workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
