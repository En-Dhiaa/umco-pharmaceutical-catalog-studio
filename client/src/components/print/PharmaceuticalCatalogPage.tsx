import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Globe,
  Mail,
  MapPin,
  Phone,
  Smartphone,
} from 'lucide-react';
import type {
  CatalogPage,
  CatalogProject,
  ElementKey,
  FooterContactItem,
  PageDesignSettings,
  Product,
} from '@shared/types';
import {
  analyzePageLayout,
  computePageDisplayNumber,
  getEffectivePageDesign,
} from '../../utils/layoutEngine';
import { resolveCssFontFamily } from '../../utils/fontLoader';
import './PharmaceuticalCatalogPage.css';

export type SelectionTarget =
  | { type: 'page' }
  | { type: 'header' }
  | { type: 'columnHeadings' }
  | { type: 'footer' }
  | { type: 'pageBadge' }
  | {
      type: 'product';
      placementId: string;
      productId: string;
      subTarget?:
        | 'row'
        | 'image'
        | 'productName'
        | 'dosageForm'
        | 'ingredients'
        | 'arabicDescription'
        | 'alternatives';
    };

export interface PharmaceuticalCatalogPageProps {
  project: CatalogProject;
  page: CatalogPage;
  pageIndex: number;
  interactive?: boolean;
  selectedTarget?: SelectionTarget | null;
  transparentBackground?: boolean;
  onSelect?: (target: SelectionTarget) => void;
  onInlineUpdateHeader?: (arabicTitle: string) => void;
  onInlineUpdateProductField?: (
    productId: string,
    field: 'productName' | 'dosageForm' | 'arabicDescription',
    value: string
  ) => void;
  onCellOverflowDetected?: (placementIds: string[]) => void;
}

function renderContactIcon(
  icon: FooterContactItem['icon'],
  color: string,
  sizePx: number
) {
  const props = { size: sizePx, color, strokeWidth: 2.1 };
  switch (icon) {
    case 'mail':
      return <Mail {...props} />;
    case 'building':
      return <Building2 {...props} />;
    case 'pin':
      return <MapPin {...props} />;
    case 'phone':
      return <Phone {...props} />;
    case 'smartphone':
      return <Smartphone {...props} />;
    case 'globe':
    default:
      return <Globe {...props} />;
  }
}

export const PharmaceuticalCatalogPage: React.FC<
  PharmaceuticalCatalogPageProps
