import type {
  CatalogPage,
  CatalogProject,
  PageProductPlacement,
  Product,
} from '../../../shared/types';

export type FormFilterKey =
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
  | 'other';

export type ProductSortKey =
  | 'custom'
  | 'category'
  | 'dosageForm'
  | 'nameAsc'
  | 'nameDesc'
  | 'importOrder';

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

  if (isVaginalCream) matched.add('vaginal_cream');
  if (isOralGel) matched.add('oral_gel');
  if (isSpray) matched.add('spray');
  if (isShampoo) matched.add('shampoo');
  if (isDrops) matched.add('drops');
  if (isLotion) matched.add('lotion');
  if (isPowder) matched.add('powder');
  if (isSolution) matched.add('solution');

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
    matched.add('other');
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

  // Hide empty form buckets dynamically (keep "All Products" always)
  const forms = FORM_CATEGORY_DEFS.map((def) => ({
    ...def,
    count: def.key === 'all' ? products.length : formCounts.get(def.key) || 0,
  })).filter((item) => item.key === 'all' || item.count > 0);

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

export function sortProducts(
  products: Product[],
  sortBy: ProductSortKey,
  project?: CatalogProject,
  groupByDosageForm = false
): Product[] {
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
