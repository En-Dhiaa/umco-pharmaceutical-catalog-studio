import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CopyPlus,
  EyeOff,
  GripVertical,
  ImagePlus,
  Lock,
  Maximize2,
  MoreHorizontal,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Unlock,
} from 'lucide-react';
import type {
  CatalogProject,
  ProductOverviewWorkspace,
  WorkspaceCardElementKey,
} from '@shared/types';
import { resolveCssFontFamily } from '../../utils/fontLoader';
import { getEffectiveFullDesign } from '../../utils/fullDesignResolver';
import type {
  WorkspaceCapacityReport,
  WorkspaceDisplayItem,
  WorkspaceRenderedPage,
} from '../../utils/workspaceEngine';
import './ProductOverviewWorkspaceRenderer.css';

export type WorkspaceCardActionType =
  | 'editLayout'
  | 'changeImage'
  | 'resize'
  | 'moveLeft'
  | 'moveRight'
  | 'duplicate'
  | 'exclude'
  | 'remove'
  | 'replace'
  | 'toggleLock'
  | 'resetOverride'
  | 'editOriginalProduct';

export interface ProductOverviewWorkspaceRendererProps {
  project: CatalogProject;
  workspace: ProductOverviewWorkspace;
  pagePlan: WorkspaceRenderedPage;
  capacity: WorkspaceCapacityReport;
  totalPages: number;
  interactive?: boolean;
  isExportMode?: boolean;
  transparentBackground?: boolean;
  selectedProductId?: string | null;
  onSelectProduct?: (instanceKey: string) => void;
  onReorderManualProduct?: (dragKey: string, dropKey: string) => void;
  onCardAction?: (
    action: WorkspaceCardActionType,
    instanceKey: string,
    productId: string
  ) => void;
}

const DEFAULT_ELEMENT_ORDER: WorkspaceCardElementKey[] = [
  'productName',
  'arabicName',
  'dosageForm',
  'ingredients',
  'arabicDescription',
];

export const ProductOverviewWorkspaceRenderer: React.FC<
  ProductOverviewWorkspaceRendererProps
