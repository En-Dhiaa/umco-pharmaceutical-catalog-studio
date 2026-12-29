import type {
  CatalogPage,
  CatalogProject,
  CustomFieldDefinition,
  PageDesignSettings,
  Product,
} from '@shared/types';
import { A4_HEIGHT_MM, A4_WIDTH_MM, MM_TO_PX } from '@shared/defaults';
import { resolveProductStyles } from './fullDesignResolver';

export interface EffectivePageDesign extends PageDesignSettings {}

export function isCoverPage(page?: CatalogPage | null): boolean {
  return page?.pageType === 'front-cover' || page?.pageType === 'back-cover';
}

export function isProductPage(page?: CatalogPage | null): boolean {
  return !isCoverPage(page);
}

export function normalizeBookPageOrder(pages: CatalogPage[]): CatalogPage[] {
  const frontCovers = pages.filter((p) => p.pageType === 'front-cover');
  const backCovers = pages.filter((p) => p.pageType === 'back-cover');
  const productPages = pages.filter((p) => isProductPage(p));
  return [...frontCovers, ...productPages, ...backCovers];
}

export function getProductPageIndex(
  pages: CatalogPage[],
  arrayIndex: number
): number {
  let count = 0;
  for (let i = 0; i <= arrayIndex && i < pages.length; i++) {
    if (isProductPage(pages[i])) {
      if (i === arrayIndex) return count;
      count += 1;
    }
  }
  return -1;
}

export function getEffectivePageDesign(
  projectDesign: PageDesignSettings,
  page: CatalogPage
): EffectivePageDesign {
  const ov = page.designOverride;
  if (!ov) return projectDesign;
  return {
    ...projectDesign,
    marginTopMm: ov.marginTopMm ?? projectDesign.marginTopMm,
    marginRightMm: ov.marginRightMm ?? projectDesign.marginRightMm,
    marginBottomMm: ov.marginBottomMm ?? projectDesign.marginBottomMm,
    marginLeftMm: ov.marginLeftMm ?? projectDesign.marginLeftMm,
    rowMode: ov.rowMode ?? projectDesign.rowMode,
    background: ov.background
      ? { ...projectDesign.background, ...ov.background }
      : projectDesign.background,
    outerBorder: ov.outerBorder
      ? { ...projectDesign.outerBorder, ...ov.outerBorder }
      : projectDesign.outerBorder,
    header: ov.header
      ? { ...projectDesign.header, ...ov.header }
      : projectDesign.header,
    footer: ov.footer
      ? { ...projectDesign.footer, ...ov.footer }
      : projectDesign.footer,
  };
}

export function computePageDisplayNumber(
  page: CatalogPage,
  pageIndex: number,
  design: PageDesignSettings
): string {
  if (isCoverPage(page)) {
    return '';
  }
  if (page.pageNumberOverride && page.pageNumberOverride.trim() !== '') {
    return page.pageNumberOverride.trim();
  }
  const num = (design.footer.pageNumberBadge.startNumber ?? 1) + pageIndex;
  if (design.footer.pageNumberBadge.format === 'two-digit') {
    return String(num).padStart(2, '0');
  }
  return String(num);
}

/**
 * Computes printed page number ignoring Front Cover and Back Cover pages so
 * cover pages never shift or count toward product page numbering.
 */
export function computeBookPageDisplayNumber(
  pages: CatalogPage[],
  arrayIndex: number,
  design: PageDesignSettings
): string {
  const page = pages[arrayIndex];
  if (!page || isCoverPage(page)) return '';
  const prodIndex = getProductPageIndex(pages, arrayIndex);
  return computePageDisplayNumber(page, Math.max(0, prodIndex), design);
}

export interface RowLayoutCalculation {
  placementId: string;
  productId: string;
  productName: string;
  estimatedMinHeightMm: number;
  allocatedHeightMm: number;
  isManualHeight: boolean;
  estimatedCellOverflow: boolean;
  alternativeOverflowRisk: boolean;
}

export interface PageLayoutAnalysis {
  availableBodyHeightMm: number;
  totalAllocatedHeightMm: number;
  totalRequiredMinHeightMm: number;
  isPageOverflowing: boolean;
  overflowAmountMm: number;
  rows: RowLayoutCalculation[];
  suggestions: string[];
}

