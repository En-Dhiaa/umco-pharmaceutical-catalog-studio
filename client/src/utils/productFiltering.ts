import type {
  CatalogPage,
  CatalogProject,
  CustomFieldDefinition,
  PageProductPlacement,
  Product,
} from '../../../shared/types';
import { estimateProductMinHeightMm, isCoverPage } from './layoutEngine';

export type BuiltinFormFilterKey =
  | 'all'
  | 'cream'
  | 'ointment'
  | 'gel'
  | 'oral_gel'
  | 'vaginal_cream'
  | 'spray'
  | 'solution'
  | 'shampoo'
  | 'drops'
  | 'lotion'
  | 'powder'
  | 'tablets'
  | 'capsules'
  | 'syrup'
  | 'other';

export type FormFilterKey = BuiltinFormFilterKey | `dyn:${string}`;

export type ProductSortKey =
  | 'custom'
  | 'category'
  | 'group'
  | 'dosageForm'
  | 'nameAsc'
  | 'nameDesc'
  | 'activeIngredient'
  | 'priceAsc'
  | 'priceDesc'
  | 'importOrder'
  | `field:${string}`;

export interface FormCategoryDefinition {
  key: FormFilterKey;
  label: string;
  labelAr: string;
}

export const FORM_CATEGORY_DEFS: FormCategoryDefinition[] = [
  { key: 'all', label: 'All Products', labelAr: 'جميع الأصناف' },
  { key: 'cream', label: 'Creams', labelAr: 'كريمات' },
  { key: 'ointment', label: 'Ointments', labelAr: 'مراهم' },
  { key: 'gel', label: 'Gels', labelAr: 'جل' },
  { key: 'oral_gel', label: 'Oral Gels', labelAr: 'جل فموي' },
  { key: 'vaginal_cream', label: 'Vaginal Creams', labelAr: 'كريم مهبلي' },
  { key: 'spray', label: 'Sprays', labelAr: 'بخاخات' },
  { key: 'solution', label: 'Solutions / Liquids', labelAr: 'محاليل وغسولات' },
  { key: 'shampoo', label: 'Shampoos', labelAr: 'شامبو' },
  { key: 'drops', label: 'Drops', labelAr: 'قطرات' },
  { key: 'lotion', label: 'Lotions', labelAr: 'لوشن' },
  { key: 'powder', label: 'Powders', labelAr: 'بودر' },
  { key: 'tablets', label: 'Tablets', labelAr: 'أقراص' },
  { key: 'capsules', label: 'Capsules', labelAr: 'كبسولات' },
  { key: 'syrup', label: 'Syrups', labelAr: 'شراب' },
  { key: 'other', label: 'Other Forms', labelAr: 'أشكال أخرى' },
];

export const CATEGORY_SORT_PRIORITY: string[] = [
  'Dermatology & Skin Care',
  'Pediatric Skin Care',
  'Anorectal & Proctology',
  'Musculoskeletal & Analgesics',
  'Oral & Dental Care',
  'Gynecology & Intimate Care',
];