> = ({
  project,
  workspace,
  pagePlan,
  capacity,
  totalPages,
  interactive = false,
  isExportMode = false,
  transparentBackground = false,
  selectedProductId = null,
  onSelectProduct,
  onReorderManualProduct,
  onCardAction,
}) => {
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const d = workspace.design;
  const pgGrid = workspace.planningGrid;
  const fullDesign = getEffectiveFullDesign(project.design);
  const useFullDesign = Boolean(d.syncWithFullDesign && fullDesign.enabled);

  const scale = capacity.appliedScaleFactor || 1;
  const cols = pgGrid.enabled ? Math.max(1, pgGrid.columns) : Math.max(1, d.columns);
  const colGapMm = (pgGrid.enabled ? pgGrid.horizontalGapMm : d.cardGapMm) * scale;
  const rowGapMm = (pgGrid.enabled ? pgGrid.verticalGapMm : d.cardGapMm) * scale;

  const isCompact = workspace.layoutMode === 'compact';

  const resolvedTitleColor = useFullDesign
    ? fullDesign.colors.productNameColor
    : d.titleColor;
  const resolvedDosageColor = useFullDesign
    ? fullDesign.colors.headingColor
    : d.dosageColor;
  const resolvedArabicColor = useFullDesign
    ? fullDesign.colors.arabicTextColor
    : d.arabicDescColor || d.textColor;
  const resolvedIngColor = useFullDesign
    ? fullDesign.colors.ingredientColor
    : d.ingredientColor || d.textColor;

  const unifiedFont = useFullDesign
    ? (fullDesign.fonts.unifiedFontFamily || '').trim()
    : '';
  const enTitleFont = resolveCssFontFamily(
    unifiedFont ||
      d.englishFontFamily ||
      (useFullDesign
        ? fullDesign.fonts.englishGlobalFont
        : project.design.typography.englishHeadingFont),
    "'Arial Black', sans-serif"
  );
  const enBodyFont = resolveCssFontFamily(
    unifiedFont ||
      d.englishFontFamily ||
      (useFullDesign
        ? fullDesign.fonts.englishGlobalFont
        : project.design.typography.englishBodyFont),
    "'Cairo', sans-serif"
  );
  const arFont = resolveCssFontFamily(
    unifiedFont ||
      d.arabicFontFamily ||
      (useFullDesign
        ? fullDesign.fonts.arabicGlobalFont
        : project.design.typography.arabicBodyFont),
    "'Cairo', sans-serif"
  );
  const arHeadingFont = resolveCssFontFamily(
    unifiedFont ||
      d.arabicFontFamily ||
      (useFullDesign
        ? fullDesign.fonts.arabicGlobalFont
        : project.design.typography.arabicHeadingFont),
    "'Cairo', sans-serif"
  );

  // Per-page background override when set independently
  const pageBgOverride = workspace.pageBackgrounds?.[String(pagePlan.pageIndex)];
  const activeBgMode = pageBgOverride?.backgroundMode ?? d.backgroundMode;
  const activeBgColor = pageBgOverride?.backgroundColor ?? d.backgroundColor;
  const activeBgImage = pageBgOverride?.backgroundImageUrl ?? d.backgroundImageUrl;
  const activeBgFit = pageBgOverride?.backgroundFit ?? d.backgroundFit;
  const activeBgOpacity = pageBgOverride?.backgroundOpacity ?? d.backgroundOpacity;

  const isTransparent = transparentBackground || activeBgMode === 'transparent';
  const showPlanningOverlay =
    pgGrid.enabled &&
    pgGrid.showGuideLinesInEditor &&
    !(isExportMode && pgGrid.hideGuidesOnExport);

  const cardShadow =
    d.shadow === 'medium'
      ? '0 2px 8px rgba(15, 23, 42, 0.12)'
      : d.shadow === 'subtle'
        ? '0 1px 3px rgba(15, 23, 42, 0.06)'
        : 'none';

  const imgBoxShadow =
    d.imageBoxShadow === 'medium'
      ? '0 2px 6px rgba(15, 23, 42, 0.14)'
      : d.imageBoxShadow === 'subtle'
        ? '0 1px 3px rgba(15, 23, 42, 0.08)'
        : 'none';

  const planningSlotTotal = useMemo(() => {
    if (!pgGrid.enabled) return 0;
    return Math.max(1, pgGrid.columns * pgGrid.rows);
  }, [pgGrid.enabled, pgGrid.columns, pgGrid.rows]);

  const baseElementOrder =
    d.elementOrder && d.elementOrder.length > 0
      ? d.elementOrder
      : DEFAULT_ELEMENT_ORDER;

  const renderProductCard = (item: WorkspaceDisplayItem) => {
    const prod = item.product;
    const key = item.instanceKey;
    const rawOv = workspace.cardOverrides?.[key] || workspace.cardOverrides?.[prod.id];
    const hasCustomOverride = Boolean(rawOv && rawOv.customOverrideEnabled !== false);
    const ov = hasCustomOverride ? rawOv : undefined;

    const span = rawOv?.widthSpan ? Math.min(cols, Math.max(1, rawOv.widthSpan)) : 1;
    const isLocked = Boolean(rawOv?.locked);
    const isSelected = interactive && selectedProductId === key;
    const isDragOver = interactive && dragOverKey === key;
    const isMenuOpen = interactive && openMenuKey === key;

    // Never change DB product image: prefer Workspace card overrideImageUrl if assigned
    const imgUrl = rawOv?.overrideImageUrl || prod.productImages[0]?.url;

    const cardImgPos =
      ov?.imagePosition ??
      (workspace.layoutMode === 'image-details' && d.imagePosition === 'top'
        ? 'side-by-side'
        : d.imagePosition);
    const isHorizontal =
      cardImgPos === 'left' ||
      cardImgPos === 'right' ||
      cardImgPos === 'side-by-side';

    const cardOrientationClass =
      cardImgPos === 'right'
        ? 'horizontal-right'
        : isHorizontal
          ? 'horizontal-left'
          : cardImgPos === 'bottom'
            ? 'vertical-bottom'
            : '';

    const namePt = Math.max(
      5.2,
      (ov?.productNamePt ?? d.productNamePt) * (isCompact ? 0.9 : 1) * scale
    );
    const arNamePt = Math.max(
      5,
      (ov?.arabicNamePt ?? d.arabicNamePt) * (isCompact ? 0.9 : 1) * scale
    );
    const formPt = Math.max(
      4.8,
      (ov?.dosageFormPt ?? d.dosageFormPt) * (isCompact ? 0.9 : 1) * scale
    );
    const ingPt = Math.max(
      4.6,
      (ov?.ingredientsPt ?? d.ingredientsPt) * (isCompact ? 0.88 : 1) * scale
    );
    const qtyPt = Math.max(
      4.6,
      (ov?.ingredientQtyPt ?? d.ingredientQtyPt ?? d.ingredientsPt) *
        (isCompact ? 0.88 : 1) *
        scale
    );
    const descPt = Math.max(
      5,
      (ov?.arabicDescPt ?? d.arabicDescPt) * (isCompact ? 0.9 : 1) * scale
    );

    const cardImgHeightMm = Math.max(
      8,
      (ov?.imageHeightMm ??
        (isCompact ? Math.min(14, d.imageHeightMm) : d.imageHeightMm)) * scale
    );
    const cardImgWidthMm = ov?.imageWidthMm ?? d.imageWidthMm ?? null;
    const cardDetailsPct = ov?.detailsWidthPct ?? d.detailsWidthPct ?? 62;
    const cardImgFit = ov?.imageFit ?? d.imageFit ?? 'contain';
    const cardImgPadMm = ov?.imagePaddingMm ?? d.imagePaddingMm ?? 0.8;
    const cardImgBg = ov?.imageBoxBackgroundColor ?? d.imageBoxBackgroundColor ?? 'transparent';
    const cardAlign = ov?.textAlign ?? d.textAlign;

    const cardTitleColor = ov?.titleColor || resolvedTitleColor;
    const cardDosageColor = ov?.dosageColor || resolvedDosageColor;
    const cardIngColor = ov?.ingredientColor || resolvedIngColor;
    const cardArabicColor = ov?.arabicDescColor || resolvedArabicColor;
    const cardBgColor = ov?.cardBackgroundColor || d.cardBackgroundColor;
    const cardBorderColor = isDragOver
      ? '#2563eb'
      : ov?.cardBorderColor || d.cardBorderColor;

    const cardElementOrder =
      ov?.elementOrder && ov.elementOrder.length > 0
        ? ov.elementOrder
        : baseElementOrder;

    const lineHeight = d.lineHeight ?? 1.3;
    const paraGapMm = d.paragraphSpacingMm ?? 0.5;
    const enDir = d.englishDirection ?? 'ltr';
    const arDir = d.arabicDirection ?? 'rtl';

    const horizontalImgWidthStyle = cardImgWidthMm
      ? `${cardImgWidthMm}mm`
      : `${Math.max(22, 100 - cardDetailsPct)}%`;

    const cardHiddenElements = new Set(ov?.hiddenElements || []);

    const renderElement = (elKey: WorkspaceCardElementKey) => {
      if (cardHiddenElements.has(elKey)) return null;
      switch (elKey) {
        case 'productName':
          if (!d.showProductName) return null;
          return (
            <h4
              key="el-name"
              className="workspace-card-name-en"
              dir={enDir}
              style={{
                fontFamily: enTitleFont,
                fontSize: `${namePt}pt`,
                fontWeight: d.productNameWeight || '900',
                color: cardTitleColor,
                lineHeight: Math.min(lineHeight, 1.25),
              }}
            >
              {prod.productName}
            </h4>
          );
        case 'arabicName':
          if (!d.showArabicName || !prod.productNameArabic.trim()) return null;
          return (
            <p
              key="el-arname"
              className="workspace-card-name-ar"
              dir={arDir}
              style={{
                fontFamily: arFont,
                fontSize: `${arNamePt}pt`,
                fontWeight: d.arabicNameWeight || '700',
                color: cardArabicColor,
              }}
            >
              {prod.productNameArabic}
            </p>
          );
        case 'dosageForm':
          if (!d.showDosageForm || !prod.dosageForm.trim()) return null;
          return (
            <span
              key="el-form"
              className="workspace-card-form-pill"
              dir={enDir}
              style={{
                fontFamily: enBodyFont,
                fontSize: `${formPt}pt`,
                fontWeight: d.dosageFormWeight || '800',
                color: cardDosageColor,
                backgroundColor: `${d.accentColor}14`,
                alignSelf:
                  cardAlign === 'left'
                    ? 'flex-start'
                    : cardAlign === 'right'
                      ? 'flex-end'
                      : 'center',
              }}
            >
              {prod.dosageForm}
            </span>
          );
        case 'ingredients':
          if (!d.showIngredients || prod.activeIngredients.length === 0) return null;
          return (
            <div
              key="el-ing"
              className="workspace-card-ingredients"
              dir={enDir}
              style={{
                fontFamily: enBodyFont,
                fontSize: `${ingPt}pt`,
                fontWeight: d.ingredientsWeight || '700',
                color: cardIngColor,
                lineHeight,
              }}
            >
              {prod.activeIngredients.map((ing) => {
                const hasQty = Boolean(ing.amount.trim() || ing.unit.trim());
                return (
                  <div key={ing.id} className="workspace-card-ing-row">
                    <span className="workspace-card-ing-name">{ing.name}</span>
                    {hasQty && <span className="workspace-card-ing-leader" />}
                    {hasQty && (
                      <span
                        className="workspace-card-ing-qty"
                        style={{ fontSize: `${qtyPt}pt` }}
                      >
                        {ing.amount}
                        {ing.unit
                          ? ing.unit === '%'
                            ? '%'
                            : ` ${ing.unit}`
                          : ''}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          );
        case 'arabicDescription':
          if (!d.showArabicDescription || !prod.arabicDescription.trim()) return null;
          return (
            <p
              key="el-ardesc"
              className="workspace-card-desc-ar"
              dir={arDir}
              style={{
                fontFamily: arFont,
                fontSize: `${descPt}pt`,
                fontWeight: d.arabicDescWeight || '700',
                color: cardArabicColor,
                lineHeight,
                textAlign: cardAlign === 'left' ? 'right' : cardAlign,
              }}
            >
              {prod.arabicDescription}
            </p>
          );
        default:
          return null;
      }
    };

    return (
      <article
        key={key}
        data-testid={`workspace-card-${key}`}
        data-product-id={prod.id}
        className={`workspace-product-card ${cardOrientationClass} ${
          interactive ? 'interactive' : ''
        } ${isSelected ? 'selected' : ''} ${isMenuOpen ? 'menu-open' : ''}`}
        draggable={interactive && !isLocked}
        onDragStart={(e) => {
          if (!interactive || isLocked) return;
          e.dataTransfer.setData('application/umco-ws-prod', key);
        }}
        onDragOver={(e) => {
          if (!interactive || isLocked || !onReorderManualProduct) return;
          if (e.dataTransfer.types.includes('application/umco-ws-prod')) {
            e.preventDefault();
            setDragOverKey(key);
          }
        }}
        onDragLeave={() => setDragOverKey(null)}
        onDrop={(e) => {
          setDragOverKey(null);
          if (!interactive || isLocked || !onReorderManualProduct) return;
          const draggedKey = e.dataTransfer.getData('application/umco-ws-prod');
          if (draggedKey && draggedKey !== key) {
            e.preventDefault();
            onReorderManualProduct(draggedKey, key);
          }
        }}
        onClick={(e) => {
          if (!interactive || !onSelectProduct) return;
          e.stopPropagation();
          setOpenMenuKey(null);
          onSelectProduct(key);
        }}
        style={{
          gridColumn: span > 1 ? `span ${span}` : undefined,
          backgroundColor: cardBgColor,
          border: `${d.borderWidthPx}px solid ${cardBorderColor}`,
          borderRadius: `${d.borderRadiusMm}mm`,
          padding: `${
            pgGrid.enabled ? pgGrid.innerPaddingMm : d.cardPaddingMm * scale
          }mm`,
          gap: `${d.imageDetailsGapMm * scale}mm`,
          minHeight: rawOv?.heightMm
            ? `${rawOv.heightMm}mm`
            : pgGrid.enabled && pgGrid.cellHeightMm
              ? `${pgGrid.cellHeightMm}mm`
              : d.cardMinHeightMm
                ? `${d.cardMinHeightMm}mm`
                : undefined,
          boxShadow: cardShadow,
          alignSelf: pgGrid.enabled ? pgGrid.cellAlign : 'stretch',
        }}
      >
        {/* Editor-only status mini pills */}
        {interactive && !isExportMode && (item.isDuplicate || isLocked || hasCustomOverride) && (
          <div className="ws-card-status-badges">
            {item.isDuplicate && <span className="ws-card-mini-pill">COPY</span>}
            {isLocked && <span className="ws-card-mini-pill">LOCKED</span>}
            {hasCustomOverride && <span className="ws-card-mini-pill">CUSTOM</span>}
          </div>
        )}

        {/* Editor-only Floating Action Bar — reveals on Hover or Selection */}
        {interactive && !isExportMode && (
          <div
            className="workspace-card-actions"
            data-testid={`card-actions-${key}`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="ws-card-act-btn"
              title="Edit Product Layout"
              data-testid={`card-act-layout-${key}`}
              onClick={() => onCardAction?.('editLayout', key, prod.id)}
            >
              <SlidersHorizontal size={12} />
            </button>
            <button
              type="button"
              className="ws-card-act-btn"
              title="Change Image (Workspace Only)"
              data-testid={`card-act-image-${key}`}
              onClick={() => onCardAction?.('changeImage', key, prod.id)}
            >
              <ImagePlus size={12} />
            </button>
            <button
              type="button"
              className="ws-card-act-btn"
              title="Resize Card / Image"
              data-testid={`card-act-resize-${key}`}
              onClick={() => onCardAction?.('resize', key, prod.id)}
            >
              <Maximize2 size={12} />
            </button>
            <button
              type="button"
              className="ws-card-act-btn"
              title={isLocked ? 'Position Locked' : 'Drag Card or Click to Move Forward'}
              data-testid={`card-act-move-${key}`}
              onClick={() => onCardAction?.('moveLeft', key, prod.id)}
            >
              <GripVertical size={12} />
            </button>
            <button
              type="button"
              className="ws-card-act-btn"
              title="Duplicate Display Card (No DB Copy)"
              data-testid={`card-act-duplicate-${key}`}
              onClick={() => onCardAction?.('duplicate', key, prod.id)}
            >
              <CopyPlus size={12} />
            </button>
            <button
              type="button"
              className="ws-card-act-btn"
              title="Replace Product"
              data-testid={`card-act-replace-${key}`}
              onClick={() => onCardAction?.('replace', key, prod.id)}
            >
              <ArrowLeftRight size={12} />
            </button>
            <button
              type="button"
              className="ws-card-act-btn danger"
              title="Exclude from This Workspace Only"
              data-testid={`card-act-exclude-${key}`}
              onClick={() => onCardAction?.('exclude', key, prod.id)}
            >
              <EyeOff size={12} />
            </button>
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="ws-card-act-btn"
                title="More Actions"
                data-testid={`card-act-more-${key}`}
                onClick={() => setOpenMenuKey(isMenuOpen ? null : key)}
              >
                <MoreHorizontal size={12} />
              </button>
              {isMenuOpen && (
                <div className="ws-card-more-popover">
                  <button
                    type="button"
                    className="ws-card-more-item"
                    onClick={() => {
                      setOpenMenuKey(null);
                      onCardAction?.('toggleLock', key, prod.id);
                    }}
                  >
                    {isLocked ? <Unlock size={12} /> : <Lock size={12} />}
                    {isLocked ? 'Unlock Position' : 'Lock Position'}
                  </button>
                  <button
                    type="button"
                    className="ws-card-more-item"
                    onClick={() => {
                      setOpenMenuKey(null);
                      onCardAction?.('moveRight', key, prod.id);
                    }}
                  >
                    <GripVertical size={12} /> Move Later →
                  </button>
                  <button
                    type="button"
                    className="ws-card-more-item"
                    onClick={() => {
                      setOpenMenuKey(null);
                      onCardAction?.('editOriginalProduct', key, prod.id);
                    }}
                  >
                    <SlidersHorizontal size={12} /> Edit Source Product
                  </button>
                  {hasCustomOverride && (
                    <button
                      type="button"
                      className="ws-card-more-item"
                      onClick={() => {
                        setOpenMenuKey(null);
                        onCardAction?.('resetOverride', key, prod.id);
                      }}
                    >
                      <RotateCcw size={12} /> Clear Custom Override
                    </button>
                  )}
                  <button
                    type="button"
                    className="ws-card-more-item warn"
                    data-testid={`card-more-remove-${key}`}
                    onClick={() => {
                      setOpenMenuKey(null);
                      onCardAction?.('remove', key, prod.id);
                    }}
                  >
                    <Trash2 size={12} /> Remove from Page
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 1. Original (or Workspace-overridden) Package Image */}
        <div
          className="workspace-card-image-box"
          style={{
            ...(isHorizontal
              ? {
                  width: horizontalImgWidthStyle,
                  height: `${cardImgHeightMm}mm`,
                }
              : {
                  width: cardImgWidthMm ? `${cardImgWidthMm}mm` : '100%',
                  height: `${cardImgHeightMm}mm`,
                  alignSelf: 'center',
                }),
            padding: `${cardImgPadMm}mm`,
            backgroundColor: cardImgBg,
            border:
              (d.imageBoxBorderWidthPx ?? 0) > 0
                ? `${d.imageBoxBorderWidthPx}px solid ${d.imageBoxBorderColor || '#e2e8f0'}`
                : undefined,
            borderRadius: `${d.imageBoxBorderRadiusMm ?? 1.5}mm`,
            boxShadow: imgBoxShadow,
            justifyContent:
              d.imageAlign === 'start'
                ? 'flex-start'
                : d.imageAlign === 'end'
                  ? 'flex-end'
                  : 'center',
          }}
        >
          {imgUrl ? (
            <img
              src={imgUrl}
              alt={prod.productName}
              style={{
                objectFit: cardImgFit,
                objectPosition: 'center center',
              }}
            />
          ) : (
            <span style={{ fontSize: '6pt', color: '#94a3b8' }}>No Image</span>
          )}
        </div>

        {/* 2..7 Product Details ONLY — NEVER render product.alternatives in Workspace! */}
        <div
          className="workspace-card-details"
          style={{
            textAlign: cardAlign,
            gap: `${paraGapMm}mm`,
            justifyContent: isHorizontal ? 'center' : 'flex-start',
          }}
        >
          {cardElementOrder.map((elKey) => renderElement(elKey))}
          {(() => {
            const printFields = (project.customFieldDefinitions || [])
              .filter((f) => f.visible && f.showInCatalogPrint)
              .sort((a, b) => a.order - b.order)
              .map((f) => {
                const raw = prod.customFields?.[f.key];
                if (raw === undefined || raw === '' || raw === false) return null;
                const display =
                  f.type === 'boolean'
                    ? 'Yes'
                    : f.type === 'currency'
                      ? `${f.currencySymbol || '$'}${raw}`
                      : String(raw);
                return { id: f.id, label: f.label, display };
              })
              .filter((x): x is { id: string; label: string; display: string } => x !== null);
            if (printFields.length === 0) return null;
            return (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '1mm',
                  marginTop: '0.6mm',
                  justifyContent:
                    cardAlign === 'left'
                      ? 'flex-start'
                      : cardAlign === 'right'
                        ? 'flex-end'
                        : 'center',
                  fontSize: `${Math.max(5.5, ingPt * 0.9)}pt`,
                  color: '#334155',
                }}
              >
                {printFields.map((pf) => (
                  <span
                    key={pf.id}
                    style={{
                      background: '#f8fafc',
                      border: '0.5px solid #cbd5e1',
                      borderRadius: '1mm',
                      padding: '0.2mm 1.2mm',
                    }}
                  >
                    <strong>{pf.label}:</strong> {pf.display}
                  </span>
                ))}
              </div>
            );
          })()}
        </div>
      </article>
    );
  };

  return (
    <div
      className={`workspace-print-page ${isTransparent ? 'transparent-bg' : ''}`}
      data-testid="workspace-print-page"
      data-workspace-id={workspace.id}
      data-page-size={workspace.pageSize}
      data-orientation={workspace.orientation}
      data-page-number={String(pagePlan.pageIndex + 1)}
      style={{
        width: `${capacity.pageWidthMm}mm`,
        height: `${capacity.pageHeightMm}mm`,
        backgroundColor: isTransparent ? 'transparent' : activeBgColor,
        padding: `${d.marginsMm.top}mm ${d.marginsMm.right}mm ${d.marginsMm.bottom}mm ${d.marginsMm.left}mm`,
      }}
      onClick={() => {
        if (interactive) {
          setOpenMenuKey(null);
          onSelectProduct?.('');
        }
      }}
    >
      {/* Background Image */}
      {!isTransparent && activeBgMode === 'image' && activeBgImage && (
        <div className="workspace-bg-layer">
          <img
            src={activeBgImage}
            alt="Workspace background"
            style={{
              objectFit: activeBgFit,
              opacity: activeBgOpacity,
            }}
          />
        </div>
      )}

      <div className="workspace-inner-sheet">
        {/* Header */}
        {d.showHeader && (
          <header
            className="workspace-header"
            style={{
              borderBottomColor: d.accentColor,
              flexDirection:
                d.logoPosition === 'right'
                  ? 'row-reverse'
                  : d.logoPosition === 'top'
                    ? 'column'
                    : 'row',
            }}
          >
            {d.showLogo &&
              (d.logoUrl ? (
                <img
                  src={d.logoUrl}
                  alt="Logo"
                  style={{
                    height: `${d.logoHeightMm}mm`,
                    width: 'auto',
                    objectFit: 'contain',
                  }}
                />
              ) : (
                <div
                  style={{
                    backgroundColor: d.accentColor,
                    color: '#fff',
                    padding: '1.5mm 3.5mm',
                    borderRadius: '2mm',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    lineHeight: 1.1,
                    flexShrink: 0,
                  }}
                >
                  <span style={{ fontSize: '9pt', fontWeight: 800 }}>يمكو فارم</span>
                  <span style={{ fontSize: '6.5pt', fontWeight: 800 }}>
                    UMCO PHARM
                  </span>
                </div>
              ))}

            <div className="workspace-header-titles">
              <h1
                className="workspace-header-title"
                style={{
                  fontFamily: arHeadingFont,
                  color: d.titleColor,
                  fontSize: `${workspace.pageSize === 'A3' ? 18 : 14.5}pt`,
                }}
              >
                {d.headerTitle || workspace.name}
              </h1>
              {d.headerSubtitle.trim() && (
                <p
                  className="workspace-header-subtitle"
                  style={{
                    fontFamily: enBodyFont,
                    color: d.textColor,
                    fontSize: `${workspace.pageSize === 'A3' ? 9.5 : 8}pt`,
                  }}
                >
                  {d.headerSubtitle}
                </p>
              )}
            </div>
          </header>
        )}

        {/* Main Free Layout Canvas */}
        <div
          className="workspace-sections-stack"
          style={{ gap: `${Math.max(0.8, 2.2 * scale)}mm` }}
        >
          {pagePlan.sections.length === 0 ? (
            <div
              style={{
                flex: 1,
                border: '2px dashed #cbd5e1',
                borderRadius: '4mm',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748b',
                fontSize: '11pt',
              }}
            >
              No active products in this Workspace. Open Manage → Add / Select Products or restore from Excluded Products.
            </div>
          ) : (
            pagePlan.sections.map((section) => {
              const itemsToRender =
                section.items && section.items.length > 0
                  ? section.items
                  : section.products.map((p) => ({
                      instanceKey: p.id,
                      product: p,
                      isDuplicate: false,
                    }));

              return (
                <div
                  key={section.key}
                  className="workspace-section-block"
                  style={{ gap: `${Math.max(0.5, 1.2 * scale)}mm` }}
                >
                  {section.title && (
                    <div
                      className="workspace-section-banner"
                      style={{
                        backgroundColor: `${d.accentColor}15`,
                        color: d.titleColor,
                        borderLeft: `3px solid ${d.accentColor}`,
                        fontSize: `${Math.max(6, 8.5 * scale)}pt`,
                        padding: `${Math.max(0.4, 0.9 * scale)}mm ${Math.max(1.5, 2.8 * scale)}mm`,
                      }}
                    >
                      <span>{section.title}</span>
                    </div>
                  )}

                  <div
                    className={`workspace-cards-grid ${
                      showPlanningOverlay ? 'with-planning-guides' : ''
                    }`}
                    style={{
                      gridTemplateColumns:
                        pgGrid.enabled && pgGrid.cellWidthMm
                          ? `repeat(${cols}, ${pgGrid.cellWidthMm}mm)`
                          : `repeat(${cols}, minmax(0, 1fr))`,
                      columnGap: `${colGapMm}mm`,
                      rowGap: `${rowGapMm}mm`,
                    }}
                  >
                    {showPlanningOverlay && (
                      <div
                        className="workspace-planning-overlay"
                        data-testid="workspace-planning-grid-overlay"
                        style={{
                          gridTemplateColumns:
                            pgGrid.cellWidthMm
                              ? `repeat(${cols}, ${pgGrid.cellWidthMm}mm)`
                              : `repeat(${cols}, minmax(0, 1fr))`,
                          columnGap: `${colGapMm}mm`,
                          rowGap: `${rowGapMm}mm`,
                        }}
                      >
                        {Array.from({ length: planningSlotTotal }).map((_, i) => (
                          <div
                            key={i}
                            className="workspace-planning-slot-guide"
                            style={
                              pgGrid.cellHeightMm
                                ? { minHeight: `${pgGrid.cellHeightMm}mm` }
                                : undefined
                            }
                          />
                        ))}
                      </div>
                    )}

                    {itemsToRender.map((it) => renderProductCard(it))}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {d.showFooter && (
          <footer
            className="workspace-footer"
            style={{ borderTopColor: d.accentColor }}
          >
            <span>{d.footerText}</span>
            <span>
              {workspace.name} • {workspace.pageSize}{' '}
              {workspace.orientation.toUpperCase()} • Page{' '}
              {String(pagePlan.pageIndex + 1).padStart(2, '0')} /{' '}
              {String(totalPages).padStart(2, '0')}
            </span>
          </footer>
        )}
      </div>
    </div>
  );
};