export function estimateProductMinHeightMm(
  product: Product,
  design: PageDesignSettings,
  customFieldDefs: CustomFieldDefinition[] = []
): {
  minHeightMm: number;
  detailsEstMm: number;
  alternativesEstMm: number;
} {
  const ds = product.displaySettings;
  const rs = resolveProductStyles(product, design);
  const paddingMm = design.cellPaddingMm * 2;

  let detailsContentMm = 0;
  if (!ds.hiddenElements.includes('productName')) {
    detailsContentMm += Math.max(7, rs.nameFontSizePt * 0.42);
    if (ds.showArabicName && product.productNameArabic.trim()) {
      detailsContentMm += rs.arabicNameFontSizePt * 0.48;
    }
  }
  if (ds.showDosageForm && !ds.hiddenElements.includes('dosageForm') && product.dosageForm.trim()) {
    detailsContentMm += rs.dosageFontSizePt * 0.45 + ds.dosageMarginBottomMm;
  }
  if (ds.showIngredients && !ds.hiddenElements.includes('ingredients')) {
    const ingLines = product.activeIngredients.length;
    const ingSize = Math.max(rs.ingredientNameFontSizePt, rs.ingredientQtyFontSizePt);
    const lineHeightMm = ingSize * 0.45 + ds.ingredientRowGapPx / MM_TO_PX;
    detailsContentMm += ingLines * lineHeightMm + 1.5;
  }
  if (
    ds.showArabicDescription &&
    !ds.hiddenElements.includes('arabicDescription') &&
    product.arabicDescription.trim()
  ) {
    const explicitLines = product.arabicDescription.split(/\r?\n/).length;
    // Estimate extra wrapping for long paragraphs (~28 chars per line at 41% A4 width)
    const charWrappedLines = product.arabicDescription
      .split(/\r?\n/)
      .reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / 26)), 0);
    const totalLines = Math.max(explicitLines, charWrappedLines);
    detailsContentMm += totalLines * (rs.arabicDescFontSizePt * 0.3527 * ds.arabicDescLineHeight) + 2;
  }

  const visiblePrintCustomFields = customFieldDefs.filter((f) => {
    if (!f.visible || !f.showInCatalogPrint) return false;
    const val = product.customFields?.[f.key];
    return val !== undefined && val !== '' && val !== false;
  });
  if (visiblePrintCustomFields.length > 0) {
    detailsContentMm += Math.ceil(visiblePrintCustomFields.length / 2) * 4.5 + 1.5;
  }

  const altCount = Math.max(1, product.alternatives.length);
  const altLineMm = rs.alternativeFontSizePt * 0.3527 * ds.alternativeLineHeight;
  const alternativesContentMm = altCount * altLineMm + 2;

  const detailsEstMm = paddingMm + detailsContentMm;
  const alternativesEstMm = paddingMm + alternativesContentMm;
  const minHeightMm = Math.max(24, detailsEstMm, alternativesEstMm);

  return { minHeightMm, detailsEstMm, alternativesEstMm };
}

