import type {
  CatalogProject,
  Product,
  ProductOverviewWorkspace,
} from '../../../shared/types';
import {
  getWorkspaceDimensionsMm,
  MM_TO_PX,
} from '../../../shared/defaults';
import { normalizeSearchText } from './productFiltering';

/**
 * Classifies a product into its exact pharmaceutical dosage form label
 * without mixing distinct forms (Cream, Gel, Ointment, Lotion, Spray, Drops,
 * Solution, Syrup, Tablets, Capsules, etc.).
 */
function matchFormToken(raw: string): string | null {
  if (!raw) return null;
  if (raw.includes('vaginal cream') || raw.includes('كريم مهبلي')) {
    return 'Vaginal Cream';
  }
  if (
    raw.includes('oral gel') ||
    raw.includes('جل فموي') ||
    raw.includes('جل فم') ||
    raw.includes('اورل جل')
  ) {
    return 'Oral Gel';
  }
  if (raw.includes('mouth wash') || raw.includes('mouthwash') || raw.includes('غسول فم')) {
    return 'Mouth Wash';
  }
  if (raw.includes('vaginal douche') || raw.includes('douche')) {
    return 'Vaginal Douche';
  }
  if (
    raw.includes('antiseptic cleanser') ||
    raw.includes('cleanser') ||
    raw.includes('غسول نسائي') ||
    raw.includes('غسول نسايي')
  ) {
    return 'Antiseptic Cleanser';
  }
  if (raw.includes('shampoo') || raw.includes('شامبو')) {
    return 'Shampoo';
  }
  if (raw.includes('emulgel') || raw.includes('ايملجل') || raw.includes('ايميل جل')) {
    return 'Emulgel';
  }
  if (raw.includes('cream') && raw.includes('ointment')) {
    return 'Cream & Ointment';
  }
  if (raw.includes('ointment') || raw.includes('مرهم')) {
    return 'Ointment';
  }
  if (raw.includes('spray') || raw.includes('بخاخ')) {
    return 'Spray';
  }
  if (raw.includes('drop') || raw.includes('قطر')) {
    return 'Drops';
  }
  if (raw.includes('lotion') || raw.includes('لوشن')) {
    return 'Lotion';
  }
  if (raw.includes('solution') || raw.includes('محلول')) {
    return 'Solution';
  }
  if (raw.includes('syrup') || raw.includes('شراب')) {
    return 'Syrup';
  }
  if (raw.includes('tablet') || raw.includes('اقراص')) {
    return 'Tablets';
  }
  if (raw.includes('capsule') || raw.includes('كبسول')) {
    return 'Capsules';
  }
  if (raw.includes('powder') || raw.includes('بودر')) {
    return 'Powder';
  }
  if (/\bgel\b/.test(raw) || /(?:^|[\s\-/])جل(?=$|[\s\-/])/.test(raw)) {
    return 'Gel';
  }
  if (raw.includes('cream') || raw.includes('كريم')) {
    return 'Cream';
  }
  return null;
}

export function classifyWorkspaceExactForm(product: Product): string {
  const formMatch = matchFormToken(normalizeSearchText(product.dosageForm || ''));
  if (formMatch) return formMatch;

  const arNameMatch = matchFormToken(
    normalizeSearchText(product.productNameArabic || '')
  );
  if (arNameMatch) return arNameMatch;

  const trimmed = (product.dosageForm || '').trim();
  return trimmed || 'Other';
}

/**
 * Returns distinct pharmaceutical form labels present in the catalog products,
 * preserving logical frequency / standard ordering.
 */
export function getDynamicWorkspaceForms(
  products: Product[],
  existingPriority: string[] = []
): string[] {
  const found = new Set<string>();
  for (const p of products) {
    found.add(classifyWorkspaceExactForm(p));
  }
  const ordered: string[] = [];
  for (const f of existingPriority) {
    if (found.has(f) && !ordered.includes(f)) {
      ordered.push(f);
    }
  }
  const rest = [...found]
    .filter((f) => !ordered.includes(f))
    .sort((a, b) => a.localeCompare(b));
  return [...ordered, ...rest];
}

