import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FooterContactItem } from '@shared/types';
import { useCatalogStore } from '../../store/catalogStore';
import { getEffectivePageDesign } from '../../utils/layoutEngine';

export const HeaderInspector: React.FC = () => {
  const {
    project,
    activePageIndex,
    fonts,
    assets,
    updateHeader,
    uploadAssetFile,
  } = useCatalogStore();

  const [applyScope, setApplyScope] = useState<'all' | 'current'>('all');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  if (!project) return null;
  const page = project.pages[activePageIndex];
  const header = getEffectivePageDesign(project.design, page).header;
  const pageOnly = applyScope === 'current';
  const fdEnabled = Boolean(project.design.fullDesign?.enabled);

  const patch = (next: Partial<typeof header>, markOverride = false) =>
    updateHeader(
      fdEnabled && markOverride && next.useCustomOverride === undefined
        ? { ...next, useCustomOverride: true }
        : next,
      pageOnly
    );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {fdEnabled && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '5px 8px',
            borderRadius: 6,
            background: header.useCustomOverride ? '#fef3c7' : '#eff6ff',
            border: `1px solid ${header.useCustomOverride ? '#fcd34d' : '#bfdbfe'}`,
            fontSize: 11.5,
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={Boolean(header.useCustomOverride)}
              onChange={(e) => patch({ useCustomOverride: e.target.checked })}
            />
            {header.useCustomOverride ? 'Header: Custom Override' : 'Header: Following Full Design'}
          </label>
        </div>
      )}
      <div className="prop-section">
        <div className="prop-section-title">Header Scope & Visibility</div>
        <div className="field-grid-2">
          <button
            className={`btn btn-sm ${applyScope === 'all' ? 'btn-active' : ''}`}
            onClick={() => setApplyScope('all')}
          >
            All Pages
          </button>
          <button
            className={`btn btn-sm ${applyScope === 'current' ? 'btn-active' : ''}`}
            onClick={() => setApplyScope('current')}
          >
            Current Page Only
          </button>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={header.visible}
            onChange={(e) => patch({ visible: e.target.checked })}
          />
          Show Page Header
        </label>
      </div>

      <div className="prop-section">
        <div className="prop-section-title">Arabic Heading</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={header.showArabicTitle}
            onChange={(e) => patch({ showArabicTitle: e.target.checked })}
          />
          Display Arabic Heading
        </label>
        <input
          className="input"
          dir="rtl"
          value={header.arabicTitle}
          onChange={(e) => patch({ arabicTitle: e.target.value })}
        />
        <div className="field-grid-2">
          <div className="field-row">
            <label className="field-label">Font</label>
            <select
              className="select"
              value={header.arabicFontFamily}
              onChange={(e) => patch({ arabicFontFamily: e.target.value }, true)}
            >
              {fonts.map((f) => (
                <option key={f.id} value={f.family}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label className="field-label">Size (pt)</label>
            <input
              type="number"
              step="0.5"
              min={10}
              max={42}
              className="input"
              value={header.arabicFontSizePt}
              onChange={(e) =>
                patch({ arabicFontSizePt: Number(e.target.value) || 22.5 }, true)
              }
            />
          </div>
        </div>
        <div className="field-row">
          <label className="field-label">Color</label>
          <div className="color-input-row">
            <input
              type="color"
              className="color-swatch"
              value={header.arabicColor}
              onChange={(e) => patch({ arabicColor: e.target.value }, true)}
            />
            <input
              className="input"
              value={header.arabicColor}
              onChange={(e) => patch({ arabicColor: e.target.value }, true)}
            />
          </div>
        </div>
      </div>

      <div className="prop-section">
        <div className="prop-section-title">English Title & Subtitle</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={header.showEnglishTitle}
            onChange={(e) => patch({ showEnglishTitle: e.target.checked })}
          />
          Show English Title
        </label>
        <input
          className="input"
          value={header.englishTitle}
          onChange={(e) => patch({ englishTitle: e.target.value })}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={header.showSubtitle}
            onChange={(e) => patch({ showSubtitle: e.target.checked })}
          />
          Show Subtitle
        </label>
        <input
          className="input"
          value={header.subtitle}
          placeholder="Optional subtitle..."
          onChange={(e) => patch({ subtitle: e.target.value })}
        />
      </div>

      <div className="prop-section">
        <div className="prop-section-title">Header Logo & Spacing</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={header.showLogo}
            onChange={(e) => patch({ showLogo: e.target.checked })}
          />
          Show Header Logo
        </label>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn btn-sm"
            style={{ flex: 1 }}
            onClick={() => logoInputRef.current?.click()}
          >
            <Upload size={12} /> Upload Logo
          </button>
          <input
            ref={logoInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.svg"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const asset = await uploadAssetFile(file, 'logo');
              patch({ showLogo: true, logoAssetUrl: asset.url });
            }}
          />
          <select
            className="select"
            style={{ flex: 1 }}
            value={header.logoAssetUrl}
            onChange={(e) => patch({ logoAssetUrl: e.target.value })}
          >
            <option value="">Select logo asset...</option>
            {assets.map((a) => (
              <option key={a.id} value={a.url}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field-grid-3">
          <div className="field-row">
            <label className="field-label">Alignment</label>
            <select
              className="select"
              value={header.alignment}
              onChange={(e) =>
                patch({ alignment: e.target.value as 'left' | 'center' | 'right' })
              }
            >
              <option value="center">Center</option>
              <option value="right">Right</option>
              <option value="left">Left</option>
            </select>
          </div>
          <div className="field-row">
            <label className="field-label">Height (mm)</label>
            <input
              type="number"
              min={8}
              max={60}
              className="input"
              value={header.heightMm}
              onChange={(e) =>
                patch({ heightMm: Number(e.target.value) || 18 })
              }
            />
          </div>
          <div className="field-row">
            <label className="field-label">Bottom Gap</label>
            <input
              type="number"
              min={0}
              max={20}
              className="input"
              value={header.marginBottomMm}
              onChange={(e) =>
                patch({ marginBottomMm: Number(e.target.value) || 0 })
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export const ColumnHeadingsInspector: React.FC = () => {
  const { project, fonts, updateDesign } = useCatalogStore();
  if (!project) return null;
  const ch = project.design.columnHeadings;
  const fdEnabled = Boolean(project.design.fullDesign?.enabled);

  const patch = (next: Partial<typeof ch>, markOverride = false) =>
    updateDesign((d) => ({
      ...d,
      columnHeadings: {
        ...d.columnHeadings,
        ...next,
        ...(fdEnabled && markOverride && next.useCustomOverride === undefined
          ? { useCustomOverride: true }
          : {}),
      },
    }));

  return (
    <div className="prop-section">
      <div className="prop-section-title">Column Headings</div>
      {fdEnabled && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '5px 8px',
            borderRadius: 6,
            background: ch.useCustomOverride ? '#fef3c7' : '#eff6ff',
            border: `1px solid ${ch.useCustomOverride ? '#fcd34d' : '#bfdbfe'}`,
            fontSize: 11.5,
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={Boolean(ch.useCustomOverride)}
              onChange={(e) => patch({ useCustomOverride: e.target.checked })}
            />
            {ch.useCustomOverride ? 'Custom Override' : 'Following Full Design'}
          </label>
        </div>
      )}
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
        <input
          type="checkbox"
          checked={ch.visible}
          onChange={(e) => patch({ visible: e.target.checked })}
        />
        Show Column Headings Arch
      </label>
      <div className="field-row">
        <label className="field-label">Package Label</label>
        <input
          className="input"
          value={ch.packageLabel}
          onChange={(e) => patch({ packageLabel: e.target.value })}
        />
      </div>
      <div className="field-row">
        <label className="field-label">Details Label</label>
        <input
          className="input"
          value={ch.detailsLabel}
          onChange={(e) => patch({ detailsLabel: e.target.value })}
        />
      </div>
      <div className="field-row">
        <label className="field-label">Alternative Label</label>
        <input
          className="input"
          value={ch.alternativeLabel}
          onChange={(e) => patch({ alternativeLabel: e.target.value })}
        />
      </div>
      <div className="field-grid-2">
        <div className="field-row">
          <label className="field-label">Font</label>
          <select
            className="select"
            value={ch.fontFamily}
            onChange={(e) => patch({ fontFamily: e.target.value }, true)}
          >
            {fonts.map((f) => (
              <option key={f.id} value={f.family}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field-row">
          <label className="field-label">Size (pt)</label>
          <input
            type="number"
            step="0.5"
            min={7}
            max={20}
            className="input"
            value={ch.fontSizePt}
            onChange={(e) =>
              patch({ fontSizePt: Number(e.target.value) || 10.2 }, true)
            }
          />
        </div>
      </div>
      <div className="field-grid-2">
        <div className="field-row">
          <label className="field-label">Text Color</label>
          <input
            type="color"
            className="color-swatch"
            value={ch.color}
            onChange={(e) => patch({ color: e.target.value }, true)}
          />
        </div>
        <div className="field-row">
          <label className="field-label">Arch Line Color</label>
          <input
            type="color"
            className="color-swatch"
            value={ch.lineColor}
            onChange={(e) => patch({ lineColor: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
};

export const FooterInspector: React.FC = () => {
  const {
    project,
    activePageIndex,
    updateFooter,
    updatePageMeta,
    uploadAssetFile,
    saveAsTemplate,
  } = useCatalogStore();
  const [applyScope, setApplyScope] = useState<'all' | 'current'>('all');
  const logoUploadRef = useRef<HTMLInputElement | null>(null);

  if (!project) return null;
  const page = project.pages[activePageIndex];
  const footer = getEffectivePageDesign(project.design, page).footer;
  const pageOnly = applyScope === 'current';
  const fdEnabled = Boolean(project.design.fullDesign?.enabled);
  const patch = (next: Partial<typeof footer>, markOverride = false) =>
    updateFooter(
      fdEnabled && markOverride && next.useCustomOverride === undefined
        ? { ...next, useCustomOverride: true }
        : next,
      pageOnly
    );

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= footer.items.length) return;
    const next = [...footer.items];
    const [m] = next.splice(idx, 1);
    next.splice(target, 0, m);
    patch({ items: next });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="prop-section">
        <div className="prop-section-title">Footer Application Scope</div>
        <div className="field-grid-2">
          <button
            className={`btn btn-sm ${applyScope === 'all' ? 'btn-active' : ''}`}
            onClick={() => setApplyScope('all')}
          >
            Apply to All Pages
          </button>
          <button
            className={`btn btn-sm ${applyScope === 'current' ? 'btn-active' : ''}`}
            onClick={() => setApplyScope('current')}
          >
            Current Page Only
          </button>
        </div>
        <button
          className="btn btn-sm"
          onClick={async () => {
            const name = prompt('Save current layout & footer as template name:', 'Custom UMCO Footer Template');
            if (name?.trim()) {
              await saveAsTemplate(name.trim(), 'Saved from footer editor');
            }
          }}
        >
          Save as Default Template
        </button>
      </div>

      <div className="prop-section">
        <div className="prop-section-title">Page Number Badge</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={footer.pageNumberBadge.visible}
            onChange={(e) =>
              patch({
                pageNumberBadge: {
                  ...footer.pageNumberBadge,
                  visible: e.target.checked,
                },
              })
            }
          />
          Show Automatic Page Number
        </label>

        <div className="field-grid-2">
          <div className="field-row">
            <label className="field-label">Format</label>
            <select
              className="select"
              value={footer.pageNumberBadge.format}
              onChange={(e) =>
                patch({
                  pageNumberBadge: {
                    ...footer.pageNumberBadge,
                    format: e.target.value as 'two-digit' | 'standard',
                  },
                })
              }
            >
              <option value="two-digit">Two-Digit (01, 02)</option>
              <option value="standard">Standard (1, 2)</option>
            </select>
          </div>
          <div className="field-row">
            <label className="field-label">Badge Shape</label>
            <select
              className="select"
              value={footer.pageNumberBadge.shape}
              onChange={(e) =>
                patch({
                  pageNumberBadge: {
                    ...footer.pageNumberBadge,
                    shape: e.target.value as 'octagon' | 'circle' | 'rounded',
                  },
                })
              }
            >
              <option value="octagon">Octagon (Reference)</option>
              <option value="circle">Circle</option>
              <option value="rounded">Rounded Square</option>
            </select>
          </div>
        </div>

        <div className="field-grid-2">
          <div className="field-row">
            <label className="field-label">Start Number</label>
            <input
              type="number"
              min={0}
              className="input"
              value={footer.pageNumberBadge.startNumber}
              onChange={(e) =>
                patch({
                  pageNumberBadge: {
                    ...footer.pageNumberBadge,
                    startNumber: Number(e.target.value) || 1,
                  },
                })
              }
            />
          </div>
          <div className="field-row">
            <label className="field-label">Page Override</label>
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
        </div>
      </div>

      <div className="prop-section">
        <div className="prop-section-title">
          <span>Contact Items</span>
          <button
            className="btn btn-sm"
            onClick={() =>
              patch({
                items: [
                  ...footer.items,
                  {
                    id: `ftr-${Date.now()}`,
                    type: 'custom',
                    label: 'Info:',
                    value: 'New detail',
                    icon: 'globe',
                    visible: true,
                    column: 'left',
                  },
                ],
              })
            }
          >
            <Plus size={12} /> Add
          </button>
        </div>

        {footer.items.map((item, idx) => (
          <div
            key={item.id}
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: 6,
              padding: 6,
              background: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <select
                className="select"
                style={{ width: 92, padding: '3px 4px', fontSize: 11 }}
                value={item.icon}
                onChange={(e) =>
                  patch({
                    items: footer.items.map((x) =>
                      x.id === item.id
                        ? {
                            ...x,
                            icon: e.target.value as FooterContactItem['icon'],
                          }
                        : x
                    ),
                  })
                }
              >
                <option value="mail">Email</option>
                <option value="building">Branch</option>
                <option value="pin">Address</option>
                <option value="smartphone">Mobile</option>
                <option value="phone">Phone</option>
                <option value="globe">Web</option>
              </select>
              <select
                className="select"
                style={{ width: 70, padding: '3px 4px', fontSize: 11 }}
                value={item.column}
                onChange={(e) =>
                  patch({
                    items: footer.items.map((x) =>
                      x.id === item.id
                        ? { ...x, column: e.target.value as 'left' | 'right' }
                        : x
                    ),
                  })
                }
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
              <button
                className="btn btn-sm"
                style={{ height: 22, padding: '0 4px' }}
                disabled={idx === 0}
                onClick={() => moveItem(idx, -1)}
              >
                <ArrowUp size={11} />
              </button>
              <button
                className="btn btn-sm"
                style={{ height: 22, padding: '0 4px' }}
                disabled={idx === footer.items.length - 1}
                onClick={() => moveItem(idx, 1)}
              >
                <ArrowDown size={11} />
              </button>
              <button
                className="btn btn-sm"
                style={{ height: 22, padding: '0 4px' }}
                onClick={() =>
                  patch({
                    items: footer.items.map((x) =>
                      x.id === item.id ? { ...x, visible: !x.visible } : x
                    ),
                  })
                }
              >
                {item.visible ? <Eye size={11} /> : <EyeOff size={11} />}
              </button>
              <button
                className="btn btn-sm"
                style={{ height: 22, padding: '0 4px', color: '#dc2626' }}
                onClick={() =>
                  patch({ items: footer.items.filter((x) => x.id !== item.id) })
                }
              >
                <Trash2 size={11} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '0.8fr 1.6fr', gap: 4 }}>
              <input
                className="input"
                style={{ padding: '4px 6px', fontSize: 11.5 }}
                placeholder="Label"
                value={item.label}
                onChange={(e) =>
                  patch({
                    items: footer.items.map((x) =>
                      x.id === item.id ? { ...x, label: e.target.value } : x
                    ),
                  })
                }
              />
              <input
                className="input"
                style={{ padding: '4px 6px', fontSize: 11.5 }}
                placeholder="Value"
                value={item.value}
                onChange={(e) =>
                  patch({
                    items: footer.items.map((x) =>
                      x.id === item.id ? { ...x, value: e.target.value } : x
                    ),
                  })
                }
              />
            </div>
          </div>
        ))}
      </div>

      <div className="prop-section">
        <div className="prop-section-title">Footer Styling & Logo</div>
        {fdEnabled && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '5px 8px',
              borderRadius: 6,
              background: footer.useCustomOverride ? '#fef3c7' : '#eff6ff',
              border: `1px solid ${footer.useCustomOverride ? '#fcd34d' : '#bfdbfe'}`,
              fontSize: 11.5,
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={Boolean(footer.useCustomOverride)}
                onChange={(e) => patch({ useCustomOverride: e.target.checked })}
              />
              {footer.useCustomOverride ? 'Footer Style: Custom Override' : 'Footer Style: Following Full Design'}
            </label>
          </div>
        )}
        <div className="field-grid-3">
          <div className="field-row">
            <label className="field-label">Font pt</label>
            <input
              type="number"
              step="0.2"
              min={6}
              max={14}
              className="input"
              value={footer.fontSizePt}
              onChange={(e) =>
                patch({ fontSizePt: Number(e.target.value) || 8.2 }, true)
              }
            />
          </div>
          <div className="field-row">
            <label className="field-label">Icon px</label>
            <input
              type="number"
              min={8}
              max={22}
              className="input"
              value={footer.iconSizePx}
              onChange={(e) =>
                patch({ iconSizePx: Number(e.target.value) || 11 })
              }
            />
          </div>
          <div className="field-row">
            <label className="field-label">Height mm</label>
            <input
              type="number"
              min={12}
              max={45}
              className="input"
              value={footer.heightMm}
              onChange={(e) =>
                patch({ heightMm: Number(e.target.value) || 22 })
              }
            />
          </div>
        </div>

        <div className="field-grid-2">
          <div className="field-row">
            <label className="field-label">Text & Icon Color</label>
            <input
              type="color"
              className="color-swatch"
              value={footer.textColor}
              onChange={(e) =>
                patch({ textColor: e.target.value, iconColor: e.target.value })
              }
            />
          </div>
          <div className="field-row">
            <label className="field-label">Separator Color</label>
            <input
              type="color"
              className="color-swatch"
              value={footer.separatorColor}
              onChange={(e) => patch({ separatorColor: e.target.value })}
            />
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={footer.showDecorativeDots}
            onChange={(e) => patch({ showDecorativeDots: e.target.checked })}
          />
          Show 3 Decorative Dots Above Line
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={footer.showLogo}
            onChange={(e) => patch({ showLogo: e.target.checked })}
          />
          Show Footer Logo
        </label>

        {footer.showLogo && (
          <>
            <select
              className="select"
              value={footer.logoMode}
              onChange={(e) =>
                patch({
                  logoMode: e.target.value as 'umco-badge' | 'custom-image',
                })
              }
            >
              <option value="umco-badge">UMCO PHARM Red Badge</option>
              <option value="custom-image">Custom Uploaded Logo Image</option>
            </select>
            {footer.logoMode === 'umco-badge' ? (
              <div className="field-grid-2">
                <input
                  className="input"
                  dir="rtl"
                  value={footer.logoArabicText}
                  onChange={(e) => patch({ logoArabicText: e.target.value })}
                />
                <input
                  className="input"
                  value={footer.logoEnglishText}
                  onChange={(e) => patch({ logoEnglishText: e.target.value })}
                />
              </div>
            ) : (
              <div>
                <button
                  className="btn btn-sm"
                  onClick={() => logoUploadRef.current?.click()}
                >
                  <Upload size={12} /> Upload Custom Logo
                </button>
                <input
                  ref={logoUploadRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.svg"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const asset = await uploadAssetFile(file, 'logo');
                    patch({ logoMode: 'custom-image', logoCustomUrl: asset.url });
                  }}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
