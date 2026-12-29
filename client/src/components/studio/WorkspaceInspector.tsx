import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  CopyPlus,
  Download,
  Eye,
  EyeOff,
  Grid,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  ListChecks,
  Lock,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Type,
  Unlock,
  Upload,
} from 'lucide-react';
import type {
  WorkspaceCardElementKey,
  WorkspaceImagePosition,
  WorkspaceLayoutMode,
  WorkspaceOrderingMode,
  WorkspacePageDistribution,
  WorkspacePageSize,
  WorkspaceSecondarySort,
} from '@shared/types';
import { getWorkspaceDimensionsMm } from '@shared/defaults';
import {
  useCatalogStore,
  type WorkspaceInspectorSection,
} from '../../store/catalogStore';
import {
  buildWorkspaceLayoutPlan,
  getDynamicWorkspaceCategories,
  getDynamicWorkspaceForms,
} from '../../utils/workspaceEngine';

function applyPresetOrder(allItems: string[], preferred: string[]): string[] {
  const byLower = new Map(allItems.map((x) => [x.toLowerCase(), x]));
  const ordered: string[] = [];
  for (const p of preferred) {
    const match = byLower.get(p.toLowerCase());
    if (match && !ordered.includes(match)) ordered.push(match);
  }
  for (const item of allItems) {
    if (!ordered.includes(item)) ordered.push(item);
  }
  return ordered;
}

const ELEMENT_LABELS: Record<WorkspaceCardElementKey, string> = {
  productName: 'Product Name (EN)',
  arabicName: 'Arabic Name',
  dosageForm: 'Dosage Form',
  ingredients: 'Active Ingredients & Conc.',
  arabicDescription: 'Arabic Description',
};

const ELEMENT_SHOW_FLAG: Record<
  WorkspaceCardElementKey,
  | 'showProductName'
  | 'showArabicName'
  | 'showDosageForm'
  | 'showIngredients'
  | 'showArabicDescription'
> = {
  productName: 'showProductName',
  arabicName: 'showArabicName',
  dosageForm: 'showDosageForm',
  ingredients: 'showIngredients',
  arabicDescription: 'showArabicDescription',
};

const DISPLAY_LAYOUT_PRESETS: Array<{
  key: string;
  label: string;
  imagePosition: WorkspaceImagePosition;
  layoutMode?: WorkspaceLayoutMode;
}> = [
  { key: 'left', label: 'Image Left', imagePosition: 'left', layoutMode: 'cards' },
  { key: 'right', label: 'Image Right', imagePosition: 'right', layoutMode: 'cards' },
  { key: 'top', label: 'Image Top', imagePosition: 'top', layoutMode: 'cards' },
  { key: 'bottom', label: 'Image Bottom', imagePosition: 'bottom', layoutMode: 'cards' },
  {
    key: 'side',
    label: 'Side by Side',
    imagePosition: 'side-by-side',
    layoutMode: 'image-details',
  },
  { key: 'compact', label: 'Compact', imagePosition: 'top', layoutMode: 'compact' },
  { key: 'custom', label: 'Custom Layout', imagePosition: 'top', layoutMode: 'custom' },
];