export function normalizeSearchText(input: string): string {
  return (input || '')
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Classifies a product into exact pharmaceutical dosage-form buckets.
 * Handles dual-form labels (e.g. "CREAM & Ointment") and keeps specialized
 * routes (vaginal cream, oral gel, spray, solution/wash, shampoo) cleanly separated
 * so non-cream preparations never leak into Creams.
 */
export function classifyProductForms(product: Product): FormFilterKey[] {
  const raw = normalizeSearchText(
    `${product.dosageForm || ''} ${product.productNameArabic || ''}`
  );
  const matched = new Set<FormFilterKey>();

  const isVaginalCream =
    raw.includes('vaginal cream') || raw.includes('كريم مهبلي');
  const isOralGel =
    raw.includes('oral gel') ||
    raw.includes('جل فموي') ||
    raw.includes('جل فم') ||
    raw.includes('اورل جل');
  const isSpray = raw.includes('spray') || raw.includes('بخاخ');
  const isShampoo = raw.includes('shampoo') || raw.includes('شامبو');
  const isDrops = raw.includes('drop') || raw.includes('قطر');
  const isLotion = raw.includes('lotion') || raw.includes('لوشن');
  const isPowder =
    raw.includes('powder') || raw.includes('بودر') || /\bsa\.?\b/.test(raw);
  const isSolution =
    raw.includes('solution') ||
    raw.includes('douche') ||
    raw.includes('mouth wash') ||
    raw.includes('mouthwash') ||
    raw.includes('cleanser') ||
    raw.includes('liquid') ||
    raw.includes('wash') ||
    raw.includes('محلول') ||
    raw.includes('غسول') ||
    raw.includes('سايل') ||
    raw.includes('سائل');

  const isTablets = raw.includes('tablet') || raw.includes('اقراص') || raw.includes('قرص');
  const isCapsules = raw.includes('capsule') || raw.includes('كبسول');
  const isSyrup = raw.includes('syrup') || raw.includes('شراب');

  if (isVaginalCream) matched.add('vaginal_cream');
  if (isOralGel) matched.add('oral_gel');
  if (isSpray) matched.add('spray');
  if (isShampoo) matched.add('shampoo');
  if (isDrops) matched.add('drops');
  if (isLotion) matched.add('lotion');
  if (isPowder) matched.add('powder');
  if (isSolution) matched.add('solution');
  if (isTablets) matched.add('tablets');
  if (isCapsules) matched.add('capsules');
  if (isSyrup) matched.add('syrup');

  // Gels: emulgel, water gel, topical gel, gel (excluding pure oral gel and "جلدي")
  if (
    !isOralGel &&
    (raw.includes('emulgel') ||
      raw.includes('ايملجل') ||
      raw.includes('ايميل جل') ||
      /\bgel\b/.test(raw) ||
      /(?:^|[\s\-/])جل(?=$|[\s\-/])/.test(raw))
  ) {
    matched.add('gel');
  }

  // Ointments
  if (raw.includes('ointment') || raw.includes('مرهم')) {
    matched.add('ointment');
  }

  // Dermal/topical Creams (explicitly excluding vaginal cream & non-cream forms)
  if (
    !isVaginalCream &&
    (raw.includes('cream') || raw.includes('كريم'))
  ) {
    matched.add('cream');
  }

  if (matched.size === 0) {
    const cleanForm = normalizeSearchText(product.dosageForm || '');
    if (cleanForm) {
      matched.add(`dyn:${cleanForm}`);
    } else {
      matched.add('other');
    }
  }
  return [...matched];
}

export interface AvailableFilters {
  forms: Array<FormCategoryDefinition & { count: number }>;
  categories: Array<{ name: string; count: number; subcategories: string[] }>;
}

export function getAvailableFilters(
  products: Product[],
  customCategories: string[] = []
): AvailableFilters {
  const formCounts = new Map<FormFilterKey, number>();
  const dynamicFormLabels = new Map<string, string>();
  const catMap = new Map<string, { count: number; subs: Set<string> }>();

  for (const catName of customCategories) {
    const trimmed = catName.trim();
    if (trimmed && !catMap.has(trimmed)) {
      catMap.set(trimmed, { count: 0, subs: new Set() });
    }
  }

  for (const p of products) {
    for (const formKey of classifyProductForms(p)) {
      formCounts.set(formKey, (formCounts.get(formKey) || 0) + 1);
      if (formKey.startsWith('dyn:') && !dynamicFormLabels.has(formKey)) {
        dynamicFormLabels.set(formKey, (p.dosageForm || '').trim() || formKey.slice(4));
      }
    }
    const cat = (p.therapeuticCategory || '').trim() || 'Uncategorized';
    if (!catMap.has(cat)) {
      catMap.set(cat, { count: 0, subs: new Set() });
    }
    const entry = catMap.get(cat)!;
    entry.count += 1;
    if (p.subcategory?.trim()) {
      entry.subs.add(p.subcategory.trim());
    }
  }

  // Hide empty form buckets dynamically (keep "All Products" always) and append any dynamically discovered dosage forms
  const builtinForms = FORM_CATEGORY_DEFS.map((def) => ({
    ...def,
    count: def.key === 'all' ? products.length : formCounts.get(def.key) || 0,
  })).filter((item) => item.key === 'all' || item.count > 0);

  const dynamicForms: Array<FormCategoryDefinition & { count: number }> = [];
  for (const [key, count] of formCounts.entries()) {
    if (key.startsWith('dyn:') && count > 0) {
      const label = dynamicFormLabels.get(key) || key.slice(4);
      dynamicForms.push({ key: key as FormFilterKey, label, labelAr: label, count });
    }
  }
  dynamicForms.sort((a, b) => a.label.localeCompare(b.label));

  const forms = [...builtinForms, ...dynamicForms];

  const sortedCatEntries = [...catMap.entries()].sort((a, b) => {
    const idxA = CATEGORY_SORT_PRIORITY.indexOf(a[0]);
    const idxB = CATEGORY_SORT_PRIORITY.indexOf(b[0]);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a[0].localeCompare(b[0]);
  });

  const categories = sortedCatEntries.map(([name, info]) => ({
    name,
    count: info.count,
    subcategories: [...info.subs].sort(),
  }));

  return { forms, categories };
}

export interface ProductFilterCriteria {
  query?: string;
  formCategory?: FormFilterKey;
  therapeuticCategory?: string;
  subcategory?: string;
  customFieldKey?: string;
  customFieldValue?: string;
}

export function productMatchesSearch(product: Product, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;

  const altStrings = (product.alternatives || [])
    .filter((a) => a.status !== 'rejected')
    .flatMap((a) => [a.name, a.arabicName || '', a.englishName || '']);

  const ingStrings = (product.activeIngredients || []).flatMap((ing) => [
    ing.name,
    ing.amount,
    ing.unit,
  ]);

  const customFieldStrings = Object.values(product.customFields || {}).map((v) =>
    String(v ?? '')
  );

  const haystack = normalizeSearchText(
    [
      product.productName,
      product.productNameArabic,
      product.dosageForm,
      product.therapeuticCategory || '',
      product.subcategory || '',
      product.therapeuticUse || '',
      product.arabicDescription || '',
      ...ingStrings,
      ...altStrings,
      ...customFieldStrings,
    ].join(' ')
  );

  // Support multi-word query where every word must appear anywhere in the product searchable text
  const tokens = q.split(' ').filter(Boolean);
  return tokens.every((tok) => haystack.includes(tok));
}

export function filterProducts(
  products: Product[],
  criteria: ProductFilterCriteria
): Product[] {
  const form = criteria.formCategory || 'all';
  const cat = (criteria.therapeuticCategory || '').trim();
  const sub = (criteria.subcategory || '').trim();
  const cfKey = (criteria.customFieldKey || '').trim();
  const cfVal = normalizeSearchText(criteria.customFieldValue || '');
  const query = criteria.query || '';

  return products.filter((prod) => {
    if (form !== 'all') {
      const forms = classifyProductForms(prod);
      if (!forms.includes(form)) return false;
    }
    if (cat && cat !== 'all') {
      const prodCat = (prod.therapeuticCategory || '').trim() || 'Uncategorized';
      if (prodCat !== cat) return false;
    }
    if (sub && sub !== 'all') {
      if ((prod.subcategory || '').trim() !== sub) return false;
    }
    if (cfKey && cfKey !== 'all') {
      const rawVal = prod.customFields?.[cfKey];
      if (cfVal) {
        if (!normalizeSearchText(String(rawVal ?? '')).includes(cfVal)) {
          return false;
        }
      } else if (rawVal === undefined || rawVal === '' || rawVal === false) {
        return false;
      }
    }
    if (query.trim() && !productMatchesSearch(prod, query)) {
      return false;
    }
    return true;
  });
}

export function getBookPlacementProductOrder(project: CatalogProject): Product[] {
  const map = new Map(project.products.map((p) => [p.id, p]));
  const ordered: Product[] = [];
  const seen = new Set<string>();

  for (const page of project.pages) {
    for (const pl of page.placements) {
      const prod = map.get(pl.productId);
      if (prod && !seen.has(prod.id)) {
        seen.add(prod.id);
        ordered.push(prod);
      }
    }
  }
  for (const prod of project.products) {
    if (!seen.has(prod.id)) {
      ordered.push(prod);
    }
  }
  return ordered;
}

function extractProductPriceNumber(
  product: Product,
  defs: CustomFieldDefinition[] = []
): number | null {
  const direct = product.customFields?.price;
  if (direct !== undefined && direct !== '' && !Number.isNaN(Number(direct))) {
    return Number(direct);
  }
  const priceDef = defs.find(
    (d) =>
      d.type === 'currency' ||
      d.key.toLowerCase().includes('price') ||
      d.label.toLowerCase().includes('price') ||
      d.labelAr?.includes('سعر')
  );
  if (priceDef) {
    const val = product.customFields?.[priceDef.key];
    if (val !== undefined && val !== '' && !Number.isNaN(Number(val))) {
      return Number(val);
    }
  }
  return null;
}

export function sortProducts(
  products: Product[],
  sortBy: ProductSortKey,
  project?: CatalogProject,
  groupByDosageForm = false
): Product[] {
  const fieldDefs = project?.customFieldDefinitions || [];

  if (sortBy === 'custom' && project) {
    const bookOrder = getBookPlacementProductOrder(project);
    const idOrder = new Map(bookOrder.map((p, idx) => [p.id, idx]));
    return [...products].sort(
      (a, b) => (idOrder.get(a.id) ?? 9999) - (idOrder.get(b.id) ?? 9999)
    );
  }

  if (sortBy === 'importOrder') {
    const orig = project?.originalProductOrder || [];
    const origMap = new Map(orig.map((id, idx) => [id, idx]));
    const fallbackMap = new Map(
      (project?.products || products).map((p, idx) => [p.id, idx])
    );
    return [...products].sort((a, b) => {
      const ia = origMap.get(a.id) ?? fallbackMap.get(a.id) ?? 9999;
      const ib = origMap.get(b.id) ?? fallbackMap.get(b.id) ?? 9999;
      return ia - ib;
    });
  }

  if (sortBy === 'nameAsc') {
    return [...products].sort((a, b) =>
      a.productName.localeCompare(b.productName, undefined, { sensitivity: 'base' })
    );
  }

  if (sortBy === 'nameDesc') {
    return [...products].sort((a, b) =>
      b.productName.localeCompare(a.productName, undefined, { sensitivity: 'base' })
    );
  }

  if (sortBy === 'activeIngredient') {
    return [...products].sort((a, b) => {
      const ingA = (a.activeIngredients[0]?.name || '').trim();
      const ingB = (b.activeIngredients[0]?.name || '').trim();
      const cmp = ingA.localeCompare(ingB, undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp;
      return a.productName.localeCompare(b.productName, undefined, {
        sensitivity: 'base',
      });
    });
  }

  if (sortBy === 'priceAsc' || sortBy === 'priceDesc') {
    const dir = sortBy === 'priceAsc' ? 1 : -1;
    return [...products].sort((a, b) => {
      const pa = extractProductPriceNumber(a, fieldDefs);
      const pb = extractProductPriceNumber(b, fieldDefs);
      if (pa === null && pb === null) {
        return a.productName.localeCompare(b.productName, undefined, {
          sensitivity: 'base',
        });
      }
      if (pa === null) return 1;
      if (pb === null) return -1;
      if (pa !== pb) return (pa - pb) * dir;
      return a.productName.localeCompare(b.productName, undefined, {
        sensitivity: 'base',
      });
    });
  }

  if (sortBy.startsWith('field:')) {
    const fieldKey = sortBy.slice('field:'.length);
    const def = fieldDefs.find((d) => d.key === fieldKey || d.id === fieldKey);
    const keyToRead = def?.key || fieldKey;
    const isNumeric = def?.type === 'number' || def?.type === 'currency';
    return [...products].sort((a, b) => {
      const va = a.customFields?.[keyToRead];
      const vb = b.customFields?.[keyToRead];
      const aEmpty = va === undefined || va === '';
      const bEmpty = vb === undefined || vb === '';
      if (aEmpty && bEmpty) {
        return a.productName.localeCompare(b.productName, undefined, {
          sensitivity: 'base',
        });
      }
      if (aEmpty) return 1;
      if (bEmpty) return -1;
      if (isNumeric) {
        const na = Number(va);
        const nb = Number(vb);
        if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
      }
      const cmp = String(va).localeCompare(String(vb), undefined, {
        sensitivity: 'base',
        numeric: true,
      });
      if (cmp !== 0) return cmp;
      return a.productName.localeCompare(b.productName, undefined, {
        sensitivity: 'base',
      });
    });
  }

  if (sortBy === 'dosageForm') {
    return [...products].sort((a, b) => {
      const formA = classifyProductForms(a)[0] || 'other';
      const formB = classifyProductForms(b)[0] || 'other';
      const cmp = formA.localeCompare(formB);
      if (cmp !== 0) return cmp;
      return a.productName.localeCompare(b.productName, undefined, {
        sensitivity: 'base',
      });
    });
  }

  if (sortBy === 'group') {
    return [...products].sort((a, b) => {
      const subA = (a.subcategory || '').trim() || 'ZZZ';
      const subB = (b.subcategory || '').trim() || 'ZZZ';
      const subCmp = subA.localeCompare(subB);
      if (subCmp !== 0) return subCmp;
      if (groupByDosageForm) {
        const fCmp = (classifyProductForms(a)[0] || 'other').localeCompare(
          classifyProductForms(b)[0] || 'other'
        );
        if (fCmp !== 0) return fCmp;
      }
      return a.productName.localeCompare(b.productName, undefined, {
        sensitivity: 'base',
      });
    });
  }

  // 'category' (Therapeutic Category -> Subcategory -> optional Dosage Form -> Product Name)
  return [...products].sort((a, b) => {
    const catA = (a.therapeuticCategory || 'Uncategorized').trim();
    const catB = (b.therapeuticCategory || 'Uncategorized').trim();
    const idxA = CATEGORY_SORT_PRIORITY.indexOf(catA);
    const idxB = CATEGORY_SORT_PRIORITY.indexOf(catB);
    if (idxA !== idxB) {
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      const c = catA.localeCompare(catB);
      if (c !== 0) return c;
    } else if (catA !== catB) {
      const c = catA.localeCompare(catB);
      if (c !== 0) return c;
    }

    const subCmp = (a.subcategory || '').localeCompare(b.subcategory || '');
    if (subCmp !== 0) return subCmp;

    if (groupByDosageForm) {
      const formCmp = (classifyProductForms(a)[0] || 'other').localeCompare(
        classifyProductForms(b)[0] || 'other'
      );
      if (formCmp !== 0) return formCmp;
    }

    return a.productName.localeCompare(b.productName, undefined, {
      sensitivity: 'base',
    });
  });
}

function makePlacementFromProduct(
  prod: Product,
  existingPlacement?: PageProductPlacement
): PageProductPlacement {
  if (existingPlacement) {
    return { ...existingPlacement, productId: prod.id };
  }
  return {
    placementId: `plc-${prod.id}`,
    productId: prod.id,
    rowHeightMm: null,
  };
}

/**
 * Distributes an ordered product list across fixed-geometry A4 product pages
 * (4 products per full page), while keeping any Front Cover first and Back Cover last.
 */
export function buildPagesFromOrderedProducts(
  orderedProducts: Product[],
  existingPages: CatalogPage[] = [],
  perPage = 4,
  namePrefix = 'Catalog Page'
): CatalogPage[] {
  const frontCovers = existingPages.filter((p) => p.pageType === 'front-cover');
  const backCovers = existingPages.filter((p) => p.pageType === 'back-cover');
  const existingProductPages = existingPages.filter(
    (p) => p.pageType !== 'front-cover' && p.pageType !== 'back-cover'
  );

  const existingPlacementByProduct = new Map<string, PageProductPlacement>();
  for (const pg of existingProductPages) {
    for (const pl of pg.placements) {
      if (!existingPlacementByProduct.has(pl.productId)) {
        existingPlacementByProduct.set(pl.productId, pl);
      }
    }
  }

  if (orderedProducts.length === 0) {
    return [
      ...frontCovers,
      {
        id: existingProductPages[0]?.id || 'page-empty-1',
        name: `${namePrefix} 1`,
        pageType: 'product',
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      },
      ...backCovers,
    ];
  }

  const productPages: CatalogPage[] = [];
  for (let i = 0; i < orderedProducts.length; i += perPage) {
    const chunk = orderedProducts.slice(i, i + perPage);
    const pageIdx = Math.floor(i / perPage);
    const reused = existingProductPages[pageIdx];
    const cats = Array.from(
      new Set(chunk.map((p) => p.therapeuticCategory).filter(Boolean))
    );
    const autoName =
      cats.length === 1
        ? `Page ${pageIdx + 1} - ${cats[0]}`
        : `${namePrefix} ${pageIdx + 1}`;
    productPages.push({
      id: reused?.id || `page-org-${pageIdx + 1}`,
      name: autoName,
      pageType: 'product',
      placements: chunk.map((p) =>
        makePlacementFromProduct(p, existingPlacementByProduct.get(p.id))
      ),
      pageNumberOverride: reused?.pageNumberOverride ?? null,
      designOverride: reused?.designOverride ?? null,
      locked: reused?.locked,
    });
  }
  return [...frontCovers, ...productPages, ...backCovers];
}

export interface SmartOrganizeOptions {
  primaryRule: ProductSortKey;
  groupByDosageForm?: boolean;
  respectLockedPositions?: boolean;
  overflowSafePagination?: boolean;
  namePrefix?: string;
}

export interface SmartOrganizeMovedProduct {
  productId: string;
  productName: string;
  fromPage: number | null;
  toPage: number;
}

export interface SmartOrganizePlan {
  totalProducts: number;
  pagesBefore: number;
  pagesAfter: number;
  groups: Array<{ name: string; count: number }>;
  movedProducts: SmartOrganizeMovedProduct[];
  lockedPreservedCount: number;
  proposedPages: CatalogPage[];
  orderedProducts: Product[];
}

export function buildSmartOrganizePlan(
  project: CatalogProject,
  options: SmartOrganizeOptions
): SmartOrganizePlan {
  const {
    primaryRule,
    groupByDosageForm = false,
    respectLockedPositions = true,
    overflowSafePagination = false,
    namePrefix = 'Organized Page',
  } = options;

  const frontCovers = project.pages.filter((p) => p.pageType === 'front-cover');
  const backCovers = project.pages.filter((p) => p.pageType === 'back-cover');
  const productPagesBefore = project.pages.filter((p) => !isCoverPage(p));
  const pagesBefore = productPagesBefore.length;

  // Map current productId -> 1-based product page number
  const beforePageMap = new Map<string, number>();
  const placementByProduct = new Map<string, PageProductPlacement>();
  const lockedPositions: Array<{
    pageIdx: number;
    slotIdx: number;
    product: Product;
    placement: PageProductPlacement;
  }> = [];
  const lockedProductIds = new Set<string>();
  const prodMap = new Map(project.products.map((p) => [p.id, p]));

  productPagesBefore.forEach((pg, pgIdx) => {
    pg.placements.forEach((pl, slotIdx) => {
      if (!beforePageMap.has(pl.productId)) {
        beforePageMap.set(pl.productId, pgIdx + 1);
      }
      if (!placementByProduct.has(pl.productId)) {
        placementByProduct.set(pl.productId, pl);
      }
      const prod = prodMap.get(pl.productId);
      if (
        respectLockedPositions &&
        (pl.locked || prod?.locked) &&
        prod &&
        !lockedProductIds.has(prod.id)
      ) {
        lockedProductIds.add(prod.id);
        lockedPositions.push({ pageIdx: pgIdx, slotIdx, product: prod, placement: pl });
      }
    });
  });

  const sortedUnlocked = sortProducts(
    project.products.filter((p) => !lockedProductIds.has(p.id)),
    primaryRule,
    project,
    groupByDosageForm
  );

  // Build pages preserving locked slots when enabled, with optional overflow-safe chunking
  const perPage = 4;
  let productPages: CatalogPage[] = [];

  if (sortedUnlocked.length === 0 && lockedPositions.length === 0) {
    productPages = [
      {
        id: productPagesBefore[0]?.id || 'page-empty-1',
        name: `${namePrefix} 1`,
        pageType: 'product',
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      },
    ];
  } else if (lockedPositions.length > 0) {
    const neededPages = Math.max(
      pagesBefore,
      Math.ceil(project.products.length / perPage),
      ...lockedPositions.map((lp) => lp.pageIdx + 1)
    );
    const gridSlots: Array<Array<Product | null>> = Array.from(
      { length: neededPages },
      () => Array<Product | null>(perPage).fill(null)
    );

    for (const lp of lockedPositions) {
      const safeSlot = Math.max(0, Math.min(perPage - 1, lp.slotIdx));
      if (!gridSlots[lp.pageIdx][safeSlot]) {
        gridSlots[lp.pageIdx][safeSlot] = lp.product;
      } else {
        const altSlot = gridSlots[lp.pageIdx].findIndex((x) => x === null);
        if (altSlot >= 0) gridSlots[lp.pageIdx][altSlot] = lp.product;
      }
    }

    let cursor = 0;
    for (let pgIdx = 0; pgIdx < gridSlots.length; pgIdx++) {
      for (let s = 0; s < perPage; s++) {
        if (!gridSlots[pgIdx][s] && cursor < sortedUnlocked.length) {
          gridSlots[pgIdx][s] = sortedUnlocked[cursor++];
        }
      }
    }
    while (cursor < sortedUnlocked.length) {
      const chunk: Array<Product | null> = [];
      for (let s = 0; s < perPage; s++) {
        chunk.push(cursor < sortedUnlocked.length ? sortedUnlocked[cursor++] : null);
      }
      gridSlots.push(chunk);
    }

    productPages = gridSlots
      .map((slots, pgIdx) => {
        const prods = slots.filter((x): x is Product => x !== null);
        if (prods.length === 0) return null;
        const reused = productPagesBefore[pgIdx];
        const cats = Array.from(
          new Set(prods.map((p) => p.therapeuticCategory).filter(Boolean))
        );
        return {
          id: reused?.id || `page-org-${pgIdx + 1}`,
          name:
            cats.length === 1
              ? `Page ${pgIdx + 1} - ${cats[0]}`
              : `${namePrefix} ${pgIdx + 1}`,
          pageType: 'product' as const,
          placements: prods.map((p) =>
            makePlacementFromProduct(p, placementByProduct.get(p.id))
          ),
          pageNumberOverride: reused?.pageNumberOverride ?? null,
          designOverride: reused?.designOverride ?? null,
          locked: reused?.locked,
        };
      })
      .filter((pg): pg is NonNullable<typeof pg> => pg !== null);
  } else if (overflowSafePagination) {
    // Overflow-safe variable chunking: keeps up to 4 products/page but splits before A4 printable height overflows
    const headerH = project.design.header.visible
      ? project.design.header.heightMm +
        project.design.header.marginTopMm +
        project.design.header.marginBottomMm
      : 2;
    const colHeadH = project.design.columnHeadings.visible
      ? project.design.columnHeadings.heightMm
      : 0;
    const footerH = project.design.footer.visible
      ? project.design.footer.heightMm + 3.5
      : 2;
    const availH = Math.max(
      60,
      297 -
        project.design.marginTopMm -
        project.design.marginBottomMm -
        headerH -
        colHeadH -
        footerH
    );

    const chunks: Product[][] = [];
    let currentChunk: Product[] = [];
    let currentHeightSum = 0;

    for (const prod of sortedUnlocked) {
      const est = estimateProductMinHeightMm(
        prod,
        project.design,
        project.customFieldDefinitions || []
      ).minHeightMm;
      if (
        currentChunk.length >= perPage ||
        (currentChunk.length > 0 && currentHeightSum + est > availH)
      ) {
        chunks.push(currentChunk);
        currentChunk = [];
        currentHeightSum = 0;
      }
      currentChunk.push(prod);
      currentHeightSum += est;
    }
    if (currentChunk.length > 0) chunks.push(currentChunk);

    productPages = chunks.map((chunk, pgIdx) => {
      const reused = productPagesBefore[pgIdx];
      const cats = Array.from(
        new Set(chunk.map((p) => p.therapeuticCategory).filter(Boolean))
      );
      return {
        id: reused?.id || `page-org-${pgIdx + 1}`,
        name:
          cats.length === 1
            ? `Page ${pgIdx + 1} - ${cats[0]}`
            : `${namePrefix} ${pgIdx + 1}`,
        pageType: 'product' as const,
        placements: chunk.map((p) =>
          makePlacementFromProduct(p, placementByProduct.get(p.id))
        ),
        pageNumberOverride: reused?.pageNumberOverride ?? null,
        designOverride: reused?.designOverride ?? null,
        locked: reused?.locked,
      };
    });
  } else {
    const pagesWithCovers = buildPagesFromOrderedProducts(
      sortedUnlocked,
      project.pages,
      perPage,
      namePrefix
    );
    productPages = pagesWithCovers.filter((p) => !isCoverPage(p));
  }

  const orderedProducts: Product[] = [];
  const movedProducts: SmartOrganizeMovedProduct[] = [];
  const groupCounts = new Map<string, number>();

  productPages.forEach((pg, pgIdx) => {
    const toPage = pgIdx + 1;
    pg.placements.forEach((pl) => {
      const prod = prodMap.get(pl.productId);
      if (!prod) return;
      orderedProducts.push(prod);

      const grpLabel =
        primaryRule === 'dosageForm'
          ? prod.dosageForm || 'Other'
          : primaryRule === 'group'
            ? prod.subcategory || prod.therapeuticCategory || 'General'
            : prod.therapeuticCategory || 'Uncategorized';
      groupCounts.set(grpLabel, (groupCounts.get(grpLabel) || 0) + 1);

      const fromPage = beforePageMap.get(prod.id) ?? null;
      if (fromPage !== toPage) {
        movedProducts.push({
          productId: prod.id,
          productName: prod.productName,
          fromPage,
          toPage,
        });
      }
    });
  });

  const groups = Array.from(groupCounts.entries()).map(([name, count]) => ({
    name,
    count,
  }));

  return {
    totalProducts: project.products.length,
    pagesBefore,
    pagesAfter: productPages.length,
    groups,
    movedProducts,
    lockedPreservedCount: lockedPositions.length,
    proposedPages: [...frontCovers, ...productPages, ...backCovers],
    orderedProducts,
  };
}

/**
 * Builds an ephemeral non-destructive snapshot of the project containing only
 * the given filtered/sorted products paginated 4-per-page (without cover pages).
 */
export function buildFilteredProjectSnapshot(
  project: CatalogProject,
  filteredProducts: Product[]
): CatalogProject {
  const productPagesOnly = project.pages.filter(
    (p) => p.pageType !== 'front-cover' && p.pageType !== 'back-cover'
  );
  const pages = buildPagesFromOrderedProducts(
    filteredProducts,
    productPagesOnly,
    4,
    'Filtered Page'
  )
    .filter((p) => p.pageType !== 'front-cover' && p.pageType !== 'back-cover')
    .map((pg, idx) => ({
      ...pg,
      id: `filtered-page-${idx + 1}`,
    }));

  return {
    ...project,
    products: filteredProducts,
    pages,
  };
}