export function analyzePageLayout(
  project: CatalogProject,
  page: CatalogPage
): PageLayoutAnalysis {
  if (isCoverPage(page)) {
    return {
      availableBodyHeightMm: A4_HEIGHT_MM,
      totalAllocatedHeightMm: A4_HEIGHT_MM,
      totalRequiredMinHeightMm: 0,
      isPageOverflowing: false,
      overflowAmountMm: 0,
      rows: [],
      suggestions: [],
    };
  }
  const design = getEffectivePageDesign(project.design, page);
  const headerHeight = design.header.visible
    ? design.header.heightMm + design.header.marginTopMm + design.header.marginBottomMm
    : 2;
  const colHeadHeight = design.columnHeadings.visible
    ? design.columnHeadings.heightMm
    : 0;
  const footerHeight = design.footer.visible ? design.footer.heightMm + 3.5 : 2;
  const outerPad = design.marginTopMm + design.marginBottomMm;

  const availableBodyHeightMm = Math.max(
    40,
    A4_HEIGHT_MM - outerPad - headerHeight - colHeadHeight - footerHeight
  );

  const productMap = new Map(project.products.map((p) => [p.id, p]));
  const placements = page.placements;

  if (placements.length === 0) {
    return {
      availableBodyHeightMm,
      totalAllocatedHeightMm: 0,
      totalRequiredMinHeightMm: 0,
      isPageOverflowing: false,
      overflowAmountMm: 0,
      rows: [],
      suggestions: [],
    };
  }

  const estimates = placements.map((pl) => {
    const product = productMap.get(pl.productId);
    if (!product) {
      return {
        placement: pl,
        product: null,
        minHeightMm: 35,
        detailsEstMm: 20,
        alternativesEstMm: 20,
      };
    }
    const est = estimateProductMinHeightMm(
      product,
      design,
      project.customFieldDefinitions || []
    );
    return { placement: pl, product, ...est };
  });

  const rows: RowLayoutCalculation[] = [];

  if (design.rowMode === 'equal') {
    const equalHeight = availableBodyHeightMm / placements.length;
    for (const item of estimates) {
      const targetHeight = item.placement.rowHeightMm ?? equalHeight;
      const cellOverflow = item.minHeightMm > targetHeight + 1;
      rows.push({
        placementId: item.placement.placementId,
        productId: item.placement.productId,
        productName: item.product?.productName || 'Missing Product',
        estimatedMinHeightMm: Number(item.minHeightMm.toFixed(1)),
        allocatedHeightMm: Number(targetHeight.toFixed(1)),
        isManualHeight: item.placement.rowHeightMm !== null,
        estimatedCellOverflow: cellOverflow,
        alternativeOverflowRisk: item.alternativesEstMm > targetHeight + 1,
      });
    }
  } else {
    // Auto-variable height mode: reserve manual heights first, distribute remaining space cleanly
    let manualSum = 0;
    const autoItems: typeof estimates = [];
    for (const item of estimates) {
      if (item.placement.rowHeightMm !== null && item.placement.rowHeightMm > 0) {
        manualSum += item.placement.rowHeightMm;
      } else {
        autoItems.push(item);
      }
    }

    const remainingMm = Math.max(0, availableBodyHeightMm - manualSum);
    const totalAutoMinMm = autoItems.reduce((s, a) => s + a.minHeightMm, 0);

    for (const item of estimates) {
      let allocated = item.minHeightMm;
      const isManual =
        item.placement.rowHeightMm !== null && item.placement.rowHeightMm > 0;
      if (isManual) {
        allocated = item.placement.rowHeightMm!;
      } else if (autoItems.length > 0) {
        if (totalAutoMinMm <= remainingMm && totalAutoMinMm > 0) {
          // Proportionally distribute leftover space while keeping rows balanced
          const extra = remainingMm - totalAutoMinMm;
          allocated = item.minHeightMm + extra / autoItems.length;
        } else {
          allocated = item.minHeightMm;
        }
      }
      const cellOverflow = isManual && item.minHeightMm > allocated + 1;
      rows.push({
        placementId: item.placement.placementId,
        productId: item.placement.productId,
        productName: item.product?.productName || 'Missing Product',
        estimatedMinHeightMm: Number(item.minHeightMm.toFixed(1)),
        allocatedHeightMm: Number(allocated.toFixed(1)),
        isManualHeight: isManual,
        estimatedCellOverflow: cellOverflow,
        alternativeOverflowRisk: item.alternativesEstMm > allocated + 1,
      });
    }
  }

  const totalAllocatedHeightMm = rows.reduce((s, r) => s + r.allocatedHeightMm, 0);
  const totalRequiredMinHeightMm = rows.reduce(
    (s, r) => s + r.estimatedMinHeightMm,
    0
  );
  const effectiveRequiredMm = Math.max(
    totalAllocatedHeightMm,
    totalRequiredMinHeightMm
  );
  const overflowAmountMm = Number(
    Math.max(0, effectiveRequiredMm - availableBodyHeightMm).toFixed(1)
  );
  const isPageOverflowing = overflowAmountMm > 1.5;

  const suggestions: string[] = [];
  if (isPageOverflowing) {
    suggestions.push(
      `Content exceeds printable page area by ${overflowAmountMm} mm. Move one product to another page or reduce row heights.`
    );
  }
  const tightRows = rows.filter((r) => r.alternativeOverflowRisk || r.estimatedCellOverflow);
  if (tightRows.length > 0) {
    suggestions.push(
      `Row height may be tight for: ${tightRows.map((r) => r.productName).join(', ')}. Increase row height or switch to Auto height.`
    );
  }

  return {
    availableBodyHeightMm: Number(availableBodyHeightMm.toFixed(1)),
    totalAllocatedHeightMm: Number(totalAllocatedHeightMm.toFixed(1)),
    totalRequiredMinHeightMm: Number(totalRequiredMinHeightMm.toFixed(1)),
    isPageOverflowing,
    overflowAmountMm,
    rows,
    suggestions,
  };
}

export function getA4PixelSize() {
  return {
    widthPx: A4_WIDTH_MM * MM_TO_PX,
    heightPx: A4_HEIGHT_MM * MM_TO_PX,
  };
}
