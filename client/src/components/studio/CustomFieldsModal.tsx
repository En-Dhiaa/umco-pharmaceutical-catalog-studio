import React, { useState } from 'react';
import { Eye, EyeOff, Plus, Printer, Sliders, Sparkles, Trash2, X } from 'lucide-react';
import { STARTER_CUSTOM_FIELD_PRESETS } from '@shared/defaults';
import type { CustomFieldDefinition, CustomFieldType } from '@shared/types';
import { useCatalogStore } from '../../store/catalogStore';
import { notify } from '../../utils/notify';

export const CustomFieldsModal: React.FC = () => {
  const {
    project,
    showCustomFieldsModal,
    setShowCustomFieldsModal,
    addCustomFieldDefinition,
    updateCustomFieldDefinition,
    deleteCustomFieldDefinition,
  } = useCatalogStore();

  const [label, setLabel] = useState('');
  const [labelAr, setLabelAr] = useState('');
  const [type, setType] = useState<CustomFieldType>('text');
  const [optionsText, setOptionsText] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('$');
  const [required, setRequired] = useState(false);
  const [showInCatalogPrint, setShowInCatalogPrint] = useState(false);

  if (!showCustomFieldsModal || !project) return null;

  const fields = (project.customFieldDefinitions || [])
    .slice()
    .sort((a, b) => a.order - b.order);

  const handleAdd = () => {
    const trimmed = label.trim();
    if (!trimmed) return;
    const options =
      type === 'select'
        ? optionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    addCustomFieldDefinition({
      key: trimmed,
      label: trimmed,
      labelAr: labelAr.trim() || undefined,
      type,
      required,
      visible: true,
      showInCatalogPrint,
      options,
      currencySymbol: type === 'currency' ? currencySymbol.trim() || '$' : undefined,
    });
    notify.success('Custom field added', `"${trimmed}" is now available on all products.`);
    setLabel('');
    setLabelAr('');
    setOptionsText('');
    setRequired(false);
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowCustomFieldsModal(false)}>
      <div
        className="modal-card"
        data-testid="custom-fields-modal"
        style={{ maxWidth: 740, width: '94vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sliders size={16} color="#d9242b" />
            <div>
              <h2 style={{ margin: 0 }}>Custom Fields &amp; Product Columns</h2>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Add extensible fields (Price, Wholesale Price, SKU, Manufacturer, Pack Size, Notes...) usable in editing, search, filtering, sorting &amp; printing.
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={() => setShowCustomFieldsModal(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          {/* Quick 1-click starter presets */}
          <div className="prop-section">
            <div className="prop-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={12} color="#d9242b" /> Quick Field Presets
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {STARTER_CUSTOM_FIELD_PRESETS.map((preset) => {
                const exists = fields.some(
                  (f) => f.key === preset.key || f.label.toLowerCase() === preset.label.toLowerCase()
                );
                return (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={exists}
                    data-testid={`cf-preset-${preset.key}`}
                    className="btn btn-sm"
                    onClick={() => {
                      addCustomFieldDefinition(preset);
                      notify.success('Added column', `${preset.label} (${preset.labelAr || ''})`);
                    }}
                  >
                    <Plus size={11} /> {preset.label}
                    {preset.labelAr ? ` • ${preset.labelAr}` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Add custom field form */}
          <div className="prop-section">
            <div className="prop-section-title">Create New Custom Column / Field</div>
            <div className="field-grid-2">
              <div className="field-row">
                <label className="field-label">Column Name (English)</label>
                <input
                  className="input"
                  data-testid="cf-label-input"
                  placeholder="e.g. Price, SKU, Origin..."
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </div>
              <div className="field-row">
                <label className="field-label">Arabic Label (Optional)</label>
                <input
                  className="input"
                  dir="rtl"
                  placeholder="مثال: السعر / الشركة المصنعة"
                  value={labelAr}
                  onChange={(e) => setLabelAr(e.target.value)}
                />
              </div>
            </div>

            <div className="field-grid-2">
              <div className="field-row">
                <label className="field-label">Data Type</label>
                <select
                  className="select"
                  data-testid="cf-type-select"
                  value={type}
                  onChange={(e) => setType(e.target.value as CustomFieldType)}
                >
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="currency">Currency / Price</option>
                  <option value="select">Dropdown Options</option>
                  <option value="boolean">Yes / No Toggle</option>
                  <option value="date">Date</option>
                  <option value="textarea">Multi-line Notes</option>
                </select>
              </div>

              {type === 'currency' ? (
                <div className="field-row">
                  <label className="field-label">Currency Symbol</label>
                  <input
                    className="input"
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                    placeholder="$, SAR, YER"
                  />
                </div>
              ) : type === 'select' ? (
                <div className="field-row">
                  <label className="field-label">Options (comma-separated)</label>
                  <input
                    className="input"
                    value={optionsText}
                    onChange={(e) => setOptionsText(e.target.value)}
                    placeholder="UMCO, Imported, Local"
                  />
                </div>
              ) : (
                <div />
              )}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
                marginTop: 4,
              }}
            >
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={required}
                    onChange={(e) => setRequired(e.target.checked)}
                  />
                  Required Field
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    data-testid="cf-show-in-print-checkbox"
                    checked={showInCatalogPrint}
                    onChange={(e) => setShowInCatalogPrint(e.target.checked)}
                  />
                  Show in Printed Catalog Pages
                </label>
              </div>

              <button
                type="button"
                data-testid="cf-add-btn"
                className="btn btn-primary"
                disabled={!label.trim()}
                onClick={handleAdd}
              >
                <Plus size={14} /> Add Field
              </button>
            </div>
          </div>

          {/* Existing custom fields list */}
          <div className="prop-section">
            <div className="prop-section-title">
              <span>Configured Custom Fields ({fields.length})</span>
            </div>
            {fields.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 2px' }}>
                No custom fields defined yet. Add one above or pick a preset to track prices, SKUs, manufacturers, pack sizes, or notes.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {fields.map((field: CustomFieldDefinition) => (
                  <div
                    key={field.id}
                    data-testid={`cf-row-${field.key}`}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 8,
                      padding: 8,
                      borderRadius: 7,
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-subtle)',
                    }}
                  >
                    <input
                      className="input"
                      style={{ flex: '1 1 150px', height: 28, fontSize: 12, fontWeight: 700 }}
                      value={field.label}
                      onChange={(e) =>
                        updateCustomFieldDefinition(field.id, { label: e.target.value })
                      }
                      title="Edit column name"
                    />
                    <span
                      style={{
                        fontSize: 10.5,
                        padding: '2px 7px',
                        borderRadius: 99,
                        background: '#e2e8f0',
                        color: '#334155',
                        fontWeight: 700,
                      }}
                    >
                      {field.type}
                    </span>

                    <label
                      style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5, cursor: 'pointer' }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(field.required)}
                        onChange={(e) =>
                          updateCustomFieldDefinition(field.id, { required: e.target.checked })
                        }
                      />
                      Required
                    </label>

                    <button
                      type="button"
                      className={`btn btn-sm ${field.visible ? 'btn-active' : ''}`}
                      onClick={() =>
                        updateCustomFieldDefinition(field.id, { visible: !field.visible })
                      }
                      title={field.visible ? 'Hide column in editor' : 'Show column in editor'}
                    >
                      {field.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                      <span>{field.visible ? 'Visible' : 'Hidden'}</span>
                    </button>

                    <button
                      type="button"
                      className={`btn btn-sm ${field.showInCatalogPrint ? 'btn-active' : ''}`}
                      onClick={() =>
                        updateCustomFieldDefinition(field.id, {
                          showInCatalogPrint: !field.showInCatalogPrint,
                        })
                      }
                      title="Show or hide this field on printed catalog pages (otherwise stored internally only)"
                    >
                      <Printer size={12} />
                      <span>{field.showInCatalogPrint ? 'In Print' : 'Internal Only'}</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ color: '#dc2626' }}
                      title="Delete custom field"
                      onClick={() => {
                        if (
                          confirm(`Remove custom field "${field.label}" from project?`)
                        ) {
                          deleteCustomFieldDefinition(field.id);
                        }
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCustomFieldsModal(false)}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
