import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, RotateCcw, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import { createDefaultFullDesign } from '@shared/defaults';
import type { BorderStyle, FontAsset, FullDesignSettings } from '@shared/types';
import { getA4PixelSize, isCoverPage } from '../../utils/layoutEngine';
import { PharmaceuticalCatalogPage } from '../print/PharmaceuticalCatalogPage';

export const DesignSettingsModal: React.FC = () => {
  const {
    project,
    assets,
    fonts,
    activePageIndex,
    showDesignSettingsModal,
    designSettingsTab,
    setDesignSettingsTab,
    setShowDesignSettingsModal,
    updateDesign,
    updateFullDesign,
    resetDesignToReference,
    uploadAssetFile,
    uploadFontFile,
    deleteFontById,
  } = useCatalogStore();

  const [fontRole, setFontRole] = useState<FontAsset['role']>('all');
  const [uploadingFont, setUploadingFont] = useState(false);
  const bgUploadRef = useRef<HTMLInputElement | null>(null);
  const fontUploadRef = useRef<HTMLInputElement | null>(null);

  const savedFullDesign = useMemo(
    () => project?.design.fullDesign ?? createDefaultFullDesign(),
    [project?.design.fullDesign]
  );

  const [draftFullDesign, setDraftFullDesign] =
    useState<FullDesignSettings>(savedFullDesign);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  useEffect(() => {
    if (showDesignSettingsModal) {
      setDraftFullDesign(structuredClone(savedFullDesign));
      setAppliedBanner(null);
    }
  }, [showDesignSettingsModal, savedFullDesign]);

  const previewPageInfo = useMemo(() => {
    if (!project) return null;
    const active = project.pages[activePageIndex];
    if (active && !isCoverPage(active)) {
      return { page: active, index: activePageIndex };
    }
    const firstProdIdx = project.pages.findIndex((p) => !isCoverPage(p));
    if (firstProdIdx >= 0) {
      return { page: project.pages[firstProdIdx], index: firstProdIdx };
    }
    return null;
  }, [project, activePageIndex]);

  if (!showDesignSettingsModal || !project) return null;
  const d = project.design;
  const tab = designSettingsTab;
  const setTab = setDesignSettingsTab;

  const livePreviewProject = {
    ...project,
    design: {
      ...d,
      fullDesign: draftFullDesign,
    },
  };
  const { widthPx, heightPx } = getA4PixelSize();
  const previewScale = 0.43;

  const patchDraftFd = (patch: Partial<FullDesignSettings>) =>
    setDraftFullDesign((prev) => ({ ...prev, ...patch }));
  const patchDraftSizes = (
    patch: Partial<FullDesignSettings['fontSizes']>
  ) =>
    setDraftFullDesign((prev) => ({
      ...prev,
      enabled: true,
      fontSizes: { ...prev.fontSizes, ...patch },
    }));
  const patchDraftColors = (patch: Partial<FullDesignSettings['colors']>) =>
    setDraftFullDesign((prev) => ({
      ...prev,
      enabled: true,
      colors: { ...prev.colors, ...patch },
    }));
  const patchDraftFonts = (patch: Partial<FullDesignSettings['fonts']>) =>
    setDraftFullDesign((prev) => ({
      ...prev,
      enabled: true,
      fonts: { ...prev.fonts, ...patch },
    }));

  const setColumnsBalanced = (
    changed: 'packageWidthPct' | 'detailsWidthPct' | 'alternativeWidthPct',
    newVal: number
  ) => {
    const clamped = Math.max(15, Math.min(60, newVal));
    const cols = { ...d.columns };
    const oldVal = cols[changed];
    const diff = clamped - oldVal;
    cols[changed] = clamped;

    const others = (
      ['packageWidthPct', 'detailsWidthPct', 'alternativeWidthPct'] as const
    ).filter((k) => k !== changed);

    cols[others[0]] = Math.max(15, Math.round(cols[others[0]] - diff / 2));
    cols[others[1]] = Math.max(15, 100 - cols[changed] - cols[others[0]]);
    updateDesign((prev) => ({ ...prev, columns: cols }));
  };

  return (
    <div
      className="modal-backdrop"
      onClick={() => setShowDesignSettingsModal(false)}
    >
      <div
        className="modal-card"
        style={
          tab === 'fullDesign'
            ? { maxWidth: 1120, width: '96vw', maxHeight: '94vh' }
            : undefined
        }
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>Page Design Settings & Global Full Design</h2>
          <button
            className="btn btn-icon"
            onClick={() => setShowDesignSettingsModal(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: '10px 18px',
            borderBottom: '1px solid #e2e8f0',
            background: '#f8fafc',
            flexWrap: 'wrap',
          }}
        >
          {(
            [
              ['fullDesign', 'Full Design – Global Typography & Colors'],
              ['background', 'Background'],
              ['borders', 'Borders'],
              ['colors', 'Page Palette'],
              ['layout', 'Layout & Columns'],
              ['fonts', 'Font Manager'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              data-testid={`design-tab-${id}`}
              className={`btn btn-sm ${tab === id ? 'btn-active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {tab === 'fullDesign' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(340px, 1.15fr) minmax(320px, 0.95fr)',
                gap: 16,
                alignItems: 'start',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div
                  className="prop-section"
                  style={{
                    background: draftFullDesign.enabled ? '#f0fdf4' : '#f8fafc',
                    borderColor: draftFullDesign.enabled ? '#86efac' : '#e2e8f0',
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 13,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      data-testid="full-design-enabled-checkbox"
                      checked={draftFullDesign.enabled}
                      onChange={(e) =>
                        patchDraftFd({ enabled: e.target.checked })
                      }
                    />
                    <Sparkles size={15} color="#d9242b" />
                    Enable Full Design (Global Control Across All Product Pages)
                  </label>
                  <div style={{ fontSize: 11.5, color: '#475569' }}>
                    Applies unified typography, font sizes, and colors to every product page element that does not have an individual Custom Override enabled. Cover pages remain completely unaffected.
                  </div>
                </div>

                {/* Global Font Sizes */}
                <div className="prop-section">
                  <div className="prop-section-title">
                    Global Font Sizes (pt)
                  </div>
                  <div className="field-grid-2">
                    <div className="field-row">
                      <label className="field-label">Product Names (EN)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={10}
                        max={48}
                        data-testid="fd-product-name-size"
                        className="input"
                        value={draftFullDesign.fontSizes.productNamePt}
                        onChange={(e) =>
                          patchDraftSizes({
                            productNamePt: Number(e.target.value) || 23,
                          })
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">Main Headings</label>
                      <input
                        type="number"
                        step="0.5"
                        min={10}
                        max={48}
                        data-testid="fd-main-heading-size"
                        className="input"
                        value={draftFullDesign.fontSizes.mainHeadingPt}
                        onChange={(e) =>
                          patchDraftSizes({
                            mainHeadingPt: Number(e.target.value) || 22.5,
                          })
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">Subheadings &amp; Dosage Form</label>
                      <input
                        type="number"
                        step="0.5"
                        min={7}
                        max={28}
                        data-testid="fd-subheading-size"
                        className="input"
                        value={draftFullDesign.fontSizes.subHeadingPt}
                        onChange={(e) =>
                          patchDraftSizes({
                            subHeadingPt: Number(e.target.value) || 11.5,
                          })
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">Arabic Descriptions &amp; Details</label>
                      <input
                        type="number"
                        step="0.5"
                        min={7}
                        max={28}
                        data-testid="fd-arabic-desc-size"
                        className="input"
                        value={draftFullDesign.fontSizes.arabicDescriptionPt}
                        onChange={(e) =>
                          patchDraftSizes({
                            arabicDescriptionPt: Number(e.target.value) || 12,
                          })
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">Active Ingredient Names</label>
                      <input
                        type="number"
                        step="0.5"
                        min={6}
                        max={22}
                        data-testid="fd-ingredient-name-size"
                        className="input"
                        value={draftFullDesign.fontSizes.ingredientNamePt}
                        onChange={(e) =>
                          patchDraftSizes({
                            ingredientNamePt: Number(e.target.value) || 9.5,
                          })
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">Concentrations &amp; Units</label>
                      <input
                        type="number"
                        step="0.5"
                        min={6}
                        max={22}
                        data-testid="fd-ingredient-qty-size"
                        className="input"
                        value={draftFullDesign.fontSizes.ingredientQuantityPt}
                        onChange={(e) =>
                          patchDraftSizes({
                            ingredientQuantityPt: Number(e.target.value) || 9.5,
                          })
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">Alternatives / Other Text</label>
                      <input
                        type="number"
                        step="0.3"
                        min={6}
                        max={20}
                        data-testid="fd-other-text-size"
                        className="input"
                        value={draftFullDesign.fontSizes.otherTextPt}
                        onChange={(e) =>
                          patchDraftSizes({
                            otherTextPt: Number(e.target.value) || 9.2,
                          })
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">Footer Contact Text</label>
                      <input
                        type="number"
                        step="0.3"
                        min={6}
                        max={16}
                        data-testid="fd-footer-text-size"
                        className="input"
                        value={draftFullDesign.fontSizes.footerTextPt}
                        onChange={(e) =>
                          patchDraftSizes({
                            footerTextPt: Number(e.target.value) || 8.2,
                          })
                        }
                      />
                    </div>
                  </div>
                </div>

                {/* Global Colors */}
                <div className="prop-section">
                  <div className="prop-section-title">
                    Global Text Colors (Picker or HEX)
                  </div>
                  <div className="field-grid-2">
                    {(
                      [
                        ['globalTextColor', 'General Text Color'],
                        ['productNameColor', 'Product Names Color'],
                        ['headingColor', 'Main & Subheadings Color'],
                        ['arabicTextColor', 'Arabic Texts Color'],
                        ['ingredientColor', 'Ingredients & Concentrations'],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key} className="field-row">
                        <label className="field-label">{label}</label>
                        <div className="color-input-row">
                          <input
                            type="color"
                            className="color-swatch"
                            value={draftFullDesign.colors[key]}
                            onChange={(e) =>
                              patchDraftColors({ [key]: e.target.value })
                            }
                          />
                          <input
                            className="input"
                            data-testid={`fd-color-${key}`}
                            value={draftFullDesign.colors[key]}
                            onChange={(e) =>
                              patchDraftColors({ [key]: e.target.value })
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Global Font Family Selection */}
                <div className="prop-section">
                  <div className="prop-section-title">
                    Global Font Families (Arabic &amp; English Support)
                  </div>
                  <div className="field-grid-2">
                    <div className="field-row">
                      <label className="field-label">Global Arabic Font</label>
                      <select
                        className="select"
                        data-testid="fd-arabic-font-select"
                        value={draftFullDesign.fonts.arabicGlobalFont}
                        onChange={(e) =>
                          patchDraftFonts({ arabicGlobalFont: e.target.value })
                        }
                      >
                        {fonts.map((f) => (
                          <option key={f.id} value={f.family}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-row">
                      <label className="field-label">Global English Font</label>
                      <select
                        className="select"
                        data-testid="fd-english-font-select"
                        value={draftFullDesign.fonts.englishGlobalFont}
                        onChange={(e) =>
                          patchDraftFonts({ englishGlobalFont: e.target.value })
                        }
                      >
                        {fonts.map((f) => (
                          <option key={f.id} value={f.family}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="field-row">
                    <label className="field-label">
                      Unified Single Font Across All Texts (Optional Override)
                    </label>
                    <select
                      className="select"
                      data-testid="fd-unified-font-select"
                      value={draftFullDesign.fonts.unifiedFontFamily || ''}
                      onChange={(e) =>
                        patchDraftFonts({ unifiedFontFamily: e.target.value })
                      }
                    >
                      <option value="">
                        Smart Bilingual Pairing (Use Arabic + English Fonts Above)
                      </option>
                      {fonts.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.name} ({f.family})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {appliedBanner && (
                  <div
                    style={{
                      background: '#f0fdf4',
                      border: '1px solid #86efac',
                      color: '#166534',
                      borderRadius: 6,
                      padding: '8px 10px',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {appliedBanner}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    data-testid="fd-apply-save-btn"
                    className="btn btn-primary"
                    onClick={() => {
                      updateFullDesign({ ...draftFullDesign, enabled: true });
                      setDraftFullDesign((p) => ({ ...p, enabled: true }));
                      setAppliedBanner(
                        'Saved Full Design & applied globally to all non-overridden catalog product pages.'
                      );
                    }}
                  >
                    <Check size={14} /> Apply &amp; Save to All Product Pages
                  </button>
                  <button
                    type="button"
                    data-testid="fd-reset-overrides-btn"
                    className="btn"
                    onClick={() => {
                      if (
                        confirm(
                          'Clear individual Custom Overrides on all products/header/footer so everything follows Full Design?'
                        )
                      ) {
                        updateFullDesign(
                          { ...draftFullDesign, enabled: true },
                          { resetCustomOverrides: true }
                        );
                        setDraftFullDesign((p) => ({ ...p, enabled: true }));
                        setAppliedBanner(
                          'Cleared all individual custom overrides and applied Full Design universally.'
                        );
                      }
                    }}
                  >
                    Reset Individual Overrides
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setDraftFullDesign(structuredClone(savedFullDesign));
                      setAppliedBanner(null);
                    }}
                  >
                    Revert Draft
                  </button>
                </div>
              </div>

              {/* Right Column: Live Embedded A4 Preview */}
              <div
                style={{
                  background: '#e2e8f0',
                  borderRadius: 8,
                  padding: 12,
                  border: '1px solid #cbd5e1',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  position: 'sticky',
                  top: 0,
                }}
              >
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: '#334155',
                  }}
                >
                  <span>Live Preview (Before Saving)</span>
                  <span>
                    {draftFullDesign.enabled
                      ? 'Global Preview ON'
                      : 'Global Preview OFF'}
                  </span>
                </div>
                {previewPageInfo ? (
                  <div
                    style={{
                      width: `${widthPx * previewScale}px`,
                      height: `${heightPx * previewScale}px`,
                      overflow: 'hidden',
                      boxShadow: '0 8px 24px rgba(15,23,42,0.2)',
                      background: '#fff',
                    }}
                  >
                    <div
                      style={{
                        width: `${widthPx}px`,
                        height: `${heightPx}px`,
                        transform: `scale(${previewScale})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      <PharmaceuticalCatalogPage
                        project={livePreviewProject}
                        page={previewPageInfo.page}
                        pageIndex={previewPageInfo.index}
                        interactive={false}
                      />
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: 24, fontSize: 12, color: '#475569' }}>
                    Add a product page to preview typography changes live.
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'background' && (
            <>
              <div className="field-row">
                <label className="field-label">Background Mode</label>
                <select
                  className="select"
                  value={d.background.mode}
                  onChange={(e) =>
                    updateDesign((prev) => ({
                      ...prev,
                      background: {
                        ...prev.background,
                        mode: e.target.value as 'solid' | 'image' | 'transparent',
                      },
                    }))
                  }
                >
                  <option value="solid">Solid Color (Default White)</option>
                  <option value="image">Image Background</option>
                  <option value="transparent">Transparent Background</option>
                </select>
              </div>

              {d.background.mode === 'solid' && (
                <div className="field-row">
                  <label className="field-label">Background Color</label>
                  <div className="color-input-row">
                    <input
                      type="color"
                      className="color-swatch"
                      value={d.background.color}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          background: { ...prev.background, color: e.target.value },
                        }))
                      }
                    />
                    <input
                      className="input"
                      value={d.background.color}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          background: { ...prev.background, color: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
              )}

              {d.background.mode === 'image' && (
                <>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => bgUploadRef.current?.click()}
                    >
                      <Upload size={12} /> Upload Background Image
                    </button>
                    <input
                      ref={bgUploadRef}
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const asset = await uploadAssetFile(file, 'background');
                        updateDesign((prev) => ({
                          ...prev,
                          background: { ...prev.background, imageUrl: asset.url },
                        }));
                      }}
                    />
                    <select
                      className="select"
                      style={{ flex: 1 }}
                      value={d.background.imageUrl}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          background: { ...prev.background, imageUrl: e.target.value },
                        }))
                      }
                    >
                      <option value="">Choose uploaded asset...</option>
                      {assets.map((a) => (
                        <option key={a.id} value={a.url}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field-grid-3">
                    <div className="field-row">
                      <label className="field-label">Fit</label>
                      <select
                        className="select"
                        value={d.background.fit}
                        onChange={(e) =>
                          updateDesign((prev) => ({
                            ...prev,
                            background: {
                              ...prev.background,
                              fit: e.target.value as 'cover' | 'contain',
                            },
                          }))
                        }
                      >
                        <option value="cover">Cover</option>
                        <option value="contain">Contain</option>
                      </select>
                    </div>
                    <div className="field-row">
                      <label className="field-label">
                        Opacity ({Math.round(d.background.opacity * 100)}%)
                      </label>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={d.background.opacity}
                        onChange={(e) =>
                          updateDesign((prev) => ({
                            ...prev,
                            background: {
                              ...prev.background,
                              opacity: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label className="field-label">
                        Scale ({d.background.scale.toFixed(2)}x)
                      </label>
                      <input
                        type="range"
                        min={0.5}
                        max={2}
                        step={0.05}
                        value={d.background.scale}
                        onChange={(e) =>
                          updateDesign((prev) => ({
                            ...prev,
                            background: {
                              ...prev.background,
                              scale: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {tab === 'borders' && (
            <>
              <div className="prop-section">
                <div className="prop-section-title">Outer Page Border</div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={d.outerBorder.visible}
                    onChange={(e) =>
                      updateDesign((prev) => ({
                        ...prev,
                        outerBorder: { ...prev.outerBorder, visible: e.target.checked },
                      }))
                    }
                  />
                  Show Outer Rounded Border
                </label>
                <div className="field-grid-2">
                  <div className="field-row">
                    <label className="field-label">Color</label>
                    <div className="color-input-row">
                      <input
                        type="color"
                        className="color-swatch"
                        value={d.outerBorder.color}
                        onChange={(e) =>
                          updateDesign((prev) => ({
                            ...prev,
                            outerBorder: { ...prev.outerBorder, color: e.target.value },
                          }))
                        }
                      />
                      <input
                        className="input"
                        value={d.outerBorder.color}
                        onChange={(e) =>
                          updateDesign((prev) => ({
                            ...prev,
                            outerBorder: { ...prev.outerBorder, color: e.target.value },
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="field-row">
                    <label className="field-label">Style</label>
                    <select
                      className="select"
                      value={d.outerBorder.style}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          outerBorder: {
                            ...prev.outerBorder,
                            style: e.target.value as BorderStyle,
                          },
                        }))
                      }
                    >
                      <option value="solid">Solid</option>
                      <option value="dashed">Dashed</option>
                      <option value="dotted">Dotted</option>
                    </select>
                  </div>
                </div>
                <div className="field-grid-2">
                  <div className="field-row">
                    <label className="field-label">Thickness (px)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={8}
                      className="input"
                      value={d.outerBorder.thicknessPx}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          outerBorder: {
                            ...prev.outerBorder,
                            thicknessPx: Number(e.target.value) || 0,
                          },
                        }))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <label className="field-label">Corner Radius (mm)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={20}
                      className="input"
                      value={d.outerBorder.radiusMm}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          outerBorder: {
                            ...prev.outerBorder,
                            radiusMm: Number(e.target.value) || 0,
                          },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="prop-section">
                <div className="prop-section-title">Inner Product Grid Borders</div>
                <div className="field-grid-3">
                  <div className="field-row">
                    <label className="field-label">Frame Color</label>
                    <input
                      type="color"
                      className="color-swatch"
                      value={d.innerGrid.borderColor}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          innerGrid: { ...prev.innerGrid, borderColor: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <label className="field-label">Vertical Line</label>
                    <input
                      type="color"
                      className="color-swatch"
                      value={d.innerGrid.verticalLineColor}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          innerGrid: {
                            ...prev.innerGrid,
                            verticalLineColor: e.target.value,
                          },
                        }))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <label className="field-label">Row Separator</label>
                    <input
                      type="color"
                      className="color-swatch"
                      value={d.innerGrid.rowSeparatorColor}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          innerGrid: {
                            ...prev.innerGrid,
                            rowSeparatorColor: e.target.value,
                          },
                        }))
                      }
                    />
                  </div>
                </div>
                <div className="field-grid-2">
                  <div className="field-row">
                    <label className="field-label">Package Frame Radius (mm)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={20}
                      className="input"
                      value={d.innerGrid.packageFrameRadiusMm}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          innerGrid: {
                            ...prev.innerGrid,
                            packageFrameRadiusMm: Number(e.target.value) || 0,
                          },
                        }))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <label className="field-label">Row Separator Style</label>
                    <select
                      className="select"
                      value={d.innerGrid.rowSeparatorStyle}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          innerGrid: {
                            ...prev.innerGrid,
                            rowSeparatorStyle: e.target.value as BorderStyle,
                          },
                        }))
                      }
                    >
                      <option value="solid">Solid</option>
                      <option value="dashed">Dashed</option>
                      <option value="dotted">Dotted</option>
                    </select>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'colors' && (
            <div className="prop-section">
              <div className="prop-section-title">Theme Palette Sync</div>
              <div className="field-row">
                <label className="field-label">
                  Primary UMCO Red (updates Border, Header, Footer & Badge)
                </label>
                <div className="color-input-row">
                  <input
                    type="color"
                    className="color-swatch"
                    value={d.colors.primaryRed}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateDesign((prev) => ({
                        ...prev,
                        colors: {
                          ...prev.colors,
                          primaryRed: val,
                          headingColor: val,
                          footerColor: val,
                        },
                        outerBorder: { ...prev.outerBorder, color: val },
                        header: { ...prev.header, arabicColor: val },
                        footer: {
                          ...prev.footer,
                          textColor: val,
                          iconColor: val,
                          separatorColor: val,
                          logoBadgeColor: val,
                          pageNumberBadge: {
                            ...prev.footer.pageNumberBadge,
                            borderColor: val,
                          },
                        },
                      }));
                    }}
                  />
                  <input
                    className="input"
                    value={d.colors.primaryRed}
                    onChange={(e) =>
                      updateDesign((prev) => ({
                        ...prev,
                        colors: { ...prev.colors, primaryRed: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'layout' && (
            <>
              <div className="prop-section">
                <div className="prop-section-title">Column Width Proportions (%)</div>
                <div className="field-grid-3">
                  <div className="field-row">
                    <label className="field-label">Package ({d.columns.packageWidthPct}%)</label>
                    <input
                      type="range"
                      min={16}
                      max={45}
                      value={d.columns.packageWidthPct}
                      onChange={(e) =>
                        setColumnsBalanced('packageWidthPct', Number(e.target.value))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <label className="field-label">Details ({d.columns.detailsWidthPct}%)</label>
                    <input
                      type="range"
                      min={25}
                      max={60}
                      value={d.columns.detailsWidthPct}
                      onChange={(e) =>
                        setColumnsBalanced('detailsWidthPct', Number(e.target.value))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <label className="field-label">Alternative ({d.columns.alternativeWidthPct}%)</label>
                    <input
                      type="range"
                      min={18}
                      max={45}
                      value={d.columns.alternativeWidthPct}
                      onChange={(e) =>
                        setColumnsBalanced('alternativeWidthPct', Number(e.target.value))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="prop-section">
                <div className="prop-section-title">A4 Margins & Spacing (mm)</div>
                <div className="field-grid-2">
                  <div className="field-row">
                    <label className="field-label">Top / Bottom Margin</label>
                    <input
                      type="number"
                      step="0.5"
                      min={1}
                      max={20}
                      className="input"
                      value={d.marginTopMm}
                      onChange={(e) => {
                        const v = Number(e.target.value) || 3.5;
                        updateDesign((prev) => ({
                          ...prev,
                          marginTopMm: v,
                          marginBottomMm: v,
                        }));
                      }}
                    />
                  </div>
                  <div className="field-row">
                    <label className="field-label">Left / Right Margin</label>
                    <input
                      type="number"
                      step="0.5"
                      min={1}
                      max={20}
                      className="input"
                      value={d.marginLeftMm}
                      onChange={(e) => {
                        const v = Number(e.target.value) || 4;
                        updateDesign((prev) => ({
                          ...prev,
                          marginLeftMm: v,
                          marginRightMm: v,
                        }));
                      }}
                    />
                  </div>
                </div>
                <div className="field-grid-2">
                  <div className="field-row">
                    <label className="field-label">Cell Padding (mm)</label>
                    <input
                      type="number"
                      step="0.2"
                      min={1}
                      max={10}
                      className="input"
                      value={d.cellPaddingMm}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          cellPaddingMm: Number(e.target.value) || 2.6,
                        }))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <label className="field-label">Row Height Mode</label>
                    <select
                      className="select"
                      value={d.rowMode}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          rowMode: e.target.value as 'auto' | 'equal',
                        }))
                      }
                    >
                      <option value="equal">Equal Row Heights (Default)</option>
                      <option value="auto">Auto Variable Height</option>
                    </select>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'fonts' && (
            <>
              <div className="prop-section">
                <div className="prop-section-title">Typography Assignments</div>
                <div className="field-grid-2">
                  <div className="field-row">
                    <label className="field-label">Arabic Heading Font</label>
                    <select
                      className="select"
                      value={d.typography.arabicHeadingFont}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          typography: {
                            ...prev.typography,
                            arabicHeadingFont: e.target.value,
                          },
                        }))
                      }
                    >
                      {fonts.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-row">
                    <label className="field-label">Arabic Body Font</label>
                    <select
                      className="select"
                      value={d.typography.arabicBodyFont}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          typography: {
                            ...prev.typography,
                            arabicBodyFont: e.target.value,
                          },
                        }))
                      }
                    >
                      {fonts.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-row">
                    <label className="field-label">English Heading Font</label>
                    <select
                      className="select"
                      value={d.typography.englishHeadingFont}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          typography: {
                            ...prev.typography,
                            englishHeadingFont: e.target.value,
                          },
                        }))
                      }
                    >
                      {fonts.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-row">
                    <label className="field-label">English Body Font</label>
                    <select
                      className="select"
                      value={d.typography.englishBodyFont}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          typography: {
                            ...prev.typography,
                            englishBodyFont: e.target.value,
                          },
                        }))
                      }
                    >
                      {fonts.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="prop-section">
                <div className="prop-section-title">
                  <span>Custom Font Uploader (WOFF / WOFF2 / TTF / OTF)</span>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select
                    className="select"
                    style={{ width: 160 }}
                    value={fontRole}
                    onChange={(e) =>
                      setFontRole(e.target.value as FontAsset['role'])
                    }
                  >
                    <option value="all">All Roles</option>
                    <option value="arabic-heading">Arabic Heading</option>
                    <option value="arabic-body">Arabic Body</option>
                    <option value="english-heading">English Heading</option>
                    <option value="english-body">English Body</option>
                  </select>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={uploadingFont}
                    onClick={() => fontUploadRef.current?.click()}
                  >
                    <Upload size={12} />{' '}
                    {uploadingFont ? 'Uploading...' : 'Upload Font File'}
                  </button>
                  <input
                    ref={fontUploadRef}
                    type="file"
                    accept=".woff,.woff2,.ttf,.otf"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingFont(true);
                      try {
                        await uploadFontFile(file, { role: fontRole });
                      } catch (err) {
                        alert(err instanceof Error ? err.message : 'Font upload failed');
                      } finally {
                        setUploadingFont(false);
                      }
                    }}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    maxHeight: 200,
                    overflowY: 'auto',
                  }}
                >
                  {fonts.map((f) => (
                    <div
                      key={f.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '5px 8px',
                        borderRadius: 6,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                      }}
                    >
                      <div>
                        <strong>{f.name}</strong>{' '}
                        <span style={{ color: '#64748b', fontSize: 11 }}>
                          ({f.family} • {f.format.toUpperCase()})
                        </span>
                      </div>
                      {!f.isBuiltin && (
                        <button
                          className="btn btn-sm"
                          style={{ color: '#dc2626', height: 22 }}
                          onClick={() => void deleteFontById(f.id)}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            className="btn"
            style={{ color: '#b91c1c' }}
            onClick={() => {
              if (
                confirm(
                  'Reset all page borders, colors, header, footer, and column proportions back to the original UMCO Reference Design?'
                )
              ) {
                resetDesignToReference();
              }
            }}
          >
            <RotateCcw size={13} /> Reset to Original Reference Design
          </button>

          <button
            className="btn btn-primary"
            onClick={() => setShowDesignSettingsModal(false)}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