export const WorkspaceInspector: React.FC = () => {
  const {
    project,
    assets,
    fonts,
    workspacePresets,
    activeWorkspaceId,
    activeWorkspacePageIndex,
    selectedWorkspaceProductId,
    workspaceInspectorTab,
    setWorkspaceInspectorTab,
    setSelectedWorkspaceProductId,
    setShowWorkspaceSetupModal,
    setShowWorkspaceExportModal,
    setShowWorkspacePreviewModal,
    setWorkspaceActionModal,
    updateWorkspace,
    autoArrangeWorkspace,
    updateWorkspaceCardOverride,
    duplicateWorkspaceCard,
    excludeProductFromWorkspace,
    applyWorkspaceDesignToAllProducts,
    applyWorkspacePreset,
    resetWorkspaceDesign,
    updateWorkspacePageBackground,
    saveCurrentAsWorkspacePreset,
    deleteWorkspacePresetById,
    uploadAssetFile,
    saveNow,
  } = useCatalogStore();

  const [bgScope, setBgScope] = useState<'global' | 'page'>('global');
  const [presetName, setPresetName] = useState('');
  const [presetDesc, setPresetDesc] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const workspace = useMemo(
    () =>
      (project?.workspaces || []).find((w) => w.id === activeWorkspaceId) || null,
    [project, activeWorkspaceId]
  );

  const plan = useMemo(() => {
    if (!project || !workspace) return null;
    return buildWorkspaceLayoutPlan(project, workspace);
  }, [project, workspace]);

  if (!project || !workspace || !plan) {
    return (
      <div className="props-empty" style={{ padding: 16 }}>
        Select or create a Product Print Workspace to open Full Design Control.
      </div>
    );
  }

  const dims = getWorkspaceDimensionsMm(
    workspace.pageSize,
    workspace.orientation,
    workspace.customWidthMm,
    workspace.customHeightMm
  );

  const dynamicForms = getDynamicWorkspaceForms(
    project.products,
    workspace.ordering.formPriority
  );
  const dynamicCategories = getDynamicWorkspaceCategories(
    project.products,
    workspace.ordering.categoryPriority
  );

  const dupEntry = (workspace.duplicatedCards || []).find(
    (d) => d.instanceId === selectedWorkspaceProductId
  );
  const selectedBaseProduct = selectedWorkspaceProductId
    ? project.products.find(
        (p) => p.id === (dupEntry ? dupEntry.productId : selectedWorkspaceProductId)
      ) || null
    : null;
  const selectedKey = selectedWorkspaceProductId || '';
  const selectedOverride = selectedKey
    ? workspace.cardOverrides?.[selectedKey] || {}
    : {};
  const isCustomCardMode = Boolean(
    selectedBaseProduct && selectedOverride.customOverrideEnabled
  );

  const excludedCount = workspace.excludedProductIds?.length || 0;
  const currentPageIdx = Math.max(
    0,
    Math.min(activeWorkspacePageIndex, Math.max(0, plan.pages.length - 1))
  );
  const pageBgOverride = workspace.pageBackgrounds?.[String(currentPageIdx)];

  const updateDesignPatch = (patch: Partial<typeof workspace.design>) => {
    updateWorkspace(workspace.id, (ws) => ({
      ...ws,
      design: { ...ws.design, ...patch },
    }));
  };

  const updateGridPatch = (patch: Partial<typeof workspace.planningGrid>) => {
    updateWorkspace(workspace.id, (ws) => ({
      ...ws,
      planningGrid: { ...ws.planningGrid, ...patch },
    }));
  };

  const movePriority = (
    key: 'formPriority' | 'categoryPriority',
    list: string[],
    idx: number,
    delta: -1 | 1
  ) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const next = [...list];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    updateWorkspace(workspace.id, (ws) => ({
      ...ws,
      ordering: { ...ws.ordering, [key]: next },
    }));
  };

  const currentElementOrder: WorkspaceCardElementKey[] =
    (isCustomCardMode && selectedOverride.elementOrder) ||
    workspace.design.elementOrder || [
      'productName',
      'arabicName',
      'dosageForm',
      'ingredients',
      'arabicDescription',
    ];

  const moveElementOrder = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= currentElementOrder.length) return;
    const next = [...currentElementOrder];
    const [moved] = next.splice(idx, 1);
    next.splice(nextIdx, 0, moved);
    if (isCustomCardMode && selectedKey) {
      updateWorkspaceCardOverride(workspace.id, selectedKey, {
        customOverrideEnabled: true,
        elementOrder: next,
      });
    } else {
      updateDesignPatch({ elementOrder: next });
    }
  };

  const isElementVisible = (elKey: WorkspaceCardElementKey): boolean => {
    const flag = ELEMENT_SHOW_FLAG[elKey];
    if (!workspace.design[flag]) return false;
    if (isCustomCardMode && (selectedOverride.hiddenElements || []).includes(elKey)) {
      return false;
    }
    return true;
  };

  const toggleElementVisibility = (elKey: WorkspaceCardElementKey) => {
    const flag = ELEMENT_SHOW_FLAG[elKey];
    if (isCustomCardMode && selectedKey && workspace.design[flag]) {
      const prevHidden = selectedOverride.hiddenElements || [];
      const nextHidden = prevHidden.includes(elKey)
        ? prevHidden.filter((k) => k !== elKey)
        : [...prevHidden, elKey];
      updateWorkspaceCardOverride(workspace.id, selectedKey, {
        customOverrideEnabled: true,
        hiddenElements: nextHidden,
      });
    } else {
      updateDesignPatch({ [flag]: !workspace.design[flag] });
    }
  };

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 2600);
  };

  const toggleAccordion = (sec: WorkspaceInspectorSection) => {
    setWorkspaceInspectorTab(sec);
  };

  const renderAccordionHeader = (
    id: WorkspaceInspectorSection,
    label: string,
    icon: React.ReactNode
  ) => {
    const isOpen = workspaceInspectorTab === id;
    return (
      <button
        type="button"
        className={`ws-accordion-header ${isOpen ? 'open' : ''}`}
        data-testid={`ws-accordion-${id}`}
        onClick={() => toggleAccordion(id)}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {icon}
          <span>{label}</span>
        </span>
        {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      </button>
    );
  };

  const uniqueFontFamilies = Array.from(new Set(fonts.map((f) => f.family)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* Clean Header Summary & Quick Save / Export */}
      <div className="prop-section" style={{ padding: 9 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 6,
            marginBottom: 6,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: 12.5,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              Full Design Control
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              {dims.widthMm} × {dims.heightMm} mm · {plan.products.length} active ·{' '}
              {plan.pages.length} {plan.pages.length === 1 ? 'page' : 'pages'}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={async () => {
              await saveNow();
              notify('Workspace design saved');
            }}
          >
            <Check size={12} /> Save
          </button>
        </div>

        <div className="field-grid-2">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowWorkspacePreviewModal(true)}
          >
            <Eye size={12} /> Preview
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowWorkspaceExportModal(true)}
          >
            <Download size={12} /> Export Sheet
          </button>
        </div>

        {statusNotice && (
          <div
            style={{
              marginTop: 6,
              padding: '4px 8px',
              borderRadius: 5,
              background: '#ecfdf5',
              color: '#047857',
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            {statusNotice}
          </div>
        )}
      </div>

      {/* Selected Product Custom Override Bar */}
      {selectedBaseProduct && (
        <div
          className="prop-section"
          data-testid="selected-card-override-box"
          style={{
            background: '#fff8f6',
            borderColor: '#fca5a5',
            padding: 9,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 12, color: '#991b1b' }}>
              Card: {selectedBaseProduct.productName}
              {dupEntry ? ' (Copy)' : ''}
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSelectedWorkspaceProductId(null)}
            >
              Deselect
            </button>
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11.5,
              fontWeight: 600,
              margin: '6px 0',
            }}
          >
            <input
              type="checkbox"
              data-testid="card-custom-override-toggle"
              checked={Boolean(selectedOverride.customOverrideEnabled)}
              onChange={(e) =>
                updateWorkspaceCardOverride(workspace.id, selectedKey, {
                  customOverrideEnabled: e.target.checked,
                })
              }
            />
            Custom Override (Isolate Edits to This Card)
          </label>

          <div className="field-grid-2" style={{ gap: 4 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                setWorkspaceActionModal({
                  type: 'image',
                  instanceKey: selectedKey,
                  productId: selectedBaseProduct.id,
                })
              }
            >
              <ImageIcon size={12} /> Card Image
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => duplicateWorkspaceCard(workspace.id, selectedKey)}
            >
              <CopyPlus size={12} /> Duplicate
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                setWorkspaceActionModal({
                  type: 'replace',
                  instanceKey: selectedKey,
                  productId: selectedBaseProduct.id,
                })
              }
            >
              <ArrowLeftRight size={12} /> Replace
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                updateWorkspaceCardOverride(workspace.id, selectedKey, {
                  locked: !selectedOverride.locked,
                })
              }
            >
              {selectedOverride.locked ? <Unlock size={12} /> : <Lock size={12} />}
              {selectedOverride.locked ? 'Unlock' : 'Lock'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => excludeProductFromWorkspace(workspace.id, selectedKey)}
              style={{ color: '#b91c1c' }}
            >
              <EyeOff size={12} /> Exclude
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => updateWorkspaceCardOverride(workspace.id, selectedKey, null)}
            >
              <RotateCcw size={12} /> Reset Card
            </button>
          </div>
        </div>
      )}

      {/* Progressive Disclosure Accordions (Section 4) */}
      <div className="ws-accordion-list">
        {/* 1. LAYOUT */}
        <div className="ws-accordion-item">
          {renderAccordionHeader('layout', '1. Layout & Display Modes', <LayoutGrid size={13} />)}
          {workspaceInspectorTab === 'layout' && (
            <div className="ws-accordion-body">
              <div className="field-row">
                <label className="field-label">
                  Product Display Layout{' '}
                  {isCustomCardMode ? '(Selected Card Override)' : '(All Cards)'}
                </label>
                <div className="field-grid-2">
                  {DISPLAY_LAYOUT_PRESETS.map((preset) => {
                    const activePos = isCustomCardMode
                      ? selectedOverride.imagePosition ?? workspace.design.imagePosition
                      : workspace.design.imagePosition;
                    const activeMode = workspace.layoutMode;
                    const isActive =
                      preset.layoutMode === 'compact'
                        ? activeMode === 'compact'
                        : preset.layoutMode === 'custom'
                          ? activeMode === 'custom'
                          : preset.layoutMode === 'image-details'
                            ? activeMode === 'image-details' || activePos === 'side-by-side'
                            : activePos === preset.imagePosition &&
                              activeMode !== 'compact' &&
                              activeMode !== 'custom';
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        data-testid={`layout-preset-${preset.key}`}
                        className={`btn btn-sm ${isActive ? 'btn-active' : ''}`}
                        onClick={() => {
                          if (isCustomCardMode && selectedKey) {
                            updateWorkspaceCardOverride(workspace.id, selectedKey, {
                              customOverrideEnabled: true,
                              imagePosition: preset.imagePosition,
                            });
                          } else {
                            updateWorkspace(workspace.id, (ws) => ({
                              ...ws,
                              layoutMode:
                                preset.layoutMode &&
                                (preset.layoutMode === 'compact' ||
                                  preset.layoutMode === 'custom' ||
                                  preset.layoutMode === 'image-details' ||
                                  ws.layoutMode === 'compact' ||
                                  ws.layoutMode === 'custom' ||
                                  ws.layoutMode === 'image-details')
                                  ? preset.layoutMode
                                  : ws.layoutMode,
                              design: {
                                ...ws.design,
                                imagePosition: preset.imagePosition,
                              },
                            }));
                          }
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="field-row">
                <label className="field-label">Grouping Mode</label>
                <select
                  className="select"
                  value={workspace.layoutMode}
                  onChange={(e) =>
                    updateWorkspace(workspace.id, {
                      layoutMode: e.target.value as WorkspaceLayoutMode,
                    })
                  }
                >
                  <option value="cards">Free Product Cards</option>
                  <option value="grid">Uniform Grid</option>
                  <option value="compact">Compact Density</option>
                  <option value="image-details">Image + Details Side by Side</option>
                  <option value="grouped-form">Grouped by Pharmaceutical Form</option>
                  <option value="grouped-category">Grouped by Therapeutic Category</option>
                  <option value="custom">Custom Free Control</option>
                </select>
              </div>

              <div className="field-grid-3">
                <div className="field-row">
                  <label className="field-label">Columns</label>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={12}
                    value={workspace.design.columns}
                    onChange={(e) =>
                      updateDesignPatch({
                        columns: Math.max(1, Math.min(12, Number(e.target.value) || 4)),
                      })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Card Gap</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={0}
                    max={25}
                    value={workspace.design.cardGapMm}
                    onChange={(e) =>
                      updateDesignPatch({ cardGapMm: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Img/Txt Gap</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={0}
                    max={15}
                    value={workspace.design.imageDetailsGapMm}
                    onChange={(e) =>
                      updateDesignPatch({
                        imageDetailsGapMm: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </div>
              </div>

              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Details Area (%)</label>
                  <input
                    className="input"
                    type="number"
                    min={30}
                    max={85}
                    value={
                      isCustomCardMode
                        ? selectedOverride.detailsWidthPct ??
                          workspace.design.detailsWidthPct ??
                          62
                        : workspace.design.detailsWidthPct ?? 62
                    }
                    onChange={(e) => {
                      const val = Math.max(30, Math.min(85, Number(e.target.value) || 62));
                      if (isCustomCardMode && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          customOverrideEnabled: true,
                          detailsWidthPct: val,
                        });
                      } else {
                        updateDesignPatch({ detailsWidthPct: val });
                      }
                    }}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Card Min H (mm)</label>
                  <input
                    className="input"
                    type="number"
                    placeholder="Auto"
                    value={
                      selectedBaseProduct
                        ? selectedOverride.heightMm ?? ''
                        : workspace.design.cardMinHeightMm ?? ''
                    }
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : null;
                      if (selectedBaseProduct && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          heightMm: val,
                        });
                      } else {
                        updateDesignPatch({ cardMinHeightMm: val });
                      }
                    }}
                  />
                </div>
              </div>

              {selectedBaseProduct && (
                <div className="field-row">
                  <label className="field-label">Selected Card Column Span</label>
                  <select
                    className="select"
                    value={selectedOverride.widthSpan ?? 1}
                    onChange={(e) =>
                      updateWorkspaceCardOverride(workspace.id, selectedKey, {
                        widthSpan: Number(e.target.value) || 1,
                      })
                    }
                  >
                    <option value={1}>1 Column (Standard)</option>
                    <option value={2}>2 Columns Wide</option>
                    <option value={3}>3 Columns Wide</option>
                    <option value={4}>4 Columns Wide</option>
                  </select>
                </div>
              )}

              <div className="field-row">
                <label className="field-label">Element Positions (Reorder Details)</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {currentElementOrder.map((elKey, idx) => {
                    const visible = isElementVisible(elKey);
                    return (
                      <div
                        key={elKey}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '3px 6px',
                          borderRadius: 4,
                          border: '1px solid var(--border-color)',
                          fontSize: 11,
                          background: visible ? 'transparent' : 'var(--bg-subtle)',
                        }}
                      >
                        <span
                          style={{
                            opacity: visible ? 1 : 0.5,
                            textDecoration: visible ? 'none' : 'line-through',
                          }}
                        >
                          {ELEMENT_LABELS[elKey]}
                        </span>
                        <span style={{ display: 'flex', gap: 2 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            data-testid={`ws-el-toggle-${elKey}`}
                            title={
                              visible
                                ? `Hide ${ELEMENT_LABELS[elKey]}`
                                : `Show ${ELEMENT_LABELS[elKey]}`
                            }
                            style={{
                              padding: '1px 5px',
                              height: 20,
                              color: visible ? 'var(--text-secondary)' : '#dc2626',
                            }}
                            onClick={() => toggleElementVisibility(elKey)}
                          >
                            {visible ? <Eye size={11} /> : <EyeOff size={11} />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '1px 5px', height: 20 }}
                            disabled={idx === 0}
                            title="Move Up"
                            onClick={() => moveElementOrder(idx, -1)}
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '1px 5px', height: 20 }}
                            disabled={idx === currentElementOrder.length - 1}
                            title="Move Down"
                            onClick={() => moveElementOrder(idx, 1)}
                          >
                            <ArrowDown size={11} />
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 2. TYPOGRAPHY (Full Design Control) */}
        <div className="ws-accordion-item">
          {renderAccordionHeader('typography', '2. Typography (Full Design)', <Type size={13} />)}
          {workspaceInspectorTab === 'typography' && (
            <div className="ws-accordion-body">
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5 }}>
                  <input
                    type="checkbox"
                    checked={workspace.design.syncWithFullDesign}
                    onChange={(e) =>
                      updateDesignPatch({ syncWithFullDesign: e.target.checked })
                    }
                  />
                  Link Project Full Design
                </label>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  data-testid="ws-apply-all-typography-btn"
                  onClick={() => {
                    applyWorkspaceDesignToAllProducts(workspace.id, true);
                    notify('Applied Typography & Colors to all unlocked cards');
                  }}
                >
                  Apply to All Products
                </button>
              </div>

              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Arabic Font</label>
                  <select
                    className="select"
                    value={workspace.design.arabicFontFamily || 'AbdoLineBold'}
                    onChange={(e) => updateDesignPatch({ arabicFontFamily: e.target.value })}
                  >
                    {uniqueFontFamilies.map((fam) => (
                      <option key={fam} value={fam}>
                        {fam}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-row">
                  <label className="field-label">English Font</label>
                  <select
                    className="select"
                    value={workspace.design.englishFontFamily || 'KabelUltraBT'}
                    onChange={(e) => updateDesignPatch({ englishFontFamily: e.target.value })}
                  >
                    {uniqueFontFamilies.map((fam) => (
                      <option key={fam} value={fam}>
                        {fam}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-grid-3">
                <div className="field-row">
                  <label className="field-label">Name (pt)</label>
                  <input
                    className="input"
                    data-testid="ws-typo-name-pt"
                    type="number"
                    step="any"
                    min={5}
                    max={36}
                    value={
                      isCustomCardMode
                        ? selectedOverride.productNamePt ?? workspace.design.productNamePt
                        : workspace.design.productNamePt
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value) || 9.5;
                      if (isCustomCardMode && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          customOverrideEnabled: true,
                          productNamePt: val,
                        });
                      } else {
                        updateDesignPatch({ productNamePt: val });
                      }
                    }}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Form (pt)</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={5}
                    max={24}
                    value={
                      isCustomCardMode
                        ? selectedOverride.dosageFormPt ?? workspace.design.dosageFormPt
                        : workspace.design.dosageFormPt
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value) || 7;
                      if (isCustomCardMode && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          customOverrideEnabled: true,
                          dosageFormPt: val,
                        });
                      } else {
                        updateDesignPatch({ dosageFormPt: val });
                      }
                    }}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Ingred. (pt)</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={4.5}
                    max={20}
                    value={
                      isCustomCardMode
                        ? selectedOverride.ingredientsPt ?? workspace.design.ingredientsPt
                        : workspace.design.ingredientsPt
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value) || 6.5;
                      if (isCustomCardMode && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          customOverrideEnabled: true,
                          ingredientsPt: val,
                        });
                      } else {
                        updateDesignPatch({ ingredientsPt: val });
                      }
                    }}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Conc. (pt)</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={4.5}
                    max={20}
                    value={
                      isCustomCardMode
                        ? selectedOverride.ingredientQtyPt ??
                          workspace.design.ingredientQtyPt ??
                          workspace.design.ingredientsPt
                        : workspace.design.ingredientQtyPt ?? workspace.design.ingredientsPt
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value) || 6.5;
                      if (isCustomCardMode && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          customOverrideEnabled: true,
                          ingredientQtyPt: val,
                        });
                      } else {
                        updateDesignPatch({ ingredientQtyPt: val });
                      }
                    }}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Arabic (pt)</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={5}
                    max={24}
                    value={
                      isCustomCardMode
                        ? selectedOverride.arabicDescPt ?? workspace.design.arabicDescPt
                        : workspace.design.arabicDescPt
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value) || 7.2;
                      if (isCustomCardMode && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          customOverrideEnabled: true,
                          arabicDescPt: val,
                        });
                      } else {
                        updateDesignPatch({ arabicDescPt: val });
                      }
                    }}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Line Height</label>
                  <input
                    className="input"
                    type="number"
                    step={0.05}
                    min={1}
                    max={2.2}
                    value={workspace.design.lineHeight ?? 1.32}
                    onChange={(e) =>
                      updateDesignPatch({ lineHeight: Number(e.target.value) || 1.32 })
                    }
                  />
                </div>
              </div>

              <div className="field-grid-3">
                <div className="field-row">
                  <label className="field-label">Align</label>
                  <select
                    className="select"
                    value={
                      isCustomCardMode
                        ? selectedOverride.textAlign ?? workspace.design.textAlign
                        : workspace.design.textAlign
                    }
                    onChange={(e) => {
                      const val = e.target.value as 'left' | 'center' | 'right';
                      if (isCustomCardMode && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          customOverrideEnabled: true,
                          textAlign: val,
                        });
                      } else {
                        updateDesignPatch({ textAlign: val });
                      }
                    }}
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </div>
                <div className="field-row">
                  <label className="field-label">Name Weight</label>
                  <select
                    className="select"
                    value={workspace.design.productNameWeight || '800'}
                    onChange={(e) => updateDesignPatch({ productNameWeight: e.target.value })}
                  >
                    <option value="600">SemiBold</option>
                    <option value="700">Bold</option>
                    <option value="800">ExtraBold</option>
                    <option value="900">Black</option>
                  </select>
                </div>
                <div className="field-row">
                  <label className="field-label">Para Gap (mm)</label>
                  <input
                    className="input"
                    type="number"
                    step={0.2}
                    min={0}
                    max={6}
                    value={workspace.design.paragraphSpacingMm ?? 0.5}
                    onChange={(e) =>
                      updateDesignPatch({
                        paragraphSpacingMm: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </div>
              </div>

              <div className="field-grid-2">
                {(
                  [
                    ['titleColor', 'Product Title Color'],
                    ['dosageColor', 'Dosage Form Color'],
                    ['ingredientColor', 'Ingredients Color'],
                    ['arabicDescColor', 'Arabic Text Color'],
                  ] as const
                ).map(([colorKey, label]) => {
                  const val =
                    (isCustomCardMode && selectedOverride[colorKey]) ||
                    workspace.design[colorKey] ||
                    workspace.design.textColor;
                  return (
                    <div key={colorKey} className="field-row">
                      <label className="field-label">{label}</label>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input
                          type="color"
                          value={val}
                          onChange={(e) => {
                            if (isCustomCardMode && selectedKey) {
                              updateWorkspaceCardOverride(workspace.id, selectedKey, {
                                customOverrideEnabled: true,
                                [colorKey]: e.target.value,
                              });
                            } else {
                              updateDesignPatch({ [colorKey]: e.target.value });
                            }
                          }}
                          style={{ width: 26, height: 26, padding: 0, border: 'none' }}
                        />
                        <input
                          className="input"
                          data-testid={`ws-color-${colorKey}`}
                          value={val}
                          onChange={(e) => {
                            if (isCustomCardMode && selectedKey) {
                              updateWorkspaceCardOverride(workspace.id, selectedKey, {
                                customOverrideEnabled: true,
                                [colorKey]: e.target.value,
                              });
                            } else {
                              updateDesignPatch({ [colorKey]: e.target.value });
                            }
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, fontSize: 11.5 }}>
                {(
                  [
                    ['showProductName', 'Product Name'],
                    ['showArabicName', 'Arabic Name'],
                    ['showDosageForm', 'Dosage Form'],
                    ['showIngredients', 'Active Ingredients'],
                    ['showArabicDescription', 'Arabic Description'],
                  ] as const
                ).map(([flag, lbl]) => (
                  <label key={flag} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <input
                      type="checkbox"
                      checked={workspace.design[flag]}
                      onChange={(e) => updateDesignPatch({ [flag]: e.target.checked })}
                    />
                    {lbl}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3. IMAGES */}
        <div className="ws-accordion-item">
          {renderAccordionHeader('images', '3. Product Images & Frame', <ImageIcon size={13} />)}
          {workspaceInspectorTab === 'images' && (
            <div className="ws-accordion-body">
              {selectedBaseProduct && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() =>
                    setWorkspaceActionModal({
                      type: 'image',
                      instanceKey: selectedKey,
                      productId: selectedBaseProduct.id,
                    })
                  }
                >
                  Change Image for {selectedBaseProduct.productName} (Workspace Only)
                </button>
              )}

              <div className="field-grid-3">
                <div className="field-row">
                  <label className="field-label">Img Height (mm)</label>
                  <input
                    className="input"
                    type="number"
                    min={8}
                    max={120}
                    value={
                      isCustomCardMode
                        ? selectedOverride.imageHeightMm ?? workspace.design.imageHeightMm
                        : workspace.design.imageHeightMm
                    }
                    onChange={(e) => {
                      const val = Math.max(8, Number(e.target.value) || 20);
                      if (isCustomCardMode && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          customOverrideEnabled: true,
                          imageHeightMm: val,
                        });
                      } else {
                        updateDesignPatch({ imageHeightMm: val });
                      }
                    }}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Img Width (mm)</label>
                  <input
                    className="input"
                    type="number"
                    placeholder="Auto"
                    value={
                      isCustomCardMode
                        ? selectedOverride.imageWidthMm ?? ''
                        : workspace.design.imageWidthMm ?? ''
                    }
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : null;
                      if (isCustomCardMode && selectedKey) {
                        updateWorkspaceCardOverride(workspace.id, selectedKey, {
                          customOverrideEnabled: true,
                          imageWidthMm: val,
                        });
                      } else {
                        updateDesignPatch({ imageWidthMm: val });
                      }
                    }}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Img Pad (mm)</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={0}
                    max={15}
                    value={workspace.design.imagePaddingMm ?? 0.8}
                    onChange={(e) =>
                      updateDesignPatch({
                        imagePaddingMm: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </div>
              </div>

              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Object Fit</label>
                  <select
                    className="select"
                    value={workspace.design.imageFit || 'contain'}
                    onChange={(e) =>
                      updateDesignPatch({ imageFit: e.target.value as 'contain' | 'cover' })
                    }
                  >
                    <option value="contain">Contain (Preserve Ratio)</option>
                    <option value="cover">Cover</option>
                  </select>
                </div>
                <div className="field-row">
                  <label className="field-label">Box Shadow</label>
                  <select
                    className="select"
                    value={workspace.design.imageBoxShadow || 'none'}
                    onChange={(e) =>
                      updateDesignPatch({
                        imageBoxShadow: e.target.value as 'none' | 'subtle' | 'medium',
                      })
                    }
                  >
                    <option value="none">None</option>
                    <option value="subtle">Subtle</option>
                    <option value="medium">Medium</option>
                  </select>
                </div>
              </div>

              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Image Container Bg</label>
                  <input
                    className="input"
                    value={workspace.design.imageBoxBackgroundColor || 'transparent'}
                    onChange={(e) =>
                      updateDesignPatch({ imageBoxBackgroundColor: e.target.value })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Box Border (px)</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={6}
                    value={workspace.design.imageBoxBorderWidthPx ?? 0}
                    onChange={(e) =>
                      updateDesignPatch({
                        imageBoxBorderWidthPx: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 4. BACKGROUND & PAGE */}
        <div className="ws-accordion-item">
          {renderAccordionHeader('background', '4. Background & Page Setup', <Palette size={13} />)}
          {workspaceInspectorTab === 'background' && (
            <div className="ws-accordion-body">
              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Paper Size</label>
                  <select
                    className="select"
                    value={workspace.pageSize}
                    onChange={(e) => {
                      const sz = e.target.value as WorkspacePageSize;
                      updateWorkspace(workspace.id, (ws) => ({
                        ...ws,
                        pageSize: sz,
                        design: {
                          ...ws.design,
                          columns:
                            sz === 'A3'
                              ? ws.orientation === 'landscape'
                                ? 8
                                : 6
                              : sz === 'A4'
                                ? ws.orientation === 'landscape'
                                  ? 5
                                  : 4
                                : ws.design.columns,
                        },
                      }));
                    }}
                  >
                    <option value="A3">A3 (297 × 420 mm)</option>
                    <option value="A4">A4 (210 × 297 mm)</option>
                    <option value="custom">Custom Dimensions</option>
                  </select>
                </div>
                <div className="field-row">
                  <label className="field-label">Orientation</label>
                  <select
                    className="select"
                    value={workspace.orientation}
                    onChange={(e) => {
                      const orient = e.target.value as 'portrait' | 'landscape';
                      updateWorkspace(workspace.id, (ws) => ({
                        ...ws,
                        orientation: orient,
                        design: {
                          ...ws.design,
                          columns:
                            ws.pageSize === 'A3'
                              ? orient === 'landscape'
                                ? 8
                                : 6
                              : ws.pageSize === 'A4'
                                ? orient === 'landscape'
                                  ? 5
                                  : 4
                                : ws.design.columns,
                        },
                      }));
                    }}
                  >
                    <option value="portrait">Portrait (عمودي)</option>
                    <option value="landscape">Landscape (أفقي)</option>
                  </select>
                </div>
              </div>

              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Page Flow</label>
                  <select
                    className="select"
                    value={workspace.pageDistribution}
                    onChange={(e) =>
                      updateWorkspace(workspace.id, {
                        pageDistribution: e.target.value as WorkspacePageDistribution,
                      })
                    }
                  >
                    <option value="single-page">Single Sheet</option>
                    <option value="multi-page">Multi-Page Workspace</option>
                  </select>
                </div>
                <div className="field-row">
                  <label className="field-label">Margins (mm)</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={40}
                    value={workspace.design.marginsMm.top}
                    onChange={(e) => {
                      const m = Math.max(0, Math.min(40, Number(e.target.value) || 0));
                      updateDesignPatch({
                        marginsMm: { top: m, right: m, bottom: m, left: m },
                      });
                    }}
                  />
                </div>
              </div>

              {/* Global vs Per-Page Background */}
              <div className="field-row">
                <label className="field-label">Background Target</label>
                <div className="field-grid-2">
                  <button
                    type="button"
                    className={`btn btn-sm ${bgScope === 'global' ? 'btn-active' : ''}`}
                    onClick={() => setBgScope('global')}
                  >
                    All Workspace Pages
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${bgScope === 'page' ? 'btn-active' : ''}`}
                    onClick={() => setBgScope('page')}
                  >
                    Page {currentPageIdx + 1} Only
                  </button>
                </div>
              </div>

              {(() => {
                const activeBg =
                  bgScope === 'page'
                    ? pageBgOverride || {
                        backgroundMode: workspace.design.backgroundMode,
                        backgroundColor: workspace.design.backgroundColor,
                        backgroundImageUrl: workspace.design.backgroundImageUrl,
                        backgroundFit: workspace.design.backgroundFit,
                        backgroundOpacity: workspace.design.backgroundOpacity,
                      }
                    : {
                        backgroundMode: workspace.design.backgroundMode,
                        backgroundColor: workspace.design.backgroundColor,
                        backgroundImageUrl: workspace.design.backgroundImageUrl,
                        backgroundFit: workspace.design.backgroundFit,
                        backgroundOpacity: workspace.design.backgroundOpacity,
                      };
                const setBg = (patch: Partial<typeof activeBg>) => {
                  const next = { ...activeBg, ...patch };
                  if (bgScope === 'page') {
                    updateWorkspacePageBackground(workspace.id, currentPageIdx, next);
                  } else {
                    updateDesignPatch(next);
                  }
                };

                return (
                  <>
                    <div className="field-grid-2">
                      <div className="field-row">
                        <label className="field-label">Page Bg Mode</label>
                        <select
                          className="select"
                          value={activeBg.backgroundMode}
                          onChange={(e) =>
                            setBg({
                              backgroundMode: e.target.value as
                                | 'solid'
                                | 'image'
                                | 'transparent',
                            })
                          }
                        >
                          <option value="solid">Solid Color</option>
                          <option value="image">Image Background</option>
                          <option value="transparent">Transparent</option>
                        </select>
                      </div>
                      {activeBg.backgroundMode === 'solid' && (
                        <div className="field-row">
                          <label className="field-label">Color</label>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <input
                              type="color"
                              value={activeBg.backgroundColor}
                              onChange={(e) => setBg({ backgroundColor: e.target.value })}
                              style={{ width: 26, height: 26, padding: 0, border: 'none' }}
                            />
                            <input
                              className="input"
                              value={activeBg.backgroundColor}
                              onChange={(e) => setBg({ backgroundColor: e.target.value })}
                            />
                          </div>
                        </div>
                      )}
                      {activeBg.backgroundMode === 'image' && (
                        <div className="field-row">
                          <label className="field-label">Upload Bg</label>
                          <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                            <Upload size={12} /> Choose
                            <input
                              type="file"
                              accept="image/*"
                              hidden
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const uploaded = await uploadAssetFile(file, 'background');
                                setBg({ backgroundImageUrl: uploaded.url, backgroundMode: 'image' });
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      )}
                    </div>

                    {bgScope === 'page' && pageBgOverride && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          updateWorkspacePageBackground(workspace.id, currentPageIdx, null)
                        }
                      >
                        Reset Page {currentPageIdx + 1} to Default Workspace Bg
                      </button>
                    )}

                    {activeBg.backgroundMode === 'image' &&
                      assets.some((a) => a.category === 'background') && (
                        <select
                          className="select"
                          value={activeBg.backgroundImageUrl}
                          onChange={(e) => setBg({ backgroundImageUrl: e.target.value })}
                        >
                          <option value="">-- Choose background asset --</option>
                          {assets
                            .filter((a) => a.category === 'background')
                            .map((a) => (
                              <option key={a.id} value={a.url}>
                                {a.name}
                              </option>
                            ))}
                        </select>
                      )}
                  </>
                );
              })()}

              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Card Fill Color</label>
                  <input
                    className="input"
                    value={workspace.design.cardBackgroundColor}
                    onChange={(e) =>
                      updateDesignPatch({ cardBackgroundColor: e.target.value })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Card Border</label>
                  <input
                    className="input"
                    value={workspace.design.cardBorderColor}
                    onChange={(e) =>
                      updateDesignPatch({ cardBorderColor: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="field-grid-3">
                <div className="field-row">
                  <label className="field-label">Card Pad</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={0.5}
                    max={15}
                    value={workspace.design.cardPaddingMm}
                    onChange={(e) =>
                      updateDesignPatch({ cardPaddingMm: Number(e.target.value) || 2 })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Radius (mm)</label>
                  <input
                    className="input"
                    type="number"
                    step={0.5}
                    min={0}
                    max={12}
                    value={workspace.design.borderRadiusMm}
                    onChange={(e) =>
                      updateDesignPatch({ borderRadiusMm: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Shadow</label>
                  <select
                    className="select"
                    value={workspace.design.shadow}
                    onChange={(e) =>
                      updateDesignPatch({
                        shadow: e.target.value as 'none' | 'subtle' | 'medium',
                      })
                    }
                  >
                    <option value="none">Flat</option>
                    <option value="subtle">Subtle</option>
                    <option value="medium">Medium</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, fontSize: 11.5 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input
                    type="checkbox"
                    checked={workspace.design.showHeader}
                    onChange={(e) => updateDesignPatch({ showHeader: e.target.checked })}
                  />
                  Header
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input
                    type="checkbox"
                    checked={workspace.design.showLogo}
                    onChange={(e) => updateDesignPatch({ showLogo: e.target.checked })}
                  />
                  Logo
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input
                    type="checkbox"
                    checked={workspace.design.showFooter}
                    onChange={(e) => updateDesignPatch({ showFooter: e.target.checked })}
                  />
                  Footer
                </label>
              </div>
            </div>
          )}
        </div>

        {/* 5. PRODUCT MANAGEMENT */}
        <div className="ws-accordion-item">
          {renderAccordionHeader('products', '5. Product Management & Order', <ListChecks size={13} />)}
          {workspaceInspectorTab === 'products' && (
            <div className="ws-accordion-body">
              <div className="field-grid-2">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowWorkspaceSetupModal(true, workspace.id)}
                >
                  <Layers size={12} /> Add / Select ({plan.products.length})
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  data-testid="inspector-excluded-btn"
                  onClick={() => setWorkspaceActionModal({ type: 'excluded' })}
                >
                  <EyeOff size={12} /> Excluded ({excludedCount})
                </button>
              </div>

              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => autoArrangeWorkspace(workspace.id)}
              >
                <RefreshCw size={12} /> Auto Arrange by Priority
              </button>

              <div className="field-row">
                <label className="field-label">Ordering Strategy</label>
                <select
                  className="select"
                  value={workspace.ordering.mode}
                  onChange={(e) =>
                    updateWorkspace(workspace.id, (ws) => ({
                      ...ws,
                      ordering: {
                        ...ws.ordering,
                        mode: e.target.value as WorkspaceOrderingMode,
                      },
                    }))
                  }
                >
                  <option value="form-priority">Pharmaceutical Form Priority</option>
                  <option value="category-priority">Therapeutic Category Priority</option>
                  <option value="manual">Manual Order (Drag & Drop)</option>
                </select>
              </div>

              <div className="field-row">
                <label className="field-label">Secondary Sort</label>
                <select
                  className="select"
                  value={workspace.ordering.secondarySort}
                  onChange={(e) =>
                    updateWorkspace(workspace.id, (ws) => ({
                      ...ws,
                      ordering: {
                        ...ws.ordering,
                        secondarySort: e.target.value as WorkspaceSecondarySort,
                      },
                    }))
                  }
                >
                  <option value="productName">Product Name (A → Z)</option>
                  <option value="therapeuticCategory">Therapeutic Category</option>
                  <option value="dosageForm">Dosage Form</option>
                  <option value="originalOrder">Original Import Order</option>
                </select>
              </div>

              {workspace.ordering.mode === 'form-priority' && (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        updateWorkspace(workspace.id, (ws) => ({
                          ...ws,
                          ordering: {
                            ...ws.ordering,
                            formPriority: applyPresetOrder(dynamicForms, [
                              'Cream',
                              'Gel',
                              'Ointment',
                            ]),
                          },
                        }))
                      }
                    >
                      Creams → Gels → Ointments
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        updateWorkspace(workspace.id, (ws) => ({
                          ...ws,
                          ordering: {
                            ...ws.ordering,
                            formPriority: applyPresetOrder(dynamicForms, [
                              'Drops',
                              'Spray',
                              'Solution',
                            ]),
                          },
                        }))
                      }
                    >
                      Drops → Sprays → Solutions
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {dynamicForms.map((form, idx) => (
                      <div
                        key={form}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '3px 7px',
                          borderRadius: 4,
                          border: '1px solid var(--border-color)',
                          fontSize: 11.5,
                        }}
                      >
                        <span>
                          <strong>{idx + 1}.</strong> {form}
                        </span>
                        <span style={{ display: 'flex', gap: 3 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '1px 5px', height: 20 }}
                            disabled={idx === 0}
                            onClick={() =>
                              movePriority('formPriority', dynamicForms, idx, -1)
                            }
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '1px 5px', height: 20 }}
                            disabled={idx === dynamicForms.length - 1}
                            onClick={() =>
                              movePriority('formPriority', dynamicForms, idx, 1)
                            }
                          >
                            <ArrowDown size={11} />
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {workspace.ordering.mode === 'category-priority' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {dynamicCategories.map((cat, idx) => (
                    <div
                      key={cat}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '3px 7px',
                        borderRadius: 4,
                        border: '1px solid var(--border-color)',
                        fontSize: 11.5,
                      }}
                    >
                      <span>
                        <strong>{idx + 1}.</strong> {cat}
                      </span>
                      <span style={{ display: 'flex', gap: 3 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '1px 5px', height: 20 }}
                          disabled={idx === 0}
                          onClick={() =>
                            movePriority('categoryPriority', dynamicCategories, idx, -1)
                          }
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '1px 5px', height: 20 }}
                          disabled={idx === dynamicCategories.length - 1}
                          onClick={() =>
                            movePriority('categoryPriority', dynamicCategories, idx, 1)
                          }
                        >
                          <ArrowDown size={11} />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 6. ADVANCED, PLANNING GRID & DESIGN PRESETS */}
        <div className="ws-accordion-item">
          {renderAccordionHeader(
            'advanced',
            '6. Grid, Presets & Advanced',
            <SlidersHorizontal size={13} />
          )}
          {workspaceInspectorTab === 'advanced' && (
            <div className="ws-accordion-body">
              <button
                type="button"
                data-testid="toggle-planning-grid-btn"
                className={`btn btn-sm ${
                  workspace.planningGrid.enabled ? 'btn-primary' : ''
                }`}
                onClick={() =>
                  updateGridPatch({ enabled: !workspace.planningGrid.enabled })
                }
              >
                <Grid size={13} />{' '}
                {workspace.planningGrid.enabled
                  ? 'Planning Grid Active (Click to Disable)'
                  : 'Add Layout Grid'}
              </button>

              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Grid Cols</label>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={12}
                    value={workspace.planningGrid.columns}
                    onChange={(e) =>
                      updateGridPatch({
                        columns: Math.max(1, Math.min(12, Number(e.target.value) || 4)),
                      })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Grid Rows</label>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={20}
                    value={workspace.planningGrid.rows}
                    onChange={(e) =>
                      updateGridPatch({
                        rows: Math.max(1, Math.min(20, Number(e.target.value) || 4)),
                      })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">H Gap (mm)</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={0}
                    max={20}
                    value={workspace.planningGrid.horizontalGapMm}
                    onChange={(e) =>
                      updateGridPatch({
                        horizontalGapMm: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">V Gap (mm)</label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    min={0}
                    max={20}
                    value={workspace.planningGrid.verticalGapMm}
                    onChange={(e) =>
                      updateGridPatch({
                        verticalGapMm: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <input
                    type="checkbox"
                    checked={workspace.planningGrid.showGuideLinesInEditor}
                    onChange={(e) =>
                      updateGridPatch({ showGuideLinesInEditor: e.target.checked })
                    }
                  />
                  Show Guide Lines in Editor
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <input
                    type="checkbox"
                    checked={workspace.planningGrid.hideGuidesOnExport}
                    onChange={(e) =>
                      updateGridPatch({ hideGuidesOnExport: e.target.checked })
                    }
                  />
                  Hide Planning Guides on Print / Export
                </label>
              </div>

              <hr style={{ width: '100%', border: 'none', borderTop: '1px solid var(--border-color)', margin: '4px 0' }} />

              <div className="field-row">
                <label className="field-label">Design Presets (Reusable Templates)</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {workspacePresets.map((preset) => (
                    <div
                      key={preset.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 4,
                        padding: '4px 6px',
                        borderRadius: 5,
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 700 }}>{preset.name}</div>
                        {preset.description && (
                          <div
                            style={{
                              fontSize: 10,
                              color: 'var(--text-muted)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {preset.description}
                          </div>
                        )}
                      </div>
                      <span style={{ display: 'flex', gap: 3 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          data-testid={`apply-ws-preset-${preset.id}`}
                          onClick={() => {
                            applyWorkspacePreset(workspace.id, preset);
                            notify(`Applied preset "${preset.name}"`);
                          }}
                        >
                          Apply
                        </button>
                        {!preset.isBuiltin && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ color: '#dc2626', padding: '0 5px' }}
                            onClick={() => void deleteWorkspacePresetById(preset.id)}
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="field-row">
                <label className="field-label">Save Current Style as Preset</label>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    className="input"
                    data-testid="ws-preset-name-input"
                    placeholder="Preset name..."
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    data-testid="ws-save-preset-btn"
                    disabled={!presetName.trim() || savingPreset}
                    onClick={async () => {
                      setSavingPreset(true);
                      try {
                        await saveCurrentAsWorkspacePreset(
                          workspace.id,
                          presetName.trim(),
                          presetDesc.trim()
                        );
                        setPresetName('');
                        setPresetDesc('');
                        notify('Saved reusable preset');
                      } finally {
                        setSavingPreset(false);
                      }
                    }}
                  >
                    <BookmarkPlus size={12} /> Save
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-sm"
                style={{ color: '#dc2626' }}
                onClick={() => {
                  resetWorkspaceDesign(workspace.id);
                  notify('Workspace design reset to defaults');
                }}
              >
                <RotateCcw size={12} /> Reset Workspace Design to Default
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