export function getDynamicWorkspaceCategories(
  products: Product[],
  existingPriority: string[] = []
): string[] {
  const found = new Set<string>();
  for (const p of products) {
    found.add((p.therapeuticCategory || '').trim() || 'Uncategorized');
  }
  const ordered: string[] = [];
  for (const c of existingPriority) {
    if (found.has(c) && !ordered.includes(c)) {
      ordered.push(c);
    }
  }
  const rest = [...found]
    .filter((c) => !ordered.includes(c))
    .sort((a, b) => a.localeCompare(b));
  return [...ordered, ...rest];
}

/**
 * Selects and sorts original product references (never duplicates or strips data)
 * according to Workspace selection mode & priority rules.
 */
export function resolveOrderedWorkspaceProducts(
  project: CatalogProject,
  workspace: ProductOverviewWorkspace
): Product[] {
  const excludedSet = new Set(workspace.excludedProductIds || []);
  const pool = (
    workspace.selectionMode === 'all'
      ? project.products
      : (() => {
          const idSet = new Set(workspace.selectedProductIds);
          return project.products.filter((p) => idSet.has(p.id));
        })()
  ).filter((p) => !excludedSet.has(p.id));

  const origIndex = new Map(project.products.map((p, i) => [p.id, i]));
  const secondaryCompare = (a: Product, b: Product): number => {
    switch (workspace.ordering.secondarySort) {
      case 'therapeuticCategory': {
        const ca = (a.therapeuticCategory || 'Uncategorized').localeCompare(
          b.therapeuticCategory || 'Uncategorized'
        );
        if (ca !== 0) return ca;
        return a.productName.localeCompare(b.productName, undefined, {
          sensitivity: 'base',
        });
      }
      case 'dosageForm': {
        const fa = classifyWorkspaceExactForm(a).localeCompare(
          classifyWorkspaceExactForm(b)
        );
        if (fa !== 0) return fa;
        return a.productName.localeCompare(b.productName, undefined, {
          sensitivity: 'base',
        });
      }
      case 'originalOrder':
        return (origIndex.get(a.id) ?? 9999) - (origIndex.get(b.id) ?? 9999);
      case 'productName':
      default:
        return a.productName.localeCompare(b.productName, undefined, {
          sensitivity: 'base',
        });
    }
  };

  if (workspace.ordering.mode === 'manual') {
    const manualRank = new Map(
      workspace.ordering.manualProductIds.map((id, i) => [id, i])
    );
    return [...pool].sort((a, b) => {
      const ra = manualRank.get(a.id);
      const rb = manualRank.get(b.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return secondaryCompare(a, b);
    });
  }

  if (workspace.ordering.mode === 'category-priority') {
    const catRank = new Map(
      workspace.ordering.categoryPriority.map((c, i) => [c.toLowerCase(), i])
    );
    return [...pool].sort((a, b) => {
      const ca = (a.therapeuticCategory || 'Uncategorized').toLowerCase();
      const cb = (b.therapeuticCategory || 'Uncategorized').toLowerCase();
      const ra = catRank.get(ca) ?? 9999;
      const rb = catRank.get(cb) ?? 9999;
      if (ra !== rb) return ra - rb;
      if (ca !== cb) return ca.localeCompare(cb);
      return secondaryCompare(a, b);
    });
  }

  // Default: 'form-priority'
  const formRank = new Map(
    workspace.ordering.formPriority.map((f, i) => [f.toLowerCase(), i])
  );
  return [...pool].sort((a, b) => {
    const fa = classifyWorkspaceExactForm(a).toLowerCase();
    const fb = classifyWorkspaceExactForm(b).toLowerCase();
    const ra = formRank.get(fa) ?? 9999;
    const rb = formRank.get(fb) ?? 9999;
    if (ra !== rb) return ra - rb;
    if (fa !== fb) return fa.localeCompare(fb);
    return secondaryCompare(a, b);
  });
}

export interface WorkspaceDisplayItem {
  instanceKey: string;
  product: Product;
  isDuplicate: boolean;
}

export function resolveOrderedWorkspaceDisplayItems(
  project: CatalogProject,
  workspace: ProductOverviewWorkspace
): WorkspaceDisplayItem[] {
  const orderedProducts = resolveOrderedWorkspaceProducts(project, workspace);
  const byId = new Map(project.products.map((p) => [p.id, p]));
  const excludedSet = new Set(workspace.excludedProductIds || []);
  const dupList = (workspace.duplicatedCards || []).filter(
    (d) => !excludedSet.has(d.productId) && byId.has(d.productId)
  );

  const items: WorkspaceDisplayItem[] = orderedProducts.map((product) => ({
    instanceKey: product.id,
    product,
    isDuplicate: false,
  }));

  if (dupList.length > 0) {
    // Insert duplicates next to their anchor (or end), then apply manual order if manual mode
    for (const dup of dupList) {
      const prod = byId.get(dup.productId);
      if (!prod) continue;
      const entry: WorkspaceDisplayItem = {
        instanceKey: dup.instanceId,
        product: prod,
        isDuplicate: true,
      };
      const anchorIdx = items.findIndex(
        (it) => it.instanceKey === (dup.insertAfterKey || dup.productId)
      );
      if (anchorIdx >= 0) {
        items.splice(anchorIdx + 1, 0, entry);
      } else {
        items.push(entry);
      }
    }
    if (workspace.ordering.mode === 'manual') {
      const manualRank = new Map(
        workspace.ordering.manualProductIds.map((id, i) => [id, i])
      );
      items.sort((a, b) => {
        const ra = manualRank.get(a.instanceKey) ?? manualRank.get(a.product.id);
        const rb = manualRank.get(b.instanceKey) ?? manualRank.get(b.product.id);
        if (ra !== undefined && rb !== undefined) return ra - rb;
        if (ra !== undefined) return -1;
        if (rb !== undefined) return 1;
        return 0;
      });
    }
  }
  return items;
}

export interface WorkspaceProductSection {
  key: string;
  title: string;
  products: Product[];
  items: WorkspaceDisplayItem[];
}

export interface WorkspaceRenderedPage {
  pageIndex: number;
  sections: WorkspaceProductSection[];
  products: Product[];
  items: WorkspaceDisplayItem[];
}

export interface WorkspaceCapacityReport {
  pageWidthMm: number;
  pageHeightMm: number;
  pageWidthPx: number;
  pageHeightPx: number;
  usableWidthMm: number;
  usableHeightMm: number;
  columns: number;
  totalProducts: number;
  estimatedCapacityPerPage: number;
  pageCount: number;
  isOverflowingSinglePage: boolean;
  appliedScaleFactor: number;
  recommendedColumns: number;
  suggestions: string[];
}

export interface WorkspaceLayoutPlan {
  products: Product[];
  pages: WorkspaceRenderedPage[];
  capacity: WorkspaceCapacityReport;
}

function estimateAverageCardHeightMm(
  products: Product[],
  workspace: ProductOverviewWorkspace,
  columnWidthMm = 50
): number {
  const d = workspace.design;
  const isHorizontalCard =
    workspace.layoutMode === 'image-details' ||
    d.imagePosition === 'left' ||
    d.imagePosition === 'right' ||
    d.imagePosition === 'side-by-side';
  const baseImageMm =
    workspace.layoutMode === 'compact'
      ? Math.min(d.imageHeightMm, 14)
      : d.imageHeightMm;

  const textWidthMm = isHorizontalCard
    ? Math.max(18, columnWidthMm - baseImageMm * 1.15 - d.cardPaddingMm * 2 - d.imageDetailsGapMm)
    : Math.max(18, columnWidthMm - d.cardPaddingMm * 2);
  const descCharsPerLine = Math.max(10, Math.floor(textWidthMm / Math.max(1.2, d.arabicDescPt * 0.23)));
  const ingNameCharsPerLine = Math.max(12, Math.floor((textWidthMm * 0.62) / Math.max(1.1, d.ingredientsPt * 0.24)));

  const avgIngLines =
    products.length > 0
      ? products.reduce(
          (acc, p) =>
            acc +
            Math.max(
              1,
              p.activeIngredients.reduce(
                (s, ing) => s + Math.max(1, Math.ceil((ing.name || '').length / ingNameCharsPerLine)),
                0
              )
            ),
          0
        ) / products.length
      : 2;
  const avgDescLines =
    products.length > 0
      ? products.reduce(
          (acc, p) =>
            acc +
            Math.max(
              1,
              Math.ceil((p.arabicDescription || '').length / descCharsPerLine)
            ),
          0
        ) / products.length
      : 2;

  const nameLines =
    products.length > 0
      ? products.reduce(
          (acc, p) => acc + Math.max(1, Math.ceil((p.productName || '').length / Math.max(8, Math.floor(textWidthMm / (d.productNamePt * 0.25))))),
          0
        ) / products.length
      : 1;

  const nameMm = d.showProductName ? nameLines * (d.productNamePt * 0.44) + 1.5 : 0;
  const arNameMm = d.showArabicName ? d.arabicNamePt * 0.45 + 1.2 : 0;
  const formMm = d.showDosageForm ? d.dosageFormPt * 0.48 + 2.2 : 0;
  const ingMm = d.showIngredients ? avgIngLines * (d.ingredientsPt * 0.5 + 0.7) : 0;
  const descMm = d.showArabicDescription
    ? Math.min(5, avgDescLines) * (d.arabicDescPt * 0.48 + 0.6)
    : 0;

  const detailsHeight = nameMm + arNameMm + formMm + ingMm + descMm;
  const padTotal = d.cardPaddingMm * 2 + 2.2;

  if (isHorizontalCard) {
    return Math.max(d.cardMinHeightMm || 0, Math.max(baseImageMm, detailsHeight) + padTotal);
  }
  return Math.max(
    d.cardMinHeightMm || 0,
    baseImageMm + d.imageDetailsGapMm + detailsHeight + padTotal
  );
}

function groupItemsForSections(
  items: WorkspaceDisplayItem[],
  workspace: ProductOverviewWorkspace
): WorkspaceProductSection[] {
  if (workspace.layoutMode === 'grouped-form') {
    const map = new Map<string, WorkspaceDisplayItem[]>();
    for (const item of items) {
      const lbl = classifyWorkspaceExactForm(item.product);
      if (!map.has(lbl)) map.set(lbl, []);
      map.get(lbl)!.push(item);
    }
    return [...map.entries()].map(([title, secItems]) => ({
      key: `form-${title}`,
      title: `${title} (${secItems.length})`,
      products: secItems.map((i) => i.product),
      items: secItems,
    }));
  }

  if (workspace.layoutMode === 'grouped-category') {
    const map = new Map<string, WorkspaceDisplayItem[]>();
    for (const item of items) {
      const cat =
        (item.product.therapeuticCategory || '').trim() || 'Uncategorized';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    }
    return [...map.entries()].map(([title, secItems]) => ({
      key: `cat-${title}`,
      title: `${title} (${secItems.length})`,
      products: secItems.map((i) => i.product),
      items: secItems,
    }));
  }

  return [
    {
      key: 'all-products',
      title: '',
      products: items.map((i) => i.product),
      items,
    },
  ];
}

export function buildWorkspaceLayoutPlan(
  project: CatalogProject,
  workspace: ProductOverviewWorkspace
): WorkspaceLayoutPlan {
  const items = resolveOrderedWorkspaceDisplayItems(project, workspace);
  const products = items.map((i) => i.product);
  const { widthMm, heightMm } = getWorkspaceDimensionsMm(
    workspace.pageSize,
    workspace.orientation,
    workspace.customWidthMm,
    workspace.customHeightMm
  );

  const d = workspace.design;
  const headerH = d.showHeader ? (d.showLogo ? Math.max(16, d.logoHeightMm + 6) : 16) : 0;
  const footerH = d.showFooter ? 9 : 0;
  const usableWidthMm = Math.max(60, widthMm - d.marginsMm.left - d.marginsMm.right);
  const usableHeightMm = Math.max(
    60,
    heightMm - d.marginsMm.top - d.marginsMm.bottom - headerH - footerH
  );

  const columns = workspace.planningGrid.enabled
    ? Math.max(1, workspace.planningGrid.columns)
    : Math.max(1, d.columns);
  const colGapMm = workspace.planningGrid.enabled
    ? workspace.planningGrid.horizontalGapMm
    : d.cardGapMm;
  const rowGapMm = workspace.planningGrid.enabled
    ? workspace.planningGrid.verticalGapMm
    : d.cardGapMm;

  const columnWidthMm = Math.max(
    18,
    (usableWidthMm - Math.max(0, columns - 1) * colGapMm) / columns
  );
  const estCardH = estimateAverageCardHeightMm(products, workspace, columnWidthMm);
  const rowsFit = Math.max(
    1,
    Math.floor((usableHeightMm + rowGapMm) / Math.max(14, estCardH + rowGapMm))
  );
  const maxRows =
    workspace.planningGrid.enabled && workspace.planningGrid.rows > 0
      ? Math.min(rowsFit, workspace.planningGrid.rows)
      : rowsFit;
  const estimatedCapacityPerPage = Math.max(1, columns * maxRows);

  const recommendedColumns = Math.min(
    12,
    Math.max(
      columns,
      Math.ceil(Math.sqrt((products.length * usableWidthMm) / Math.max(1, usableHeightMm)))
    )
  );

  const totalProducts = items.length;
  const fullSections = groupItemsForSections(items, workspace);
  const bannerCount = fullSections.filter((s) => Boolean(s.title)).length;
  const actualRowsForSinglePage = Math.max(
    1,
    fullSections.reduce(
      (sum, sec) => sum + Math.max(1, Math.ceil(sec.products.length / columns)),
      0
    )
  );
  const sectionHeadersHeightMm = bannerCount * 6.8;
  const totalHeightNeededMm =
    actualRowsForSinglePage * estCardH +
    Math.max(0, actualRowsForSinglePage - Math.max(1, bannerCount)) * rowGapMm +
    sectionHeadersHeightMm;

  let appliedScaleFactor = 1;
  let isOverflowingSinglePage = false;
  const suggestions: string[] = [];

  if (workspace.pageDistribution === 'single-page') {
    if (totalHeightNeededMm > usableHeightMm) {
      // Smoothly compact elements cleanly (allowing down to 0.56x while flagging < 0.68x capacity notice)
      const ratio = usableHeightMm / totalHeightNeededMm;
      appliedScaleFactor = Math.max(0.56, Number(ratio.toFixed(2)));
      if (ratio < 0.68) {
        isOverflowingSinglePage = true;
        const suggestedPages = Math.max(2, Math.ceil(totalProducts / estimatedCapacityPerPage));
        suggestions.push(
          `Reduce card gaps & padding to recover vertical space (single ${workspace.pageSize} comfortably fits ~${estimatedCapacityPerPage} of ${totalProducts} products)`,
          `Scale down card images & font sizes slightly while maintaining legibility`,
          `Increase grid columns to ${recommendedColumns} columns`,
          `Switch to Multi-Page Workspace (${suggestedPages} pages) so all products sit at full comfortable size`
        );
      } else {
        suggestions.push(
          `Auto-compacted card scale to ${Math.round(appliedScaleFactor * 100)}% so all ${totalProducts} products remain readable on 1 page without hiding any product.`
        );
      }
    }

    return {
      products,
      pages: [
        {
          pageIndex: 0,
          products,
          items,
          sections: fullSections,
        },
      ],
      capacity: {
        pageWidthMm: widthMm,
        pageHeightMm: heightMm,
        pageWidthPx: widthMm * MM_TO_PX,
        pageHeightPx: heightMm * MM_TO_PX,
        usableWidthMm: Number(usableWidthMm.toFixed(1)),
        usableHeightMm: Number(usableHeightMm.toFixed(1)),
        columns,
        totalProducts,
        estimatedCapacityPerPage,
        pageCount: 1,
        isOverflowingSinglePage,
        appliedScaleFactor,
        recommendedColumns,
        suggestions,
      },
    };
  }

  // Multi-page distribution: never shrink below readable sizes or omit any product
  const perPage = Math.max(1, estimatedCapacityPerPage);
  const pages: WorkspaceRenderedPage[] = [];
  if (items.length === 0) {
    pages.push({ pageIndex: 0, products: [], items: [], sections: [] });
  } else {
    for (let i = 0; i < items.length; i += perPage) {
      const slice = items.slice(i, i + perPage);
      pages.push({
        pageIndex: pages.length,
        products: slice.map((x) => x.product),
        items: slice,
        sections: groupItemsForSections(slice, workspace),
      });
    }
  }

  return {
    products,
    pages,
    capacity: {
      pageWidthMm: widthMm,
      pageHeightMm: heightMm,
      pageWidthPx: widthMm * MM_TO_PX,
      pageHeightPx: heightMm * MM_TO_PX,
      usableWidthMm: Number(usableWidthMm.toFixed(1)),
      usableHeightMm: Number(usableHeightMm.toFixed(1)),
      columns,
      totalProducts,
      estimatedCapacityPerPage: perPage,
      pageCount: pages.length,
      isOverflowingSinglePage: false,
      appliedScaleFactor: 1,
      recommendedColumns,
      suggestions: [],
    },
  };
}
