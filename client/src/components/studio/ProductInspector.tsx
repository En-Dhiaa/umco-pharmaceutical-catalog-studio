import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  ImagePlus,
  Lock,
  Plus,
  Search,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  ActiveIngredient,
  AlternativeName,
  ElementKey,
  LeaderStyle,
  Product,
  ProductCustomOverrideKey,
} from '@shared/types';
import { useCatalogStore } from '../../store/catalogStore';
import { isCoverPage } from '../../utils/layoutEngine';

const DOSAGE_PRESETS = [
  'CREAM',
  'Gel',
  'OINTMENT',
  'LOTION',
  'DROPS',
  'TABLETS',
  'CAPSULES',
];
const UNIT_PRESETS = ['mg', 'g', 'mcg', 'ml', 'IU', '%', 'mg/g', 'mg/ml'];

const basicProductSchema = z.object({
  productName: z.string(),
  productNameArabic: z.string(),
  dosageForm: z.string(),
  arabicDescription: z.string(),
});

type BasicProductValues = z.infer<typeof basicProductSchema>;

interface SortableIngredientRowProps {
  ingredient: ActiveIngredient;
  onChange: (patch: Partial<ActiveIngredient>) => void;
  onDelete: () => void;
}

const SortableIngredientRow: React.FC<SortableIngredientRowProps> = ({
  ingredient,
  onChange,
  onDelete,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: ingredient.id });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        display: 'grid',
        gridTemplateColumns: '18px 1.4fr 0.7fr 0.75fr 26px',
        gap: 4,
        alignItems: 'center',
        background: '#f8fafc',
        padding: 4,
        borderRadius: 6,
        border: '1px solid #e2e8f0',
      }}
    >
      <div
        {...attributes}
        {...listeners}
        style={{ cursor: 'grab', color: '#94a3b8', display: 'flex' }}
      >
        <GripVertical size={13} />
      </div>
      <input
        className="input"
        style={{ padding: '4px 6px', fontSize: 12 }}
        placeholder="Ingredient"
        value={ingredient.name}
        onChange={(e) => onChange({ name: e.target.value })}
      />
      <input
        className="input"
        style={{ padding: '4px 6px', fontSize: 12 }}
        placeholder="Amt"
        value={ingredient.amount}
        onChange={(e) => onChange({ amount: e.target.value })}
      />
      <input
        className="input"
        list={`units-${ingredient.id}`}
        style={{ padding: '4px 6px', fontSize: 12 }}
        placeholder="Unit"
        value={ingredient.unit}
        onChange={(e) => onChange({ unit: e.target.value })}
      />
      <datalist id={`units-${ingredient.id}`}>
        {UNIT_PRESETS.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      <button
        type="button"
        className="btn btn-sm"
        style={{ padding: 0, width: 26, height: 26, color: '#dc2626' }}
        onClick={onDelete}
        title="Delete ingredient"
      >
        <Trash2 size={12} />
      </button>
    </div>
  );
};

interface SortableAlternativeRowProps {
  item: AlternativeName;
  isDuplicate: boolean;
  onChange: (name: string) => void;
  onStatusChange: (status: 'pending_review' | 'approved' | 'rejected') => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const SortableAlternativeRow: React.FC<SortableAlternativeRowProps> = ({
  item,
  isDuplicate,
  onChange,
  onStatusChange,
  onDuplicate,
  onDelete,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: item.id });

  const status = item.status || 'pending_review';

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        background:
          status === 'rejected'
            ? '#fef2f2'
            : isDuplicate
              ? '#fffbeb'
              : '#f8fafc',
        border: `1px solid ${
          status === 'approved'
            ? '#86efac'
            : status === 'rejected'
              ? '#fca5a5'
              : isDuplicate
                ? '#fcd34d'
                : '#e2e8f0'
        }`,
        borderRadius: 6,
        padding: 4,
        opacity: status === 'rejected' ? 0.65 : 1,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <div
          {...attributes}
          {...listeners}
          style={{ cursor: 'grab', color: '#94a3b8', display: 'flex' }}
        >
          <GripVertical size={13} />
        </div>
        <input
          className="input"
          dir="auto"
          style={{
            padding: '4px 6px',
            fontSize: 12,
            flex: 1,
            textDecoration: status === 'rejected' ? 'line-through' : 'none',
          }}
          value={item.name}
          placeholder="Alternative brand name..."
          onChange={(e) => onChange(e.target.value)}
        />
        {item.isDemo && (
          <span
            title="Demonstration placeholder"
            style={{
              fontSize: 9,
              background: '#fef3c7',
              color: '#92400e',
              padding: '1px 4px',
              borderRadius: 4,
            }}
          >
            Demo
          </span>
        )}
        {isDuplicate && (
          <span title="Duplicate alternative name detected">
            <AlertTriangle size={13} color="#d97706" />
          </span>
        )}
        <button
          type="button"
          className="btn btn-sm"
          style={{ padding: 0, width: 22, height: 22 }}
          onClick={onDuplicate}
          title="Duplicate alternative"
        >
          <Copy size={11} />
        </button>
        <button
          type="button"
          className="btn btn-sm"
          style={{ padding: 0, width: 22, height: 22, color: '#dc2626' }}
          onClick={onDelete}
          title="Delete alternative"
        >
          <Trash2 size={11} />
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 4,
          paddingLeft: 18,
          fontSize: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {item.matchClass && (
            <span
              style={{
                background: '#e0f2fe',
                color: '#0369a1',
                padding: '1px 5px',
                borderRadius: 4,
                fontWeight: 700,
              }}
            >
              Class {item.matchClass}
            </span>
          )}
          <span
            style={{
              background:
                status === 'approved'
                  ? '#dcfce7'
                  : status === 'rejected'
                    ? '#fee2e2'
                    : '#fef3c7',
              color:
                status === 'approved'
                  ? '#166534'
                  : status === 'rejected'
                    ? '#991b1b'
                    : '#92400e',
              padding: '1px 5px',
              borderRadius: 4,
              fontWeight: 600,
            }}
          >
            {status === 'approved'
              ? 'Approved'
              : status === 'rejected'
                ? 'Rejected'
                : 'Pending Review'}
          </span>
          {item.evidenceType === 'pdf_official' && (
            <span
              title={`Source: ${item.sourcePdfFile || 'Official PDF'} (Page ${item.pdfPageNumber || 1}, Extracted from: ${item.extractedProductName || ''}, Status: ${item.matchingStatus || 'matched'})`}
              style={{
                background: '#eef2ff',
                color: '#3730a3',
                padding: '1px 5px',
                borderRadius: 4,
                fontWeight: 600,
              }}
            >
              PDF p.{item.pdfPageNumber || 1}
              {item.matchingStatus === 'needs_review' ? ' • Review' : ''}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 3 }}>
          <button
            type="button"
            className="btn btn-sm"
            style={{ height: 20, padding: '0 5px', color: '#15803d' }}
            title="Approve alternative"
            onClick={() => onStatusChange('approved')}
          >
            <Check size={10} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ height: 20, padding: '0 5px', color: '#b91c1c' }}
            title="Reject alternative (hides from print)"
            onClick={() => onStatusChange('rejected')}
          >
            <X size={10} />
          </button>
        </div>
      </div>
    </div>
  );
};

