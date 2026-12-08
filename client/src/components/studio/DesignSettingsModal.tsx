import React, { useRef, useState } from 'react';
import { RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import type { BorderStyle, FontAsset } from '@shared/types';

export const DesignSettingsModal: React.FC = () => {
  const {
    project,
    assets,
    fonts,
    showDesignSettingsModal,
    setShowDesignSettingsModal,
    updateDesign,
    resetDesignToReference,
    uploadAssetFile,
    uploadFontFile,
    deleteFontById,
  } = useCatalogStore();

  const [tab, setTab] = useState<
    'background' | 'borders' | 'colors' | 'layout' | 'fonts'
  >('background');
  const [fontRole, setFontRole] = useState<FontAsset['role']>('all');
  const [uploadingFont, setUploadingFont] = useState(false);
  const bgUploadRef = useRef<HTMLInputElement | null>(null);
  const fontUploadRef = useRef<HTMLInputElement | null>(null);

  if (!showDesignSettingsModal || !project) return null;
  const d = project.design;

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
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Page Design Settings & Font Manager</h2>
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
              ['background', 'Background'],
              ['borders', 'Borders'],
              ['colors', 'Colors'],
              ['layout', 'Layout & Columns'],
              ['fonts', 'Typography & Fonts'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={`btn btn-sm ${tab === id ? 'btn-active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