> = ({
  project,
  page,
  pageIndex,
  interactive = false,
  selectedTarget = null,
  transparentBackground = false,
  onSelect,
  onInlineUpdateHeader,
  onInlineUpdateProductField,
  onCellOverflowDetected,
}) => {
  const design: PageDesignSettings = useMemo(
    () => getEffectivePageDesign(project.design, page),
    [project.design, page]
  );

  const productMap = useMemo(
    () => new Map(project.products.map((p) => [p.id, p])),
    [project.products]
  );

  const layoutAnalysis = useMemo(
    () => analyzePageLayout(project, page),
    [project, page]
  );

  const pageNumberText = useMemo(
    () => computePageDisplayNumber(page, pageIndex, design),
    [page, pageIndex, design]
  );

  const detailsCellRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const altCellRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [overflowingCells, setOverflowingCells] = useState<Set<string>>(
    () => new Set()
  );
  const [inlineEditKey, setInlineEditKey] = useState<string | null>(null);

  // Detect cell content overflow inside fixed-height CSS Grid cells without altering table geometry
  useLayoutEffect(() => {
    const checkOverflow = () => {
      const nextOverflow = new Set<string>();

      for (const placement of page.placements) {
        const detEl = detailsCellRefs.current[placement.placementId];
        const altEl = altCellRefs.current[placement.placementId];
        if (
          (detEl && detEl.scrollHeight > detEl.clientHeight + 2) ||
          (altEl && altEl.scrollHeight > altEl.clientHeight + 2)
        ) {
          nextOverflow.add(placement.placementId);
        }
      }

      setOverflowingCells((prev) => {
        if (
          prev.size === nextOverflow.size &&
          Array.from(prev).every((v) => nextOverflow.has(v))
        ) {
          return prev;
        }
        if (onCellOverflowDetected) {
          onCellOverflowDetected(Array.from(nextOverflow));
        }
        return nextOverflow;
      });
    };

    checkOverflow();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(checkOverflow);
    for (const placement of page.placements) {
      const detEl = detailsCellRefs.current[placement.placementId];
      const altEl = altCellRefs.current[placement.placementId];
      if (detEl) observer.observe(detEl);
      if (altEl) observer.observe(altEl);
    }
    return () => observer.disconnect();
  }, [page.placements, project.products, design, onCellOverflowDetected]);

  const isTransparent =
    transparentBackground || design.background.mode === 'transparent';

  const packagePct = design.columns.packageWidthPct;
  const detailsPct = design.columns.detailsWidthPct;
  const altPct = design.columns.alternativeWidthPct;

  const gridTemplateRows = useMemo(() => {
    if (page.placements.length === 0) return 'minmax(0, 1fr)';
    if (design.rowMode === 'equal') {
      const hasManualOverrides = page.placements.some(
        (pl) => pl.rowHeightMm !== null && pl.rowHeightMm > 0
      );
      if (!hasManualOverrides) {
        return `repeat(${page.placements.length}, minmax(0, 1fr))`;
      }
      return page.placements
        .map((pl) =>
          pl.rowHeightMm && pl.rowHeightMm > 0
            ? `${pl.rowHeightMm}mm`
            : 'minmax(0, 1fr)'
        )
        .join(' ');
    }
    // Variable / auto mode still uses deterministic tracks bounded inside the grid
    return page.placements
      .map((pl, idx) => {
        if (pl.rowHeightMm && pl.rowHeightMm > 0) return `${pl.rowHeightMm}mm`;
        const est = layoutAnalysis.rows[idx]?.estimatedMinHeightMm ?? 45;
        return `minmax(0, ${est}fr)`;
      })
      .join(' ');
  }, [page.placements, design.rowMode, layoutAnalysis.rows]);

  const pillBackdropColor =
    !isTransparent && design.background.mode === 'solid'
      ? design.background.color
      : '#ffffff';

  const isSelected = (
    type: SelectionTarget['type'],
    placementId?: string,
    subTarget?: string
  ) => {
    if (!interactive || !selectedTarget) return false;
    if (selectedTarget.type !== type) return false;
    if (type === 'product' && selectedTarget.type === 'product') {
      if (selectedTarget.placementId !== placementId) return false;
      if (subTarget) return selectedTarget.subTarget === subTarget;
      return true;
    }
    return true;
  };

  const renderDetailsElement = (
    elKey: ElementKey,
    product: Product,
    placementId: string
  ) => {
    const ds = product.displaySettings;
    if (ds.hiddenElements.includes(elKey)) return null;

    if (elKey === 'productName') {
      const displayText = ds.uppercaseName
        ? product.productName.toUpperCase()
        : product.productName;
      const editKey = `name-${placementId}`;
      return (
        <div
          key={elKey}
          className={
            interactive
              ? `catalog-editor-selectable ${isSelected('product', placementId, 'productName') ? 'catalog-editor-selected' : ''}`
              : ''
          }
          onClick={(e) => {
            if (!interactive || !onSelect) return;
            e.stopPropagation();
            onSelect({
              type: 'product',
              placementId,
              productId: product.id,
              subTarget: 'productName',
            });
          }}
          onDoubleClick={(e) => {
            if (!interactive || !onInlineUpdateProductField) return;
            e.stopPropagation();
            setInlineEditKey(editKey);
          }}
        >
          {inlineEditKey === editKey ? (
            <input
              autoFocus
              defaultValue={product.productName}
              style={{
                width: '100%',
                fontFamily: resolveCssFontFamily(
                  ds.nameFontFamily || design.typography.englishHeadingFont,
                  "'Arial Black', sans-serif"
                ),
                fontSize: `${ds.nameFontSizePt}pt`,
                color: ds.nameColor,
                textAlign: ds.nameAlign,
                border: '1px solid #d9242b',
                borderRadius: 3,
                padding: '0 2px',
              }}
              onBlur={(ev) => {
                onInlineUpdateProductField?.(
                  product.id,
                  'productName',
                  ev.target.value
                );
                setInlineEditKey(null);
              }}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') {
                  onInlineUpdateProductField?.(
                    product.id,
                    'productName',
                    (ev.target as HTMLInputElement).value
                  );
                  setInlineEditKey(null);
                } else if (ev.key === 'Escape') {
                  setInlineEditKey(null);
                }
              }}
            />
          ) : (
            <h3
              className="catalog-prod-name"
              style={{
                fontFamily: resolveCssFontFamily(
                  ds.nameFontFamily || design.typography.englishHeadingFont,
                  "'Arial Black', sans-serif"
                ),
                fontSize: `${ds.nameFontSizePt}pt`,
                color: ds.nameColor,
                textAlign: ds.nameAlign,
              }}
            >
              {displayText || 'UNTITLED PRODUCT'}
            </h3>
          )}
          {ds.showArabicName && product.productNameArabic.trim() && (
            <p
              className="catalog-prod-name-ar"
              style={{
                fontFamily: resolveCssFontFamily(
                  ds.arabicDescFontFamily || design.typography.arabicBodyFont,
                  "'Cairo', sans-serif"
                ),
                fontSize: `${ds.arabicNameFontSizePt}pt`,
                color: ds.arabicNameColor,
                textAlign: ds.nameAlign === 'left' ? 'right' : ds.nameAlign,
              }}
            >
              {product.productNameArabic}
            </p>
          )}
        </div>
      );
    }

    if (elKey === 'dosageForm') {
      if (!ds.showDosageForm || !product.dosageForm.trim()) return null;
      const editKey = `dosage-${placementId}`;
      return (
        <div
          key={elKey}
          className={
            interactive
              ? `catalog-editor-selectable ${isSelected('product', placementId, 'dosageForm') ? 'catalog-editor-selected' : ''}`
              : ''
          }
          style={{ marginBottom: `${ds.dosageMarginBottomMm}mm` }}
          onClick={(e) => {
            if (!interactive || !onSelect) return;
            e.stopPropagation();
            onSelect({
              type: 'product',
              placementId,
              productId: product.id,
              subTarget: 'dosageForm',
            });
          }}
          onDoubleClick={(e) => {
            if (!interactive || !onInlineUpdateProductField) return;
            e.stopPropagation();
            setInlineEditKey(editKey);
          }}
        >
          {inlineEditKey === editKey ? (
            <input
              autoFocus
              defaultValue={product.dosageForm}
              style={{
                width: '100%',
                fontFamily: resolveCssFontFamily(
                  design.typography.englishHeadingFont,
                  "'Arial Black', sans-serif"
                ),
                fontSize: `${ds.dosageFontSizePt}pt`,
                fontWeight: ds.dosageFontWeight,
                color: ds.dosageColor,
                border: '1px solid #d9242b',
                borderRadius: 3,
              }}
              onBlur={(ev) => {
                onInlineUpdateProductField?.(
                  product.id,
                  'dosageForm',
                  ev.target.value
                );
                setInlineEditKey(null);
              }}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') {
                  onInlineUpdateProductField?.(
                    product.id,
                    'dosageForm',
                    (ev.target as HTMLInputElement).value
                  );
                  setInlineEditKey(null);
                } else if (ev.key === 'Escape') {
                  setInlineEditKey(null);
                }
              }}
            />
          ) : (
            <div
              className="catalog-dosage-form"
              style={{
                fontFamily: resolveCssFontFamily(
                  design.typography.englishHeadingFont,
                  "'Cairo', sans-serif"
                ),
                fontSize: `${ds.dosageFontSizePt}pt`,
                fontWeight: ds.dosageFontWeight,
                color: ds.dosageColor,
                textAlign: ds.nameAlign,
              }}
            >
              {product.dosageForm}
            </div>
          )}
        </div>
      );
    }

    if (elKey === 'ingredients') {
      if (!ds.showIngredients || product.activeIngredients.length === 0) {
        return null;
      }
      return (
        <div
          key={elKey}
          className={`catalog-ingredients-list ${
            interactive
              ? `catalog-editor-selectable ${isSelected('product', placementId, 'ingredients') ? 'catalog-editor-selected' : ''}`
              : ''
          }`}
          style={{
            gap: `${ds.ingredientRowGapPx}px`,
            fontFamily: resolveCssFontFamily(
              design.typography.englishBodyFont,
              "'Cairo', sans-serif"
            ),
            fontSize: `${ds.ingredientFontSizePt}pt`,
            color: ds.ingredientColor,
          }}
          onClick={(e) => {
            if (!interactive || !onSelect) return;
            e.stopPropagation();
            onSelect({
              type: 'product',
              placementId,
              productId: product.id,
              subTarget: 'ingredients',
            });
          }}
        >
          {product.activeIngredients.map((ing) => {
            const hasQuantity = Boolean(ing.amount.trim() || ing.unit.trim());
            return (
              <div key={ing.id} className="catalog-ingredient-row">
                <span className="catalog-ingredient-name">{ing.name}</span>
                {ds.ingredientLeaderStyle !== 'none' && hasQuantity && (
                  <span
                    className="catalog-ingredient-leader"
                    style={{
                      borderBottomWidth: '1.25px',
                      borderBottomStyle: ds.ingredientLeaderStyle,
                      borderBottomColor: ds.ingredientLeaderColor,
                    }}
                  />
                )}
                {hasQuantity && (
                  <span className="catalog-ingredient-qty">
                    {ing.amount}
                    {ing.unit ? (ing.unit === '%' ? '%' : ` ${ing.unit}`) : ''}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (elKey === 'arabicDescription') {
      if (!ds.showArabicDescription || !product.arabicDescription.trim()) {
        return null;
      }
      const editKey = `desc-${placementId}`;
      return (
        <div
          key={elKey}
          className={
            interactive
              ? `catalog-editor-selectable ${isSelected('product', placementId, 'arabicDescription') ? 'catalog-editor-selected' : ''}`
              : ''
          }
          onClick={(e) => {
            if (!interactive || !onSelect) return;
            e.stopPropagation();
            onSelect({
              type: 'product',
              placementId,
              productId: product.id,
              subTarget: 'arabicDescription',
            });
          }}
          onDoubleClick={(e) => {
            if (!interactive || !onInlineUpdateProductField) return;
            e.stopPropagation();
            setInlineEditKey(editKey);
          }}
        >
          {inlineEditKey === editKey ? (
            <textarea
              autoFocus
              dir="rtl"
              rows={3}
              defaultValue={product.arabicDescription}
              style={{
                width: '100%',
                fontFamily: resolveCssFontFamily(
                  ds.arabicDescFontFamily || design.typography.arabicBodyFont,
                  "'Cairo', sans-serif"
                ),
                fontSize: `${ds.arabicDescFontSizePt}pt`,
                lineHeight: ds.arabicDescLineHeight,
                color: ds.arabicDescColor,
                textAlign: ds.arabicDescAlign,
                border: '1px solid #d9242b',
                borderRadius: 3,
              }}
              onBlur={(ev) => {
                onInlineUpdateProductField?.(
                  product.id,
                  'arabicDescription',
                  ev.target.value
                );
                setInlineEditKey(null);
              }}
              onKeyDown={(ev) => {
                if (ev.key === 'Escape') {
                  setInlineEditKey(null);
                }
              }}
            />
          ) : (
            <p
              className="catalog-arabic-desc"
              dir="rtl"
              style={{
                fontFamily: resolveCssFontFamily(
                  ds.arabicDescFontFamily || design.typography.arabicBodyFont,
                  "'Cairo', sans-serif"
                ),
                fontSize: `${ds.arabicDescFontSizePt}pt`,
                lineHeight: ds.arabicDescLineHeight,
                color: ds.arabicDescColor,
                textAlign: ds.arabicDescAlign,
              }}
            >
              {product.arabicDescription}
            </p>
          )}
        </div>
      );
    }

    return null;
  };

  const leftFooterItems = design.footer.items.filter(
    (i) => i.visible && i.column === 'left'
  );
  const rightFooterItems = design.footer.items.filter(
    (i) => i.visible && i.column === 'right'
  );

  return (
    <div
      className={`catalog-print-page ${isTransparent ? 'transparent-bg' : ''}`}
      data-page-id={page.id}
      data-page-number={pageNumberText}
      style={{
        backgroundColor: isTransparent
          ? 'transparent'
          : design.background.mode === 'solid'
            ? design.background.color
            : '#ffffff',
        padding: `${design.marginTopMm}mm ${design.marginRightMm}mm ${design.marginBottomMm}mm ${design.marginLeftMm}mm`,
      }}
      onClick={() => {
        if (interactive && onSelect) onSelect({ type: 'page' });
      }}
    >
      {/* Background Image layer */}
      {!isTransparent &&
        design.background.mode === 'image' &&
        design.background.imageUrl && (
          <div className="catalog-page-bg-image">
            <img
              src={design.background.imageUrl}
              alt="Page background"
              style={{
                objectFit: design.background.fit,
                objectPosition: design.background.position || 'center center',
                opacity: design.background.opacity,
                transform: `scale(${design.background.scale})`,
              }}
            />
          </div>
        )}

      {/* Outer Red Rounded Frame */}
      <div
        className="catalog-outer-frame"
        style={{
          border: design.outerBorder.visible
            ? `${design.outerBorder.thicknessPx}px ${design.outerBorder.style} ${design.outerBorder.color}`
            : 'none',
          borderRadius: `${design.outerBorder.radiusMm}mm`,
        }}
      >
        {/* Header */}
        {design.header.visible && (
          <header
            className={`catalog-header ${
              interactive
                ? `catalog-editor-selectable ${isSelected('header') ? 'catalog-editor-selected' : ''}`
                : ''
            }`}
            style={{
              height: `${design.header.heightMm}mm`,
              marginTop: `${design.header.marginTopMm}mm`,
              marginBottom: `${design.header.marginBottomMm}mm`,
              textAlign: design.header.alignment,
            }}
            onClick={(e) => {
              if (!interactive || !onSelect) return;
              e.stopPropagation();
              onSelect({ type: 'header' });
            }}
          >
            <div
              className="catalog-header-row"
              style={{
                flexDirection:
                  design.header.logoPosition === 'top'
                    ? 'column'
                    : design.header.logoPosition === 'right'
                      ? 'row-reverse'
                      : 'row',
              }}
            >
              {design.header.showLogo && design.header.logoAssetUrl && (
                <img
                  src={design.header.logoAssetUrl}
                  alt="Company logo"
                  style={{
                    height: `${design.header.logoHeightMm}mm`,
                    width: 'auto',
                    objectFit: 'contain',
                    flexShrink: 0,
                  }}
                />
              )}
              <div className="catalog-header-titles">
                {design.header.showArabicTitle && (
                  <div
                    onDoubleClick={(e) => {
                      if (!interactive || !onInlineUpdateHeader) return;
                      e.stopPropagation();
                      setInlineEditKey('header-ar');
                    }}
                  >
                    {inlineEditKey === 'header-ar' ? (
                      <input
                        autoFocus
                        dir="rtl"
                        defaultValue={design.header.arabicTitle}
                        style={{
                          width: '100%',
                          fontFamily: resolveCssFontFamily(
                            design.header.arabicFontFamily,
                            "'Cairo', sans-serif"
                          ),
                          fontSize: `${design.header.arabicFontSizePt}pt`,
                          color: design.header.arabicColor,
                          textAlign: design.header.alignment,
                          border: '1px solid #d9242b',
                          borderRadius: 4,
                        }}
                        onBlur={(ev) => {
                          onInlineUpdateHeader?.(ev.target.value);
                          setInlineEditKey(null);
                        }}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter') {
                            onInlineUpdateHeader?.(
                              (ev.target as HTMLInputElement).value
                            );
                            setInlineEditKey(null);
                          } else if (ev.key === 'Escape') {
                            setInlineEditKey(null);
                          }
                        }}
                      />
                    ) : (
                      <h1
                        className="catalog-header-arabic"
                        dir="rtl"
                        style={{
                          fontFamily: resolveCssFontFamily(
                            design.header.arabicFontFamily,
                            "'Cairo', sans-serif"
                          ),
                          fontSize: `${design.header.arabicFontSizePt}pt`,
                          color: design.header.arabicColor,
                          textAlign: design.header.alignment,
                        }}
                      >
                        {design.header.arabicTitle}
                      </h1>
                    )}
                  </div>
                )}

                {design.header.showEnglishTitle &&
                  design.header.englishTitle.trim() && (
                    <h2
                      className="catalog-header-english"
                      style={{
                        fontFamily: resolveCssFontFamily(
                          design.header.englishFontFamily,
                          "'Cairo', sans-serif"
                        ),
                        fontSize: `${design.header.englishFontSizePt}pt`,
                        color: design.header.englishColor,
                        textAlign: design.header.alignment,
                      }}
                    >
                      {design.header.englishTitle}
                    </h2>
                  )}

                {design.header.showSubtitle &&
                  design.header.subtitle.trim() && (
                    <p
                      className="catalog-header-subtitle"
                      style={{
                        fontSize: `${design.header.subtitleFontSizePt}pt`,
                        color: design.header.subtitleColor,
                        textAlign: design.header.alignment,
                      }}
                    >
                      {design.header.subtitle}
                    </p>
                  )}
              </div>
            </div>
          </header>
        )}

        {/* Main Body: Column Headings Bracket + 3-Column Table */}
        <div className="catalog-body-wrapper">
          {design.columnHeadings.visible && (
            <div
              className={`catalog-col-headings-arch ${
                interactive
                  ? `catalog-editor-selectable ${isSelected('columnHeadings') ? 'catalog-editor-selected' : ''}`
                  : ''
              }`}
              style={{ height: `${design.columnHeadings.heightMm}mm` }}
              onClick={(e) => {
                if (!interactive || !onSelect) return;
                e.stopPropagation();
                onSelect({ type: 'columnHeadings' });
              }}
            >
              <div
                className="catalog-col-arch-border"
                style={{
                  borderColor: design.columnHeadings.lineColor,
                  borderWidth: `${design.columnHeadings.lineWidthPx}px`,
                  borderTopLeftRadius: `${design.columnHeadings.archRadiusMm}mm`,
                  borderTopRightRadius: `${design.columnHeadings.archRadiusMm}mm`,
                }}
              />
              <div
                className="catalog-col-labels-grid"
                style={{
                  gridTemplateColumns: `${packagePct}% ${design.columns.detailsWidthPct}% ${design.columns.alternativeWidthPct}%`,
                  fontFamily: resolveCssFontFamily(
                    design.columnHeadings.fontFamily,
                    "'Cairo', sans-serif"
                  ),
                  fontSize: `${design.columnHeadings.fontSizePt}pt`,
                  color: design.columnHeadings.color,
                }}
              >
                <div className="catalog-col-label-cell">
                  <span
                    className="catalog-col-label-pill"
                    style={{ backgroundColor: pillBackdropColor }}
                  >
                    {design.columnHeadings.packageLabel}
                  </span>
                </div>
                <div className="catalog-col-label-cell">
                  <span
                    className="catalog-col-label-pill"
                    style={{ backgroundColor: pillBackdropColor }}
                  >
                    {design.columnHeadings.detailsLabel}
                  </span>
                </div>
                <div className="catalog-col-label-cell">
                  <span
                    className="catalog-col-label-pill"
                    style={{ backgroundColor: pillBackdropColor }}
                  >
                    {design.columnHeadings.alternativeLabel}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Main Fixed 3-Column Grid Box */}
          <div
            className="catalog-grid-box"
            style={{
              border: `${design.innerGrid.borderThicknessPx}px solid ${design.innerGrid.borderColor}`,
              borderRadius: `${design.innerGrid.cornerRadiusMm}mm`,
            }}
          >
            {/* Continuous Rounded Package Column Frame (No horizontal separators) */}
            <div
              className="catalog-package-frame-overlay"
              style={{
                top: `-${design.innerGrid.borderThicknessPx}px`,
                bottom: `-${design.innerGrid.borderThicknessPx}px`,
                left: `-${design.innerGrid.borderThicknessPx}px`,
                width: `calc(${packagePct}% + ${design.innerGrid.borderThicknessPx}px)`,
                border: `${design.innerGrid.borderThicknessPx}px solid ${design.innerGrid.borderColor}`,
                borderRadius: `${design.innerGrid.packageFrameRadiusMm}mm`,
              }}
            />

            <div
              className="product-table"
              style={
                {
                  '--product-count': Math.max(1, page.placements.length),
                  gridTemplateColumns: `${packagePct}% ${detailsPct}% ${altPct}%`,
                  gridTemplateRows,
                  borderRadius: `calc(${design.innerGrid.cornerRadiusMm}mm - ${design.innerGrid.borderThicknessPx}px)`,
                } as React.CSSProperties
              }
            >
              {page.placements.length === 0 ? (
                <>
                  <div className="product-cell package-cell" />
                  <div
                    className="product-cell catalog-details-cell"
                    style={{
                      gridColumn: '2 / span 2',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#94a3b8',
                      fontSize: '10pt',
                      padding: '10mm',
                      textAlign: 'center',
                    }}
                  >
                    Empty page — drag products from the Products library or click "+ Add Product".
                  </div>
                </>
              ) : (
                page.placements.map((placement, idx) => {
                  const gridRow = idx + 1;
                  const product = productMap.get(placement.productId);
                  const rowCalc = layoutAnalysis.rows[idx];
                  const isLast = idx === page.placements.length - 1;
                  const rowBottomBorder = isLast
                    ? 'none'
                    : `1px ${design.innerGrid.rowSeparatorStyle} ${design.innerGrid.rowSeparatorColor}`;
                  const isRowSelected =
                    interactive &&
                    selectedTarget?.type === 'product' &&
                    selectedTarget.placementId === placement.placementId &&
                    selectedTarget.subTarget === 'row';
                  const isCellOverflow =
                    overflowingCells.has(placement.placementId) ||
                    rowCalc?.estimatedCellOverflow;

                  if (!product) {
                    return (
                      <React.Fragment key={placement.placementId}>
                        <div
                          className="product-cell package-cell"
                          style={{ gridColumn: 1, gridRow }}
                        />
                        <div
                          className="product-cell catalog-details-cell"
                          style={{
                            gridColumn: 2,
                            gridRow,
                            padding: `${design.cellPaddingMm}mm`,
                            borderRight: `1px solid ${design.innerGrid.verticalLineColor}`,
                            borderBottom: rowBottomBorder,
                            color: '#b91c1c',
                            fontSize: '9pt',
                          }}
                        >
                          Missing product reference ({placement.productId})
                        </div>
                        <div
                          className="product-cell catalog-alternative-cell"
                          style={{
                            gridColumn: 3,
                            gridRow,
                            borderBottom: rowBottomBorder,
                          }}
                        />
                      </React.Fragment>
                    );
                  }

                  const primaryImages = product.productImages || [];
                  const ds = product.displaySettings;
                  const visibleAlternatives = product.alternatives.filter(
                    (a) => a.status !== 'rejected'
                  );
                  const altCount = visibleAlternatives.length;
                  const adaptiveAltLineHeight =
                    altCount > 9
                      ? Math.max(1.05, ds.alternativeLineHeight - 0.16)
                      : altCount > 6
                        ? Math.max(1.12, ds.alternativeLineHeight - 0.08)
                        : ds.alternativeLineHeight;
                  const adaptiveAltSizePt =
                    altCount > 10
                      ? Math.max(6.8, ds.alternativeFontSizePt - 1.2)
                      : ds.alternativeFontSizePt;

                  return (
                    <React.Fragment key={placement.placementId}>
                      {/* Package Cell (Column 1) */}
                      <div
                        className={`product-cell package-cell ${
                          interactive
                            ? `catalog-editor-selectable ${
                                isSelected('product', placement.placementId, 'image') ||
                                isRowSelected
                                  ? 'catalog-editor-selected'
                                  : ''
                              }`
                            : ''
                        }`}
                        style={{
                          gridColumn: 1,
                          gridRow,
                          padding: `${Math.max(2.5, design.cellPaddingMm + 0.4)}mm`,
                        }}
                        onClick={(e) => {
                          if (!interactive || !onSelect) return;
                          e.stopPropagation();
                          onSelect({
                            type: 'product',
                            placementId: placement.placementId,
                            productId: product.id,
                            subTarget: 'image',
                          });
                        }}
                      >
                        {primaryImages.length > 0 ? (
                          <div className="package-multi-container">
                            {primaryImages.map((img) => {
                              const isCover = img.fit === 'cover';
                              const extraPad = Math.max(0, (img.paddingMm ?? 3) - 3);
                              return (
                                <div
                                  key={img.id}
                                  className={`product-image-wrapper ${
                                    isCover ? 'fit-cover' : ''
                                  }`}
                                  style={
                                    extraPad > 0
                                      ? { padding: `${extraPad}mm` }
                                      : undefined
                                  }
                                >
                                  <img
                                    src={img.url}
                                    alt={
                                      img.alt ||
                                      product.productName ||
                                      'Product package'
                                    }
                                    style={{
                                      maxWidth: `${img.widthPct}%`,
                                      maxHeight: `${img.heightPct}%`,
                                      objectFit: isCover ? 'cover' : 'contain',
                                      objectPosition: `${img.positionX}% ${img.positionY}%`,
                                      transform:
                                        img.scale !== 1
                                          ? `scale(${img.scale})`
                                          : undefined,
                                    }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="catalog-package-placeholder">
                            <span>No Package Image</span>
                          </div>
                        )}
                      </div>

                      {/* Details Cell (Column 2) */}
                      <div
                        ref={(el) => {
                          detailsCellRefs.current[placement.placementId] = el;
                        }}
                        className={`product-cell catalog-details-cell ${
                          interactive
                            ? `catalog-editor-selectable ${
                                isRowSelected ? 'catalog-editor-selected' : ''
                              }`
                            : ''
                        }`}
                        style={{
                          gridColumn: 2,
                          gridRow,
                          padding: `${design.cellPaddingMm}mm 3.5mm`,
                          borderRight: `1px solid ${design.innerGrid.verticalLineColor}`,
                          borderBottom: rowBottomBorder,
                        }}
                        onClick={(e) => {
                          if (!interactive || !onSelect) return;
                          e.stopPropagation();
                          onSelect({
                            type: 'product',
                            placementId: placement.placementId,
                            productId: product.id,
                            subTarget: 'row',
                          });
                        }}
                      >
                        {interactive && isCellOverflow && (
                          <div className="catalog-row-overflow-pill">
                            Row Overflow — Adjust Content or Row Height
                          </div>
                        )}
                        {ds.elementOrder.map((elKey) =>
                          renderDetailsElement(
                            elKey,
                            product,
                            placement.placementId
                          )
                        )}
                      </div>

                      {/* Alternative Cell (Column 3) */}
                      <div
                        ref={(el) => {
                          altCellRefs.current[placement.placementId] = el;
                        }}
                        className={`product-cell catalog-alternative-cell ${
                          interactive
                            ? `catalog-editor-selectable ${
                                isSelected(
                                  'product',
                                  placement.placementId,
                                  'alternatives'
                                ) || isRowSelected
                                  ? 'catalog-editor-selected'
                                  : ''
                              }`
                            : ''
                        }`}
                        style={{
                          gridColumn: 3,
                          gridRow,
                          padding: `${design.cellPaddingMm}mm 2.5mm`,
                          borderBottom: rowBottomBorder,
                        }}
                        onClick={(e) => {
                          if (!interactive || !onSelect) return;
                          e.stopPropagation();
                          onSelect({
                            type: 'product',
                            placementId: placement.placementId,
                            productId: product.id,
                            subTarget: 'alternatives',
                          });
                        }}
                      >
                        <div
                          className="catalog-alternatives-list"
                          style={{
                            textAlign: ds.alternativeAlign,
                            fontFamily: resolveCssFontFamily(
                              design.typography.englishBodyFont,
                              "'Cairo', sans-serif"
                            ),
                            fontSize: `${adaptiveAltSizePt}pt`,
                            fontWeight: ds.alternativeFontWeight,
                            color: ds.alternativeColor,
                            lineHeight: adaptiveAltLineHeight,
                          }}
                        >
                          {visibleAlternatives.map((alt) => (
                            <div
                              key={alt.id}
                              className="catalog-alternative-item"
                              dir="auto"
                              style={{
                                color: alt.color || ds.alternativeColor,
                                fontSize: alt.fontSizePt
                                  ? `${alt.fontSizePt}pt`
                                  : undefined,
                                fontWeight:
                                  alt.fontWeight || ds.alternativeFontWeight,
                              }}
                            >
                              {alt.name}
                            </div>
                          ))}
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* 3 Decorative Dots above footer separator */}
        {design.footer.visible && design.footer.showDecorativeDots && (
          <div className="catalog-pre-footer-dots-row">
            <span className="catalog-decorative-dot" />
            <span className="catalog-decorative-dot" />
            <span className="catalog-decorative-dot" />
          </div>
        )}

        {/* Footer Section */}
        {design.footer.visible && (
          <footer
            className={`catalog-footer-section ${
              interactive
                ? `catalog-editor-selectable ${isSelected('footer') ? 'catalog-editor-selected' : ''}`
                : ''
            }`}
            style={{ height: `${design.footer.heightMm}mm` }}
            onClick={(e) => {
              if (!interactive || !onSelect) return;
              e.stopPropagation();
              onSelect({ type: 'footer' });
            }}
          >
            {/* Red Separator & Page Number Badge */}
            {design.footer.separatorVisible && (
              <div
                className="catalog-footer-separator"
                style={{
                  borderTop: `${design.footer.separatorWidthPx}px solid ${design.footer.separatorColor}`,
                }}
              >
                {design.footer.pageNumberBadge.visible && (
                  <div
                    className={`catalog-page-badge ${
                      interactive
                        ? `catalog-editor-selectable ${isSelected('pageBadge') ? 'catalog-editor-selected' : ''}`
                        : ''
                    }`}
                    onClick={(e) => {
                      if (!interactive || !onSelect) return;
                      e.stopPropagation();
                      onSelect({ type: 'pageBadge' });
                    }}
                  >
                    <svg
                      viewBox="0 0 100 100"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                      }}
                    >
                      {design.footer.pageNumberBadge.shape === 'circle' ? (
                        <circle
                          cx="50"
                          cy="50"
                          r="44"
                          fill={design.footer.pageNumberBadge.backgroundColor}
                          stroke={design.footer.pageNumberBadge.borderColor}
                          strokeWidth="7"
                        />
                      ) : design.footer.pageNumberBadge.shape === 'rounded' ? (
                        <rect
                          x="6"
                          y="6"
                          width="88"
                          height="88"
                          rx="18"
                          fill={design.footer.pageNumberBadge.backgroundColor}
                          stroke={design.footer.pageNumberBadge.borderColor}
                          strokeWidth="7"
                        />
                      ) : (
                        <polygon
                          points="28,4 72,4 96,28 96,72 72,96 28,96 4,72 4,28"
                          fill={design.footer.pageNumberBadge.backgroundColor}
                          stroke={design.footer.pageNumberBadge.borderColor}
                          strokeWidth="7"
                        />
                      )}
                    </svg>
                    <span
                      className="catalog-page-badge-text"
                      style={{ color: design.footer.pageNumberBadge.textColor }}
                    >
                      {pageNumberText}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Footer Contact Details & UMCO PHARM Logo */}
            <div
              className="catalog-footer-content"
              style={{
                justifyContent:
                  design.footer.alignment === 'center'
                    ? 'center'
                    : design.footer.alignment === 'left'
                      ? 'flex-start'
                      : 'space-between',
              }}
            >
              <div
                className="catalog-footer-cols"
                style={{
                  color: design.footer.textColor,
                  fontSize: `${design.footer.fontSizePt}pt`,
                  gap: `${design.footer.spacingMm}mm 4mm`,
                }}
              >
                <div className="catalog-footer-col">
                  {leftFooterItems.map((item) => (
                    <div key={item.id} className="catalog-footer-item">
                      {renderContactIcon(
                        item.icon,
                        design.footer.iconColor,
                        design.footer.iconSizePx
                      )}
                      <span>
                        {item.label ? `${item.label} ` : ''}
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="catalog-footer-col">
                  {rightFooterItems.map((item) => (
                    <div key={item.id} className="catalog-footer-item">
                      {renderContactIcon(
                        item.icon,
                        design.footer.iconColor,
                        design.footer.iconSizePx
                      )}
                      <span>
                        {item.label ? `${item.label} ` : ''}
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {design.footer.showLogo &&
                (design.footer.logoMode === 'custom-image' &&
                design.footer.logoCustomUrl ? (
                  <img
                    src={design.footer.logoCustomUrl}
                    alt="Footer logo"
                    style={{
                      height: '11.5mm',
                      width: 'auto',
                      objectFit: 'contain',
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    className="catalog-umco-badge"
                    style={{ backgroundColor: design.footer.logoBadgeColor }}
                  >
                    <span className="catalog-umco-badge-ar">
                      {design.footer.logoArabicText}
                    </span>
                    <span className="catalog-umco-badge-en">
                      {design.footer.logoEnglishText}
                    </span>
                  </div>
                ))}
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};