interface ProductInspectorProps {
  product: Product;
  placementId: string;
  pageId: string;
  initialSubTarget?: string;
}

export const ProductInspector: React.FC<ProductInspectorProps> = ({
  product,
  placementId,
  pageId,
  initialSubTarget,
}) => {
  const {
    project,
    assets,
    fonts,
    customCategories,
    updateProduct,
    uploadAssetFile,
    setPlacementRowHeight,
    removePlacement,
    movePlacementToPage,
    setShowCustomFieldsModal,
  } = useCatalogStore();

  const [sectionTab, setSectionTab] = useState<
    'details' | 'ingredients' | 'alternatives' | 'image' | 'style'
  >(() => {
    if (initialSubTarget === 'image') return 'image';
    if (initialSubTarget === 'ingredients') return 'ingredients';
    if (initialSubTarget === 'alternatives') return 'alternatives';
    return 'details';
  });

  useEffect(() => {
    if (initialSubTarget === 'image') setSectionTab('image');
    else if (initialSubTarget === 'ingredients') setSectionTab('ingredients');
    else if (initialSubTarget === 'alternatives') setSectionTab('alternatives');
    else if (
      initialSubTarget === 'productName' ||
      initialSubTarget === 'dosageForm' ||
      initialSubTarget === 'arabicDescription'
    ) {
      setSectionTab('details');
    }
  }, [initialSubTarget, placementId]);

  const [altSearch, setAltSearch] = useState('');
  const [newAltInput, setNewAltInput] = useState('');
  const imageUploadRef = useRef<HTMLInputElement | null>(null);

  const { register, reset } = useForm<BasicProductValues>({
    resolver: zodResolver(basicProductSchema),
    defaultValues: {
      productName: product.productName,
      productNameArabic: product.productNameArabic,
      dosageForm: product.dosageForm,
      arabicDescription: product.arabicDescription,
    },
  });

  useEffect(() => {
    reset({
      productName: product.productName,
      productNameArabic: product.productNameArabic,
      dosageForm: product.dosageForm,
      arabicDescription: product.arabicDescription,
    });
  }, [
    product.id,
    product.productName,
    product.productNameArabic,
    product.dosageForm,
    product.arabicDescription,
    reset,
  ]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const page = project?.pages.find((p) => p.id === pageId);
  const placement = page?.placements.find((pl) => pl.placementId === placementId);
  const ds = product.displaySettings;

  // Duplicate detection for alternatives (warns without deleting)
  const duplicateAltNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of product.alternatives) {
      const k = a.name.trim().toLowerCase();
      if (!k) continue;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return new Set(
      Array.from(counts.entries())
        .filter(([, cnt]) => cnt > 1)
        .map(([k]) => k)
    );
  }, [product.alternatives]);

  const patchDisplay = (
    patch: Partial<typeof ds>,
    autoEnableOverrideKey?: ProductCustomOverrideKey
  ) => {
    const fdEnabled = Boolean(project?.design.fullDesign?.enabled);
    const nextOverrides =
      fdEnabled && autoEnableOverrideKey
        ? { ...(ds.customOverrides || {}), [autoEnableOverrideKey]: true }
        : ds.customOverrides;
    updateProduct(product.id, {
      displaySettings: {
        ...ds,
        ...patch,
        ...(nextOverrides !== undefined ? { customOverrides: nextOverrides } : {}),
      },
    });
  };

  const fdEnabled = Boolean(project?.design.fullDesign?.enabled);
  const toggleCustomOverride = (
    key: ProductCustomOverrideKey,
    enabled: boolean
  ) => {
    updateProduct(product.id, {
      displaySettings: {
        ...ds,
        customOverrides: { ...(ds.customOverrides || {}), [key]: enabled },
      },
    });
  };

  const renderOverridePill = (key: ProductCustomOverrideKey, label: string) => {
    if (!fdEnabled) return null;
    const isOverridden = Boolean(ds.customOverrides?.[key]);
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          padding: '4px 7px',
          borderRadius: 5,
          background: isOverridden ? '#fef3c7' : '#eff6ff',
          border: `1px solid ${isOverridden ? '#fcd34d' : '#bfdbfe'}`,
          fontSize: 11,
          marginBottom: 4,
        }}
      >
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            cursor: 'pointer',
            fontWeight: 600,
            color: isOverridden ? '#92400e' : '#1e40af',
          }}
        >
          <input
            type="checkbox"
            data-testid={`override-toggle-${key}`}
            checked={isOverridden}
            onChange={(e) => toggleCustomOverride(key, e.target.checked)}
          />
          {isOverridden
            ? `${label}: Custom Override`
            : `${label}: Following Full Design`}
        </label>
        {isOverridden && (
          <button
            type="button"
            className="btn btn-sm"
            style={{ height: 20, padding: '0 6px', fontSize: 10 }}
            onClick={() => toggleCustomOverride(key, false)}
          >
            Use Full Design
          </button>
        )}
      </div>
    );
  };

  const handleIngredientDrag = (e: DragEndEvent) => {
    const overId = e.over?.id;
    if (!overId || e.active.id === overId) return;
    const oldIdx = product.activeIngredients.findIndex((i) => i.id === e.active.id);
    const newIdx = product.activeIngredients.findIndex((i) => i.id === overId);
    if (oldIdx < 0 || newIdx < 0) return;
    const next = [...product.activeIngredients];
    const [moved] = next.splice(oldIdx, 1);
    next.splice(newIdx, 0, moved);
    updateProduct(product.id, { activeIngredients: next });
  };

  const handleAlternativeDrag = (e: DragEndEvent) => {
    const overId = e.over?.id;
    if (!overId || e.active.id === overId) return;
    const oldIdx = product.alternatives.findIndex((a) => a.id === e.active.id);
    const newIdx = product.alternatives.findIndex((a) => a.id === overId);
    if (oldIdx < 0 || newIdx < 0) return;
    const next = [...product.alternatives];
    const [moved] = next.splice(oldIdx, 1);
    next.splice(newIdx, 0, moved);
    updateProduct(product.id, { alternatives: next });
  };

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    const asset = await uploadAssetFile(file, 'product', product.productName);
    updateProduct(product.id, {
      productImages: [
        ...product.productImages,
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
          alt: product.productName,
        },
      ],
    });
  };

  const moveElementOrder = (key: ElementKey, dir: -1 | 1) => {
    const idx = ds.elementOrder.indexOf(key);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ds.elementOrder.length) return;
    const next = [...ds.elementOrder];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    patchDisplay({ elementOrder: next });
  };

  const toggleElementVisible = (key: ElementKey) => {
    const hidden = ds.hiddenElements.includes(key)
      ? ds.hiddenElements.filter((k) => k !== key)
      : [...ds.hiddenElements, key];
    patchDisplay({ hiddenElements: hidden });
  };

  const filteredAlternatives = product.alternatives.filter((a) =>
    !altSearch.trim()
      ? true
      : a.name.toLowerCase().includes(altSearch.trim().toLowerCase())
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Sub-navigation tabs */}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {(
          [
            ['details', 'Details'],
            ['ingredients', `Ingredients (${product.activeIngredients.length})`],
            ['alternatives', `Alternatives (${product.alternatives.length})`],
            ['image', 'Package Image'],
            ['style', 'Row & Typography'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            className={`btn btn-sm ${sectionTab === key ? 'btn-active' : ''}`}
            onClick={() => setSectionTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {sectionTab === 'details' && (
        <div className="prop-section">
          <div className="prop-section-title">
            <span>Product Details</span>
            <button
              type="button"
              className="btn btn-sm"
              style={{ height: 22, padding: '0 6px' }}
              onClick={() => updateProduct(product.id, { locked: !product.locked })}
              title={product.locked ? 'Unlock Product' : 'Lock Product'}
            >
              {product.locked ? <Lock size={11} /> : <Unlock size={11} />}
            </button>
          </div>

          {!product.productName.trim() && (
            <div
              style={{
                background: '#fffbeb',
                border: '1px solid #fcd34d',
                borderRadius: 6,
                padding: '6px 8px',
                fontSize: 11.5,
                color: '#92400e',
              }}
            >
              Warning: Product name is currently empty.
            </div>
          )}

          <div className="field-row">
            <label className="field-label">Product Name (English)</label>
            <input
              className="input"
              {...register('productName')}
              onChange={(e) =>
                updateProduct(product.id, { productName: e.target.value })
              }
            />
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11.5,
                marginTop: 2,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={ds.uppercaseName}
                onChange={(e) => patchDisplay({ uppercaseName: e.target.checked })}
              />
              Force Uppercase Display
            </label>
          </div>

          <div className="field-row">
            <label className="field-label">Arabic Product Name (Optional)</label>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                className="input"
                dir="rtl"
                {...register('productNameArabic')}
                onChange={(e) =>
                  updateProduct(product.id, { productNameArabic: e.target.value })
                }
              />
              <label style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                <input
                  type="checkbox"
                  checked={ds.showArabicName}
                  onChange={(e) =>
                    patchDisplay({ showArabicName: e.target.checked })
                  }
                />{' '}
                Show
              </label>
            </div>
          </div>

          <div className="field-row">
            <label className="field-label">Dosage Form</label>
            <input
              className="input"
              {...register('dosageForm')}
              onChange={(e) =>
                updateProduct(product.id, { dosageForm: e.target.value })
              }
            />
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
              {DOSAGE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="btn btn-sm"
                  style={{ height: 22, padding: '0 6px', fontSize: 10.5 }}
                  onClick={() => updateProduct(product.id, { dosageForm: preset })}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="field-row">
            <label className="field-label">Arabic Description (RTL)</label>
            <textarea
              className="textarea"
              dir="rtl"
              rows={4}
              {...register('arabicDescription')}
              onChange={(e) =>
                updateProduct(product.id, { arabicDescription: e.target.value })
              }
            />
          </div>

          <div className="field-grid-2">
            <div className="field-row">
              <label className="field-label">Arabic Align</label>
              <select
                className="select"
                value={ds.arabicDescAlign}
                onChange={(e) =>
                  patchDisplay({
                    arabicDescAlign: e.target.value as 'center' | 'right' | 'left',
                  })
                }
              >
                <option value="center">Center</option>
                <option value="right">Right (RTL)</option>
                <option value="left">Left</option>
              </select>
            </div>
            <div className="field-row">
              <label className="field-label">Arabic Size (pt)</label>
              <input
                type="number"
                step="0.5"
                min={6}
                max={28}
                className="input"
                value={ds.arabicDescFontSizePt}
                onChange={(e) =>
                  patchDisplay(
                    { arabicDescFontSizePt: Number(e.target.value) || 11.5 },
                    'arabicDescription'
                  )
                }
              />
            </div>
          </div>
          {renderOverridePill('arabicDescription', 'Arabic Description Style')}

          <div
            style={{
              marginTop: 6,
              paddingTop: 8,
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div className="prop-section-title">Therapeutic Classification</div>
            <div className="field-row">
              <label className="field-label">Main Category</label>
              <select
                className="select"
                value={product.therapeuticCategory || 'Needs Classification Review'}
                onChange={(e) =>
                  updateProduct(product.id, { therapeuticCategory: e.target.value })
                }
              >
                <option value="Dermatology & Skin Care">Dermatology & Skin Care</option>
                <option value="Pediatric Skin Care">Pediatric Skin Care</option>
                <option value="Anorectal & Proctology">Anorectal & Proctology</option>
                <option value="Musculoskeletal & Analgesics">Musculoskeletal & Analgesics</option>
                <option value="Oral & Dental Care">Oral & Dental Care</option>
                <option value="Gynecology & Intimate Care">Gynecology & Intimate Care</option>
                <option value="Ophthalmology">Ophthalmology</option>
                <option value="ENT">ENT</option>
                <option value="Gastroenterology">Gastroenterology</option>
                <option value="Respiratory System">Respiratory System</option>
                <option value="General Medicine">General Medicine</option>
                <option value="Needs Classification Review">Needs Classification Review</option>
                {customCategories
                  .filter(
                    (c) =>
                      ![
                        'Dermatology & Skin Care',
                        'Pediatric Skin Care',
                        'Anorectal & Proctology',
                        'Musculoskeletal & Analgesics',
                        'Oral & Dental Care',
                        'Gynecology & Intimate Care',
                        'Ophthalmology',
                        'ENT',
                        'Gastroenterology',
                        'Respiratory System',
                        'General Medicine',
                        'Needs Classification Review',
                      ].includes(c)
                  )
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </select>
            </div>
            <div className="field-grid-2">
              <div className="field-row">
                <label className="field-label">Subcategory</label>
                <input
                  className="input"
                  value={product.subcategory || ''}
                  placeholder="e.g. Acne"
                  onChange={(e) =>
                    updateProduct(product.id, { subcategory: e.target.value })
                  }
                />
              </div>
              <div className="field-row">
                <label className="field-label">Review Status</label>
                <select
                  className="select"
                  value={product.classificationStatus || 'pending_review'}
                  onChange={(e) =>
                    updateProduct(product.id, {
                      classificationStatus: e.target.value as
                        | 'verified'
                        | 'pending_review'
                        | 'needs_review',
                    })
                  }
                >
                  <option value="verified">Verified</option>
                  <option value="pending_review">Pending Review</option>
                  <option value="needs_review">Needs Review</option>
                </select>
              </div>
            </div>
            <div className="field-row">
              <label className="field-label">Therapeutic Use</label>
              <input
                className="input"
                value={product.therapeuticUse || ''}
                onChange={(e) =>
                  updateProduct(product.id, { therapeuticUse: e.target.value })
                }
              />
            </div>
          </div>

          {/* Extensible Custom Fields */}
          <div
            style={{
              marginTop: 6,
              paddingTop: 8,
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div className="prop-section-title">
              <span>Custom Fields</span>
              <button
                type="button"
                className="btn btn-sm"
                data-testid="manage-custom-fields-btn"
                style={{ height: 22, padding: '0 7px', fontSize: 10.5 }}
                onClick={() => setShowCustomFieldsModal(true)}
              >
                + Manage Fields
              </button>
            </div>
            {(project?.customFieldDefinitions || []).filter((f) => f.visible).length === 0 ? (
              <div style={{ fontSize: 11, color: '#64748b' }}>
                No active custom fields. Click <strong>+ Manage Fields</strong> to add Price, SKU, Manufacturer, Pack Size, or custom columns.
              </div>
            ) : (
              (project?.customFieldDefinitions || [])
                .filter((f) => f.visible)
                .sort((a, b) => a.order - b.order)
                .map((field) => {
                  const val = product.customFields?.[field.key];
                  const isMissingRequired =
                    field.required &&
                    (val === undefined || val === '' || val === null);

                  const setVal = (nextVal: string | number | boolean) => {
                    updateProduct(product.id, {
                      customFields: {
                        ...(product.customFields || {}),
                        [field.key]: nextVal,
                      },
                    });
                  };

                  return (
                    <div key={field.id} className="field-row">
                      <label className="field-label">
                        {field.label}
                        {field.labelAr ? ` (${field.labelAr})` : ''}
                        {field.required && (
                          <span style={{ color: '#dc2626', marginLeft: 3 }}>*</span>
                        )}
                        {field.showInCatalogPrint && (
                          <span
                            style={{
                              marginLeft: 5,
                              fontSize: 9.5,
                              color: '#0369a1',
                              fontWeight: 700,
                            }}
                          >
                            • In Print
                          </span>
                        )}
                      </label>
                      {field.type === 'boolean' ? (
                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: 12,
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            data-testid={`cf-input-${field.key}`}
                            checked={Boolean(val)}
                            onChange={(e) => setVal(e.target.checked)}
                          />
                          Enabled
                        </label>
                      ) : field.type === 'select' ? (
                        <select
                          className="select"
                          data-testid={`cf-input-${field.key}`}
                          value={String(val ?? '')}
                          onChange={(e) => setVal(e.target.value)}
                        >
                          <option value="">— Select —</option>
                          {(field.options || []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          className="textarea"
                          dir="auto"
                          rows={2}
                          data-testid={`cf-input-${field.key}`}
                          value={String(val ?? '')}
                          onChange={(e) => setVal(e.target.value)}
                        />
                      ) : (
                        <input
                          className="input"
                          dir="auto"
                          data-testid={`cf-input-${field.key}`}
                          type={
                            field.type === 'number' || field.type === 'currency'
                              ? 'number'
                              : field.type === 'date'
                                ? 'date'
                                : 'text'
                          }
                          step={field.type === 'currency' ? '0.01' : undefined}
                          value={val === undefined ? '' : String(val)}
                          placeholder={
                            field.type === 'currency'
                              ? `0.00 ${field.currencySymbol || '$'}`
                              : `Enter ${field.label}...`
                          }
                          onChange={(e) => {
                            if (
                              (field.type === 'number' || field.type === 'currency') &&
                              e.target.value !== ''
                            ) {
                              setVal(Number(e.target.value));
                            } else {
                              setVal(e.target.value);
                            }
                          }}
                        />
                      )}
                      {isMissingRequired && (
                        <span style={{ fontSize: 10.5, color: '#dc2626' }}>
                          Required field
                        </span>
                      )}
                    </div>
                  );
                })
            )}
          </div>
        </div>
      )}

      {sectionTab === 'ingredients' && (
        <div className="prop-section">
          <div className="prop-section-title">
            <span>Active Ingredients</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                updateProduct(product.id, {
                  activeIngredients: [
                    ...product.activeIngredients,
                    {
                      id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                      name: '',
                      amount: '',
                      unit: 'mg',
                    },
                  ],
                })
              }
            >
              <Plus size={12} /> Add
            </button>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleIngredientDrag}
          >
            <SortableContext
              items={product.activeIngredients.map((i) => i.id)}
              strategy={verticalListSortingStrategy}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {product.activeIngredients.map((ing) => (
                  <SortableIngredientRow
                    key={ing.id}
                    ingredient={ing}
                    onChange={(patch) =>
                      updateProduct(product.id, {
                        activeIngredients: product.activeIngredients.map((i) =>
                          i.id === ing.id ? { ...i, ...patch } : i
                        ),
                      })
                    }
                    onDelete={() =>
                      updateProduct(product.id, {
                        activeIngredients: product.activeIngredients.filter(
                          (i) => i.id !== ing.id
                        ),
                      })
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          <div className="field-grid-2" style={{ marginTop: 4 }}>
            <div className="field-row">
              <label className="field-label">Leader Line Style</label>
              <select
                className="select"
                value={ds.ingredientLeaderStyle}
                onChange={(e) =>
                  patchDisplay({
                    ingredientLeaderStyle: e.target.value as LeaderStyle,
                  })
                }
              >
                <option value="dotted">Dotted (......)</option>
                <option value="dashed">Dashed (- - -)</option>
                <option value="solid">Solid (____)</option>
                <option value="none">No Separator</option>
              </select>
            </div>
            <div className="field-row">
              <label className="field-label">Leader Color</label>
              <div className="color-input-row">
                <input
                  type="color"
                  className="color-swatch"
                  value={ds.ingredientLeaderColor}
                  onChange={(e) =>
                    patchDisplay({ ingredientLeaderColor: e.target.value })
                  }
                />
                <input
                  className="input"
                  value={ds.ingredientLeaderColor}
                  onChange={(e) =>
                    patchDisplay({ ingredientLeaderColor: e.target.value })
                  }
                />
              </div>
            </div>
          </div>

          {renderOverridePill('ingredients', 'Ingredient Names Style')}
          {renderOverridePill('ingredientQuantity', 'Quantities & Units Style')}
          <div className="field-grid-2">
            <div className="field-row">
              <label className="field-label">Name Size (pt)</label>
              <input
                type="number"
                step="0.5"
                min={6}
                max={20}
                className="input"
                value={ds.ingredientFontSizePt}
                onChange={(e) =>
                  patchDisplay(
                    { ingredientFontSizePt: Number(e.target.value) || 9.5 },
                    'ingredients'
                  )
                }
              />
            </div>
            <div className="field-row">
              <label className="field-label">Qty &amp; Unit Size (pt)</label>
              <input
                type="number"
                step="0.5"
                min={5}
                max={20}
                className="input"
                value={ds.ingredientQtyFontSizePt ?? ds.ingredientFontSizePt}
                onChange={(e) =>
                  patchDisplay(
                    { ingredientQtyFontSizePt: Number(e.target.value) || 9.5 },
                    'ingredientQuantity'
                  )
                }
              />
            </div>
            <div className="field-row">
              <label className="field-label">Row Gap (px)</label>
              <input
                type="number"
                min={0}
                max={16}
                className="input"
                value={ds.ingredientRowGapPx}
                onChange={(e) =>
                  patchDisplay({
                    ingredientRowGapPx: Number(e.target.value) || 0,
                  })
                }
              />
            </div>
            <div className="field-row">
              <label className="field-label">Text Color</label>
              <div className="color-input-row">
                <input
                  type="color"
                  className="color-swatch"
                  value={ds.ingredientColor}
                  onChange={(e) =>
                    patchDisplay({ ingredientColor: e.target.value }, 'ingredients')
                  }
                />
                <input
                  className="input"
                  value={ds.ingredientColor}
                  onChange={(e) =>
                    patchDisplay({ ingredientColor: e.target.value }, 'ingredients')
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {sectionTab === 'alternatives' && (
        <div className="prop-section">
          <div className="prop-section-title">
            <span>Alternative Product Names</span>
            <span style={{ fontSize: 11, fontWeight: 600 }}>
              {product.alternatives.length} total
            </span>
          </div>

          {duplicateAltNames.size > 0 && (
            <div
              style={{
                background: '#fffbeb',
                border: '1px solid #fcd34d',
                borderRadius: 6,
                padding: '6px 8px',
                fontSize: 11.5,
                color: '#92400e',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <AlertTriangle size={14} />
              <span>
                Duplicate entries detected ({Array.from(duplicateAltNames).join(', ')}).
                Kept as entered.
              </span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="input"
              dir="auto"
              placeholder="Add alternative product name..."
              value={newAltInput}
              onChange={(e) => setNewAltInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newAltInput.trim()) {
                  e.preventDefault();
                  updateProduct(product.id, {
                    alternatives: [
                      ...product.alternatives,
                      {
                        id: `alt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                        name: newAltInput.trim(),
                      },
                    ],
                  });
                  setNewAltInput('');
                }
              }}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                const val = newAltInput.trim() || `Alternative ${product.alternatives.length + 1}`;
                updateProduct(product.id, {
                  alternatives: [
                    ...product.alternatives,
                    {
                      id: `alt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                      name: val,
                    },
                  ],
                });
                setNewAltInput('');
              }}
            >
              <Plus size={12} /> Add
            </button>
          </div>

          {product.alternatives.length > 4 && (
            <div style={{ position: 'relative' }}>
              <Search
                size={12}
                style={{ position: 'absolute', left: 8, top: 9, color: '#94a3b8' }}
              />
              <input
                className="input"
                style={{ paddingLeft: 24, fontSize: 11.5 }}
                placeholder="Filter alternatives..."
                value={altSearch}
                onChange={(e) => setAltSearch(e.target.value)}
              />
            </div>
          )}

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleAlternativeDrag}
          >
            <SortableContext
              items={filteredAlternatives.map((a) => a.id)}
              strategy={verticalListSortingStrategy}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                  maxHeight: 280,
                  overflowY: 'auto',
                }}
              >
                {filteredAlternatives.map((alt) => (
                  <SortableAlternativeRow
                    key={alt.id}
                    item={alt}
                    isDuplicate={duplicateAltNames.has(
                      alt.name.trim().toLowerCase()
                    )}
                    onChange={(name) =>
                      updateProduct(product.id, {
                        alternatives: product.alternatives.map((a) =>
                          a.id === alt.id ? { ...a, name, isDemo: false } : a
                        ),
                      })
                    }
                    onStatusChange={(status) =>
                      updateProduct(product.id, {
                        alternatives: product.alternatives.map((a) =>
                          a.id === alt.id ? { ...a, status } : a
                        ),
                      })
                    }
                    onDuplicate={() =>
                      updateProduct(product.id, {
                        alternatives: [
                          ...product.alternatives,
                          {
                            id: `alt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                            name: alt.name,
                          },
                        ],
                      })
                    }
                    onDelete={() =>
                      updateProduct(product.id, {
                        alternatives: product.alternatives.filter(
                          (a) => a.id !== alt.id
                        ),
                      })
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          {renderOverridePill('alternatives', 'Alternatives Text Style')}
          <div className="field-grid-3" style={{ marginTop: 4 }}>
            <div className="field-row">
              <label className="field-label">Size (pt)</label>
              <input
                type="number"
                step="0.3"
                min={5}
                max={20}
                className="input"
                value={ds.alternativeFontSizePt}
                onChange={(e) =>
                  patchDisplay(
                    { alternativeFontSizePt: Number(e.target.value) || 9.2 },
                    'alternatives'
                  )
                }
              />
            </div>
            <div className="field-row">
              <label className="field-label">Color</label>
              <input
                type="color"
                className="color-swatch"
                value={ds.alternativeColor}
                onChange={(e) =>
                  patchDisplay({ alternativeColor: e.target.value }, 'alternatives')
                }
              />
            </div>
            <div className="field-row">
              <label className="field-label">Line Height</label>
              <input
                type="number"
                step="0.05"
                min={0.9}
                max={2.2}
                className="input"
                value={ds.alternativeLineHeight}
                onChange={(e) =>
                  patchDisplay({
                    alternativeLineHeight: Number(e.target.value) || 1.32,
                  })
                }
              />
            </div>
            <div className="field-row">
              <label className="field-label">Align</label>
              <select
                className="select"
                value={ds.alternativeAlign}
                onChange={(e) =>
                  patchDisplay({
                    alternativeAlign: e.target.value as 'left' | 'center' | 'right',
                  })
                }
              >
                <option value="center">Center</option>
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {sectionTab === 'image' && (
        <div className="prop-section">
          <div className="prop-section-title">
            <span>Package Images</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => imageUploadRef.current?.click()}
            >
              <ImagePlus size={12} /> Upload
            </button>
            <input
              ref={imageUploadRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp"
              style={{ display: 'none' }}
              onChange={(e) => void handleImageUpload(e.target.files?.[0])}
            />
          </div>

          <div className="field-row">
            <label className="field-label">Quick Pick From Library</label>
            <select
              className="select"
              value=""
              onChange={(e) => {
                const asset = assets.find((a) => a.id === e.target.value);
                if (!asset) return;
                updateProduct(product.id, {
                  productImages: [
                    ...product.productImages,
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
              }}
            >
              <option value="">+ Add existing asset image...</option>
              {assets
                .filter((a) => a.category === 'product' || a.category === 'other')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </div>

          {product.productImages.map((img, idx) => (
            <div
              key={img.id}
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: 6,
                padding: 8,
                background: '#f8fafc',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <img
                  src={img.url}
                  alt={img.alt || 'Package'}
                  style={{
                    width: 44,
                    height: 44,
                    objectFit: 'contain',
                    background: '#fff',
                    borderRadius: 4,
                    border: '1px solid #e2e8f0',
                  }}
                />
                <span style={{ fontSize: 12, fontWeight: 600, flex: 1 }}>
                  Image #{idx + 1}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ color: '#dc2626' }}
                  onClick={() =>
                    updateProduct(product.id, {
                      productImages: product.productImages.filter(
                        (item) => item.id !== img.id
                      ),
                    })
                  }
                >
                  <Trash2 size={12} />
                </button>
              </div>

              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Object Fit</label>
                  <select
                    className="select"
                    value={img.fit}
                    onChange={(e) =>
                      updateProduct(product.id, {
                        productImages: product.productImages.map((i) =>
                          i.id === img.id
                            ? { ...i, fit: e.target.value as 'contain' | 'cover' }
                            : i
                        ),
                      })
                    }
                  >
                    <option value="contain">Contain (No Crop)</option>
                    <option value="cover">Cover</option>
                  </select>
                </div>
                <div className="field-row">
                  <label className="field-label">
                    Scale ({img.scale.toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    min={0.4}
                    max={2}
                    step={0.05}
                    value={img.scale}
                    onChange={(e) =>
                      updateProduct(product.id, {
                        productImages: product.productImages.map((i) =>
                          i.id === img.id
                            ? { ...i, scale: Number(e.target.value) }
                            : i
                        ),
                      })
                    }
                  />
                </div>
              </div>

              <div className="field-grid-3">
                <div className="field-row">
                  <label className="field-label">Pad (mm)</label>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    step={0.5}
                    className="input"
                    value={img.paddingMm}
                    onChange={(e) =>
                      updateProduct(product.id, {
                        productImages: product.productImages.map((i) =>
                          i.id === img.id
                            ? { ...i, paddingMm: Number(e.target.value) || 0 }
                            : i
                        ),
                      })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Pos X %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="input"
                    value={img.positionX}
                    onChange={(e) =>
                      updateProduct(product.id, {
                        productImages: product.productImages.map((i) =>
                          i.id === img.id
                            ? { ...i, positionX: Number(e.target.value) }
                            : i
                        ),
                      })
                    }
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">Pos Y %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="input"
                    value={img.positionY}
                    onChange={(e) =>
                      updateProduct(product.id, {
                        productImages: product.productImages.map((i) =>
                          i.id === img.id
                            ? { ...i, positionY: Number(e.target.value) }
                            : i
                        ),
                      })
                    }
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {sectionTab === 'style' && (
        <div className="prop-section">
          <div className="prop-section-title">Row & Typography Controls</div>

          {/* Row Height */}
          <div className="field-row">
            <label className="field-label">
              Product Row Height (mm){' '}
              {placement?.rowHeightMm
                ? `— ${placement.rowHeightMm} mm`
                : '— Auto'}
            </label>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                type="range"
                min={25}
                max={180}
                step={1}
                style={{ flex: 1 }}
                value={placement?.rowHeightMm ?? 55}
                onChange={(e) =>
                  setPlacementRowHeight(
                    pageId,
                    placementId,
                    Number(e.target.value)
                  )
                }
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPlacementRowHeight(pageId, placementId, null)}
              >
                Auto
              </button>
            </div>
          </div>

          {/* Colors & Sizes */}
          {renderOverridePill('productName', 'Product Name Style')}
          <div className="field-grid-2">
            <div className="field-row">
              <label className="field-label">Name Color</label>
              <div className="color-input-row">
                <input
                  type="color"
                  className="color-swatch"
                  value={ds.nameColor}
                  onChange={(e) =>
                    patchDisplay({ nameColor: e.target.value }, 'productName')
                  }
                />
                <input
                  className="input"
                  value={ds.nameColor}
                  onChange={(e) =>
                    patchDisplay({ nameColor: e.target.value }, 'productName')
                  }
                />
              </div>
            </div>
            <div className="field-row">
              <label className="field-label">Name Size (pt)</label>
              <input
                type="number"
                step="0.5"
                min={10}
                max={48}
                className="input"
                value={ds.nameFontSizePt}
                onChange={(e) =>
                  patchDisplay(
                    { nameFontSizePt: Number(e.target.value) || 23 },
                    'productName'
                  )
                }
              />
            </div>
          </div>

          {renderOverridePill('dosageForm', 'Dosage Form Style')}
          <div className="field-grid-2">
            <div className="field-row">
              <label className="field-label">Dosage Color</label>
              <div className="color-input-row">
                <input
                  type="color"
                  className="color-swatch"
                  value={ds.dosageColor}
                  onChange={(e) =>
                    patchDisplay({ dosageColor: e.target.value }, 'dosageForm')
                  }
                />
                <input
                  className="input"
                  value={ds.dosageColor}
                  onChange={(e) =>
                    patchDisplay({ dosageColor: e.target.value }, 'dosageForm')
                  }
                />
              </div>
            </div>
            <div className="field-row">
              <label className="field-label">Dosage Size (pt)</label>
              <input
                type="number"
                step="0.5"
                min={7}
                max={28}
                className="input"
                value={ds.dosageFontSizePt}
                onChange={(e) =>
                  patchDisplay(
                    { dosageFontSizePt: Number(e.target.value) || 11.5 },
                    'dosageForm'
                  )
                }
              />
            </div>
          </div>

          {renderOverridePill('fonts', 'Custom Font Family')}
          <div className="field-grid-2">
            <div className="field-row">
              <label className="field-label">Product Name Font</label>
              <select
                className="select"
                value={ds.nameFontFamily || 'KabelUltraBT'}
                onChange={(e) =>
                  patchDisplay({ nameFontFamily: e.target.value }, 'fonts')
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
              <label className="field-label">Arabic Desc Font</label>
              <select
                className="select"
                value={ds.arabicDescFontFamily || 'AbdoLineBold'}
                onChange={(e) =>
                  patchDisplay(
                    { arabicDescFontFamily: e.target.value },
                    'fonts'
                  )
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

          {/* Element Order & Visibility */}
          <div className="field-row">
            <label className="field-label">Element Order & Visibility</label>
            {ds.elementOrder.map((elKey, idx) => {
              const hidden = ds.hiddenElements.includes(elKey);
              return (
                <div
                  key={elKey}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 6px',
                    background: '#f8fafc',
                    borderRadius: 5,
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <span style={{ fontSize: 12, flex: 1 }}>{elKey}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ height: 22, padding: '0 5px' }}
                    disabled={idx === 0}
                    onClick={() => moveElementOrder(elKey, -1)}
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ height: 22, padding: '0 5px' }}
                    disabled={idx === ds.elementOrder.length - 1}
                    onClick={() => moveElementOrder(elKey, 1)}
                  >
                    <ArrowDown size={11} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ height: 22, padding: '0 5px' }}
                    onClick={() => toggleElementVisible(elKey)}
                  >
                    {hidden ? <EyeOff size={11} /> : <Eye size={11} />}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Move to another page / Remove */}
          {project && project.pages.length > 1 && (
            <div className="field-row">
              <label className="field-label">Move Product to Page</label>
              <select
                className="select"
                value={pageId}
                onChange={(e) =>
                  movePlacementToPage(pageId, placementId, e.target.value)
                }
              >
                {project.pages
                  .filter((pg) => !isCoverPage(pg))
                  .map((pg, idx) => (
                    <option key={pg.id} value={pg.id}>
                      Page {idx + 1}: {pg.name}
                    </option>
                  ))}
              </select>
            </div>
          )}

          <button
            type="button"
            className="btn btn-sm"
            style={{ color: '#dc2626', marginTop: 4 }}
            onClick={() => {
              if (confirm('Remove this product row from this page?')) {
                removePlacement(pageId, placementId);
              }
            }}
          >
            <Trash2 size={12} /> Remove Row from Page
          </button>
        </div>
      )}
    </div>
  );
};
