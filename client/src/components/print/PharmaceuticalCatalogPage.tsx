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
  computeBookPageDisplayNumber,
  getEffectivePageDesign,
  isCoverPage,
} from '../../utils/layoutEngine';
import {
  resolveColumnHeadingStyles,
  resolveFooterStyles,
  resolveHeaderStyles,
  resolveProductStyles,
} from '../../utils/fullDesignResolver';
import { resolveCssFontFamily } from '../../utils/fontLoader';
import './PharmaceuticalCatalogPage.css';

export type SelectionTarget =
  | { type: 'page' }
  | { type: 'cover' }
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

  const pageNumberText = useMemo(() => {
    const idx = project.pages.findIndex((p) => p.id === page.id);
    return computeBookPageDisplayNumber(
      project.pages,
      idx >= 0 ? idx : pageIndex,
      design
    );
  }, [project.pages, page.id, pageIndex, design]);

  const headerStyles = useMemo(() => resolveHeaderStyles(design), [design]);
  const colHeadingStyles = useMemo(
    () => resolveColumnHeadingStyles(design),
    [design]
  );
  const footerStyles = useMemo(() => resolveFooterStyles(design), [design]);

  const detailsCellRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const altCellRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [overflowingCells, setOverflowingCells] = useState<Set<string>>(
    () => new Set()
  );
  const [cellFitScales, setCellFitScales] = useState<
    Record<string, { det: number; alt: number }>
  >({});
  const scaleSignatureRef = useRef<string>('');
  const scalePassCountRef = useRef<Record<string, number>>({});
  const [inlineEditKey, setInlineEditKey] = useState<string | null>(null);

  // Reset proportional cell fit scales when placements or Full Design / product typography change
  const designSignature = useMemo(
    () =>
      JSON.stringify({
        pid: page.id,
        rowMode: design.rowMode,
        fullDesign: design.fullDesign,
        typography: design.typography,
        placements: page.placements.map((pl) => {
          const pr = productMap.get(pl.productId);
          return [
            pl.placementId,
            pl.rowHeightMm,
            pr?.updatedAt,
            pr?.displaySettings,
            pr?.alternatives.length,
          ];
        }),
      }),
    [page.id, design.rowMode, design.fullDesign, design.typography, page.placements, productMap]
  );

  // Detect cell overflow inside fixed-height cells and gently auto-fit font scale to prevent clipping/overlap
  useLayoutEffect(() => {
    if (isCoverPage(page)) return;

    if (scaleSignatureRef.current !== designSignature) {
      scaleSignatureRef.current = designSignature;
      scalePassCountRef.current = {};
      if (Object.keys(cellFitScales).length > 0) {
        setCellFitScales({});
        return;
      }
    }

    const checkOverflowAndFit = () => {
      const nextOverflow = new Set<string>();
      const nextScales: Record<string, { det: number; alt: number }> = {
        ...cellFitScales,
      };
      let scalesChanged = false;

      for (const placement of page.placements) {
        const pid = placement.placementId;
        const cur = nextScales[pid] || { det: 1, alt: 1 };
        const passCount = scalePassCountRef.current[pid] || 0;
        const detEl = detailsCellRefs.current[pid];
        const altEl = altCellRefs.current[pid];

        let detOver = Boolean(detEl && detEl.scrollHeight > detEl.clientHeight + 2);
        let altOver = Boolean(altEl && altEl.scrollHeight > altEl.clientHeight + 2);

        if ((detOver || altOver) && passCount < 4) {
          let newDet = cur.det;
          let newAlt = cur.alt;
          if (detOver && detEl && cur.det > 0.62) {
            const ratio = Math.max(0.5, (detEl.clientHeight - 3) / Math.max(1, detEl.scrollHeight));
            newDet = Math.max(0.62, Number((cur.det * Math.sqrt(ratio)).toFixed(3)));
          }
          if (altOver && altEl && cur.alt > 0.62) {
            const ratio = Math.max(0.5, (altEl.clientHeight - 3) / Math.max(1, altEl.scrollHeight));
            newAlt = Math.max(0.62, Number((cur.alt * Math.sqrt(ratio)).toFixed(3)));
          }
          if (newDet !== cur.det || newAlt !== cur.alt) {
            nextScales[pid] = { det: newDet, alt: newAlt };
            scalePassCountRef.current[pid] = passCount + 1;
            scalesChanged = true;
            continue;
          }
        }

        if (detOver || altOver) {
          nextOverflow.add(pid);
        }
      }

      if (scalesChanged) {
        setCellFitScales(nextScales);
        return;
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

    checkOverflowAndFit();

    let alive = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (alive) checkOverflowAndFit();
      });
    }

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        alive = false;
      };
    }
    const observer = new ResizeObserver(checkOverflowAndFit);
    for (const placement of page.placements) {
      const detEl = detailsCellRefs.current[placement.placementId];
      const altEl = altCellRefs.current[placement.placementId];
      if (detEl) observer.observe(detEl);
      if (altEl) observer.observe(altEl);
    }
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [page, page.placements, designSignature, cellFitScales, onCellOverflowDetected]);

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
    placementId: string,
    detScale = 1
  ) => {
    const ds = product.displaySettings;
    if (ds.hiddenElements.includes(elKey)) return null;
    const rs = resolveProductStyles(product, design);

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
                  rs.nameFontFamily,
                  "'Arial Black', sans-serif"
                ),
                fontSize: `${rs.nameFontSizePt * detScale}pt`,
                color: rs.nameColor,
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
                  rs.nameFontFamily,
                  "'Arial Black', sans-serif"
                ),
                fontSize: `${rs.nameFontSizePt * detScale}pt`,
                color: rs.nameColor,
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
                  rs.arabicNameFontFamily,
                  "'Cairo', sans-serif"
                ),
                fontSize: `${rs.arabicNameFontSizePt * detScale}pt`,
                color: rs.arabicNameColor,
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
                  rs.dosageFontFamily,
                  "'Arial Black', sans-serif"
                ),
                fontSize: `${rs.dosageFontSizePt * detScale}pt`,
                fontWeight: ds.dosageFontWeight,
                color: rs.dosageColor,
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
                  rs.dosageFontFamily,
                  "'Cairo', sans-serif"
                ),
                fontSize: `${rs.dosageFontSizePt * detScale}pt`,
                fontWeight: ds.dosageFontWeight,
                color: rs.dosageColor,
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
              rs.ingredientFontFamily,
              "'Cairo', sans-serif"
            ),
            fontSize: `${rs.ingredientNameFontSizePt * detScale}pt`,
            color: rs.ingredientNameColor,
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
                  <span
                    className="catalog-ingredient-qty"
                    style={{
                      fontSize: `${rs.ingredientQtyFontSizePt * detScale}pt`,
                      color: rs.ingredientQtyColor,
                    }}
                  >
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
                  rs.arabicDescFontFamily,
                  "'Cairo', sans-serif"
                ),
                fontSize: `${rs.arabicDescFontSizePt * detScale}pt`,
                lineHeight: ds.arabicDescLineHeight,
                color: rs.arabicDescColor,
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
                  rs.arabicDescFontFamily,
                  "'Cairo', sans-serif"
                ),
                fontSize: `${rs.arabicDescFontSizePt * detScale}pt`,
                lineHeight: ds.arabicDescLineHeight,
                color: rs.arabicDescColor,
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

  if (isCoverPage(page)) {
    const coverBg = transparentBackground
      ? 'transparent'
      : page.coverImage?.backgroundColor || '#ffffff';
    const isCoverFit = page.coverImage?.fit === 'cover';
    return (
      <div
        className={`catalog-print-page catalog-cover-page ${
          transparentBackground ? 'transparent-bg' : ''
        } ${
          interactive
            ? `catalog-editor-selectable ${
                isSelected('cover') ? 'catalog-editor-selected' : ''
              }`
            : ''
        }`}
        data-page-id={page.id}
        data-page-type={page.pageType}
        data-page-number=""
        style={{ backgroundColor: coverBg }}
        onClick={(e) => {
          if (interactive && onSelect) {
            e.stopPropagation();
            onSelect({ type: 'cover' });
          }
        }}
      >
        <div className="catalog-cover-container">
          {page.coverImage?.url ? (
            <img
              src={page.coverImage.url}
              alt={page.coverImage.alt || page.name}
              className={`catalog-cover-image ${isCoverFit ? 'fit-cover' : ''}`}
            />
          ) : (
            <div className="catalog-cover-placeholder">
              <strong style={{ fontSize: '14pt', color: '#1e293b' }}>
                {page.pageType === 'front-cover'
                  ? 'Front Cover (الغلاف الأمامي)'
                  : 'Back Cover (الغلاف الخلفي)'}
              </strong>
              <span style={{ fontSize: '10pt' }}>
                Upload a full-page cover design image in the right Cover Inspector panel.
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`catalog-print-page ${isTransparent ? 'transparent-bg' : ''}`}
      data-page-id={page.id}
      data-page-type="product"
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
                            headerStyles.arabicFontFamily,
                            "'Cairo', sans-serif"
                          ),
                          fontSize: `${headerStyles.arabicFontSizePt}pt`,
                          color: headerStyles.arabicColor,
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
                            headerStyles.arabicFontFamily,
                            "'Cairo', sans-serif"
                          ),
                          fontSize: `${headerStyles.arabicFontSizePt}pt`,
                          color: headerStyles.arabicColor,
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
                          headerStyles.englishFontFamily,
                          "'Cairo', sans-serif"
                        ),
                        fontSize: `${headerStyles.englishFontSizePt}pt`,
                        color: headerStyles.englishColor,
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
                        fontSize: `${headerStyles.subtitleFontSizePt}pt`,
                        color: headerStyles.subtitleColor,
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
                    colHeadingStyles.fontFamily,
                    "'Cairo', sans-serif"
                  ),
                  fontSize: `${colHeadingStyles.fontSizePt}pt`,
                  color: colHeadingStyles.color,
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
                  const rs = resolveProductStyles(product, design);
                  const fitScale = cellFitScales[placement.placementId] || {
                    det: 1,
                    alt: 1,
                  };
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
                  const baseAltSizePt =
                    altCount > 10
                      ? Math.max(6.8, rs.alternativeFontSizePt - 1.2)
                      : rs.alternativeFontSizePt;
                  const adaptiveAltSizePt = baseAltSizePt * fitScale.alt;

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
                            placement.placementId,
                            fitScale.det
                          )
                        )}
                        {(() => {
                          const printFields = (project.customFieldDefinitions || [])
                            .filter((f) => f.visible && f.showInCatalogPrint)
                            .sort((a, b) => a.order - b.order)
                            .map((f) => {
                              const raw = product.customFields?.[f.key];
                              if (raw === undefined || raw === '' || raw === false) {
                                return null;
                              }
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
                              className="catalog-custom-fields-strip"
                              style={{ fontSize: `${Math.max(6.5, 7.5 * fitScale.det)}pt` }}
                            >
                              {printFields.map((pf) => (
                                <span key={pf.id} className="catalog-custom-field-pill">
                                  <strong>{pf.label}:</strong> {pf.display}
                                </span>
                              ))}
                            </div>
                          );
                        })()}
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
                              rs.alternativeFontFamily,
                              "'Cairo', sans-serif"
                            ),
                            fontSize: `${adaptiveAltSizePt}pt`,
                            fontWeight: ds.alternativeFontWeight,
                            color: rs.alternativeColor,
                            lineHeight: adaptiveAltLineHeight,
                          }}
                        >
                          {visibleAlternatives.map((alt) => (
                            <div
                              key={alt.id}
                              className="catalog-alternative-item"
                              dir="auto"
                              style={{
                                color: alt.color || rs.alternativeColor,
                                fontSize: alt.fontSizePt
                                  ? `${alt.fontSizePt * fitScale.alt}pt`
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
                  color: footerStyles.textColor,
                  fontSize: `${footerStyles.fontSizePt}pt`,
                  fontFamily: resolveCssFontFamily(
                    footerStyles.fontFamily,
                    "'Cairo', sans-serif"
                  ),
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
