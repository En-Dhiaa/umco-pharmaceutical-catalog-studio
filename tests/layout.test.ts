import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../shared/defaults.js';
import {
  analyzePageLayout,
  computeBookPageDisplayNumber,
  computePageDisplayNumber,
  normalizeBookPageOrder,
} from '../client/src/utils/layoutEngine.js';
import {
  resolveColumnHeadingStyles,
  resolveFooterStyles,
  resolveHeaderStyles,
  resolveProductStyles,
} from '../client/src/utils/fullDesignResolver.js';
import { createDefaultFullDesign } from '../shared/defaults.js';
import {
  buildFilteredProjectSnapshot,
  buildPagesFromOrderedProducts,
  buildSmartOrganizePlan,
  classifyProductForms,
  filterProducts,
  getAvailableFilters,
  sortProducts,
} from '../client/src/utils/productFiltering.js';
import {
  buildWorkspaceLayoutPlan,
  classifyWorkspaceExactForm,
  getDynamicWorkspaceForms,
  resolveOrderedWorkspaceDisplayItems,
  resolveOrderedWorkspaceProducts,
} from '../client/src/utils/workspaceEngine.js';
import { useToastStore } from '../client/src/store/toastStore.js';
import { playSound } from '../client/src/utils/sound.js';
import {
  createDefaultWorkspace,
  getWorkspaceDimensionsMm,
} from '../shared/defaults.js';
import type { Product } from '../shared/types.js';

describe('Page Layout Engine & Automatic Page Numbering', () => {
  it('fits the 4 demo products cleanly inside A4 without page overflow', () => {
    const demo = createDemoProject();
    const analysis = analyzePageLayout(demo, demo.pages[0]);

    expect(analysis.rows).toHaveLength(4);
    expect(analysis.isPageOverflowing).toBe(false);
    expect(analysis.availableBodyHeightMm).toBeGreaterThan(220);
    expect(analysis.totalAllocatedHeightMm).toBeLessThanOrEqual(
      analysis.availableBodyHeightMm + 1
    );
  });

  it('detects page overflow when too many products or tall manual heights are added', () => {
    const demo = createDemoProject();
    // Duplicate placements to simulate 9 products on one page
    demo.pages[0].placements = [
      ...demo.pages[0].placements,
      ...demo.pages[0].placements.map((pl, idx) => ({
        ...pl,
        placementId: `extra-${idx}`,
        rowHeightMm: 45,
      })),
    ];

    const analysis = analyzePageLayout(demo, demo.pages[0]);
    expect(analysis.isPageOverflowing).toBe(true);
    expect(analysis.overflowAmountMm).toBeGreaterThan(0);
    expect(analysis.suggestions.length).toBeGreaterThan(0);
  });

  it('supports equal-height mode and detects tight alternative cell overflow', () => {
    const demo = createDemoProject();
    demo.design.rowMode = 'equal';
    demo.products[0].alternatives = Array.from({ length: 24 }, (_, i) => ({
      id: `many-${i}`,
      name: `Long Alternative Name ${i + 1}`,
    }));

    const analysis = analyzePageLayout(demo, demo.pages[0]);
    expect(analysis.rows[0].alternativeOverflowRisk).toBe(true);
  });

  it('computes automatic two-digit, standard, custom-start, and manual override page numbers', () => {
    const demo = createDemoProject();
    expect(computePageDisplayNumber(demo.pages[0], 0, demo.design)).toBe('01');
    expect(computePageDisplayNumber(demo.pages[0], 3, demo.design)).toBe('04');

    demo.design.footer.pageNumberBadge.startNumber = 5;
    expect(computePageDisplayNumber(demo.pages[0], 0, demo.design)).toBe('05');

    demo.design.footer.pageNumberBadge.format = 'standard';
    expect(computePageDisplayNumber(demo.pages[0], 0, demo.design)).toBe('5');

    demo.pages[0].pageNumberOverride = 'A-1';
    expect(computePageDisplayNumber(demo.pages[0], 0, demo.design)).toBe('A-1');
  });

  it('classifies dosage forms accurately, filters/searches Arabic & English, and builds non-destructive 4-per-page views', () => {
    const demo = createDemoProject();
    const makeProd = (
      id: string,
      productName: string,
      productNameArabic: string,
      dosageForm: string,
      therapeuticCategory: string,
      altName = ''
    ): Product => ({
      ...structuredClone(demo.products[0]),
      id,
      productName,
      productNameArabic,
      dosageForm,
      therapeuticCategory,
      subcategory: 'Sub',
      alternatives: altName ? [{ id: `alt-${id}`, name: altName, status: 'approved' }] : [],
    });

    const prods: Product[] = [
      makeProd('p-cream', 'MELA', 'ميلا كريم', 'CREAM', 'Dermatology & Skin Care', 'بيبانثين'),
      makeProd('p-gel', 'ADAPALEN', 'أدابالين جل', 'Gel', 'Dermatology & Skin Care', 'أكنيسكيف جل'),
      makeProd('p-spray', 'LIDOPAIN Spray', 'ليدوبين بخاخ', 'Spray 60 ml', 'Oral & Dental Care'),
      makeProd('p-sol', 'LACTI WASH', 'لاكتي ووش غسول مهبلي', 'Solution 200 ml', 'Gynecology & Intimate Care'),
      makeProd('p-vcream', 'GYNO-TCZOL', 'جينو تكوزول كريم مهبلي', 'Vaginal Cream 20 gm', 'Gynecology & Intimate Care'),
      makeProd('p-dual', 'Facid', 'فاسيد كريم ومرهم', 'CREAM & Ointment 15 gm.', 'Dermatology & Skin Care', 'فيوسيدين كريم'),
    ];

    expect(classifyProductForms(prods[0])).toEqual(['cream']);
    expect(classifyProductForms(prods[1])).toEqual(['gel']);
    expect(classifyProductForms(prods[2])).toEqual(['spray']);
    expect(classifyProductForms(prods[3])).toEqual(['solution']);
    expect(classifyProductForms(prods[4])).toEqual(['vaginal_cream']);
    expect(classifyProductForms(prods[5])).toContain('cream');
    expect(classifyProductForms(prods[5])).toContain('ointment');

    // Non-empty dynamic buckets only
    const avail = getAvailableFilters(prods);
    const formKeys = avail.forms.map((f) => f.key);
    expect(formKeys).not.toContain('drops');
    expect(formKeys).toContain('cream');
    expect(formKeys).toContain('spray');

    // Cream filter excludes sprays, solutions, gels, and vaginal cream
    const creams = filterProducts(prods, { formCategory: 'cream' }).map((p) => p.id);
    expect(creams).toEqual(['p-cream', 'p-dual']);

    // Combined filter: Dermatology & Skin Care + Gel
    const dermGels = filterProducts(prods, {
      therapeuticCategory: 'Dermatology & Skin Care',
      formCategory: 'gel',
    }).map((p) => p.id);
    expect(dermGels).toEqual(['p-gel']);

    // Arabic search across alternatives & Arabic name
    expect(filterProducts(prods, { query: 'فيوسيدين' }).map((p) => p.id)).toEqual(['p-dual']);
    expect(filterProducts(prods, { query: 'بخاخ' }).map((p) => p.id)).toEqual(['p-spray']);

    // Sorting Z-A and pagination into 4-per-page without mutating saved project
    const sortedDesc = sortProducts(prods, 'nameDesc').map((p) => p.productName);
    expect(sortedDesc[0]).toBe('MELA');

    const proj = {
      ...demo,
      products: prods,
      originalProductOrder: prods.map((p) => p.id),
      pages: buildPagesFromOrderedProducts(prods, [], 4),
    };
    expect(proj.pages).toHaveLength(2);
    expect(proj.pages[0].placements).toHaveLength(4);
    expect(proj.pages[1].placements).toHaveLength(2);

    const filteredSnap = buildFilteredProjectSnapshot(proj, filterProducts(prods, { formCategory: 'cream' }));
    expect(filteredSnap.products).toHaveLength(2);
    expect(filteredSnap.pages).toHaveLength(1);
    // Saved project remains intact with all 6 products
    expect(proj.products).toHaveLength(6);
  });

  it('keeps Front Cover and Back Cover independent from product page numbering, organization, and Full Design overrides', () => {
    const demo = createDemoProject();
    const pagesWithCovers = normalizeBookPageOrder([
      ...demo.pages,
      {
        id: 'cover-back',
        name: 'Back Cover',
        pageType: 'back-cover',
        coverImage: {
          url: '/api/assets/demo/adapalen-package.png',
          fit: 'contain',
          backgroundColor: '#ffffff',
        },
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      },
      {
        id: 'cover-front',
        name: 'Front Cover',
        pageType: 'front-cover',
        coverImage: {
          url: '/api/assets/demo/mela-package.png',
          fit: 'contain',
          backgroundColor: '#ffffff',
        },
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      },
    ]);

    expect(pagesWithCovers[0].pageType).toBe('front-cover');
    expect(pagesWithCovers[1].pageType ?? 'product').toBe('product');
    expect(pagesWithCovers[2].pageType).toBe('back-cover');

    // Covers must not emit page numbers or increment product page numbering
    expect(computeBookPageDisplayNumber(pagesWithCovers, 0, demo.design)).toBe('');
    expect(computeBookPageDisplayNumber(pagesWithCovers, 1, demo.design)).toBe('01');
    expect(computeBookPageDisplayNumber(pagesWithCovers, 2, demo.design)).toBe('');

    // Rebuilding product pages preserves Front Cover at start and Back Cover at end
    const reorganized = buildPagesFromOrderedProducts(demo.products, pagesWithCovers, 4);
    expect(reorganized[0].id).toBe('cover-front');
    expect(reorganized[reorganized.length - 1].id).toBe('cover-back');

    // Filtered views never leak cover pages
    const filtered = buildFilteredProjectSnapshot(
      { ...demo, pages: reorganized },
      demo.products.slice(0, 2)
    );
    expect(filtered.pages).toHaveLength(1);
    expect(filtered.pages[0].pageType).toBe('product');

    // Full Design resolution & reversible Custom Overrides
    const prod = structuredClone(demo.products[0]);
    const design = structuredClone(demo.design);
    design.fullDesign = {
      ...createDefaultFullDesign(),
      enabled: true,
      fonts: {
        unifiedFontFamily: 'Cairo',
        arabicGlobalFont: 'AbdoLineBold',
        englishGlobalFont: 'KabelUltraBT',
      },
      fontSizes: {
        productNamePt: 26,
        mainHeadingPt: 25,
        subHeadingPt: 13,
        ingredientNamePt: 10.5,
        ingredientQuantityPt: 8.5,
        arabicDescriptionPt: 14,
        otherTextPt: 11,
        footerTextPt: 9,
      },
      colors: {
        globalTextColor: '#1e293b',
        productNameColor: '#0f766e',
        headingColor: '#0369a1',
        arabicTextColor: '#334155',
        ingredientColor: '#4338ca',
      },
    };

    const resolvedGlobal = resolveProductStyles(prod, design);
    expect(resolvedGlobal.nameFontSizePt).toBe(26);
    expect(resolvedGlobal.nameColor).toBe('#0f766e');
    expect(resolvedGlobal.ingredientNameFontSizePt).toBe(10.5);
    expect(resolvedGlobal.ingredientQtyFontSizePt).toBe(8.5);
    expect(resolvedGlobal.arabicDescColor).toBe('#334155');
    expect(resolvedGlobal.alternativeFontSizePt).toBe(11);
    expect(resolvedGlobal.nameFontFamily).toBe('Cairo');
    expect(resolveHeaderStyles(design).arabicColor).toBe('#0369a1');
    expect(resolveColumnHeadingStyles(design).color).toBe('#1e293b');
    expect(resolveFooterStyles(design).fontSizePt).toBe(9);

    // Individual Custom Override isolates element cleanly
    prod.displaySettings.nameColor = '#be123c';
    prod.displaySettings.nameFontSizePt = 19;
    prod.displaySettings.customOverrides = { productName: true };
    const resolvedOverride = resolveProductStyles(prod, design);
    expect(resolvedOverride.nameColor).toBe('#be123c');
    expect(resolvedOverride.nameFontSizePt).toBe(19);
    expect(resolvedOverride.arabicDescColor).toBe('#334155');

    // Disabling Custom Override returns element automatically to Full Design
    prod.displaySettings.customOverrides = { productName: false };
    const resolvedReverted = resolveProductStyles(prod, design);
    expect(resolvedReverted.nameColor).toBe('#0f766e');
    expect(resolvedReverted.nameFontSizePt).toBe(26);
  });
});

describe('Product Overview Workspace Engine', () => {
  it('computes exact A3/A4 Portrait and Landscape print dimensions', () => {
    expect(getWorkspaceDimensionsMm('A3', 'portrait')).toEqual({
      widthMm: 297,
      heightMm: 420,
    });
    expect(getWorkspaceDimensionsMm('A3', 'landscape')).toEqual({
      widthMm: 420,
      heightMm: 297,
    });
    expect(getWorkspaceDimensionsMm('A4', 'portrait')).toEqual({
      widthMm: 210,
      heightMm: 297,
    });
    expect(getWorkspaceDimensionsMm('A4', 'landscape')).toEqual({
      widthMm: 297,
      heightMm: 210,
    });
  });

  it('keeps distinct pharmaceutical forms separate and sorts strictly by dynamic priority', () => {
    const demo = createDemoProject();
    // Add Ointment, Spray, Drops, Vaginal Cream, Oral Gel to verify distinct separation
    const extraForms: Product[] = [
      { ...demo.products[0], id: 'p-oint', productName: 'Z-OINT', dosageForm: 'OINTMENT' },
      { ...demo.products[0], id: 'p-spray', productName: 'B-SPRAY', dosageForm: 'SPRAY' },
      { ...demo.products[0], id: 'p-drops', productName: 'A-DROPS', dosageForm: 'DROPS' },
      { ...demo.products[0], id: 'p-oral', productName: 'C-ORAL', dosageForm: 'ORAL GEL' },
      { ...demo.products[0], id: 'p-vag', productName: 'D-VAG', dosageForm: 'VAGINAL CREAM' },
    ];
    demo.products.push(...extraForms);

    const dynamicForms = getDynamicWorkspaceForms(demo.products);
    expect(dynamicForms).toEqual(
      expect.arrayContaining([
        'Cream',
        'Gel',
        'Ointment',
        'Spray',
        'Drops',
        'Oral Gel',
        'Vaginal Cream',
      ])
    );

    const ws = createDefaultWorkspace('ws-prio', 'Priority Test', {
      pageSize: 'A3',
      orientation: 'landscape',
      selectionMode: 'all',
    });
    ws.ordering.mode = 'form-priority';
    ws.ordering.formPriority = ['Gel', 'Drops', 'Cream', 'Ointment'];

    const ordered = resolveOrderedWorkspaceProducts(demo, ws);
    const orderedForms = ordered.map((p) => classifyWorkspaceExactForm(p));
    // Gels come first, then Drops, then Creams, then Ointments!
    expect(orderedForms.indexOf('Gel')).toBeLessThan(orderedForms.indexOf('Drops'));
    expect(orderedForms.indexOf('Drops')).toBeLessThan(orderedForms.indexOf('Cream'));
    expect(orderedForms.indexOf('Cream')).toBeLessThan(orderedForms.indexOf('Ointment'));
  });

  it('supports Include All Products vs Selected Products Only and preserves all products under capacity overflow', () => {
    const demo = createDemoProject();
    // Clone to 32 products on A4 portrait single-page to trigger readable scaling + capacity banner
    const expanded: Product[] = [];
    for (let i = 0; i < 8; i++) {
      for (const p of demo.products) {
        expanded.push({
          ...p,
          id: `${p.id}-${i}`,
          productName: `${p.productName} ${i + 1}`,
        });
      }
    }
    demo.products = expanded;

    const singleWs = createDefaultWorkspace('ws-cap', 'Single Sheet A4', {
      pageSize: 'A4',
      orientation: 'portrait',
      pageDistribution: 'single-page',
      selectionMode: 'all',
    });

    const singlePlan = buildWorkspaceLayoutPlan(demo, singleWs);
    expect(singlePlan.products).toHaveLength(32);
    expect(singlePlan.pages).toHaveLength(1);
    expect(singlePlan.pages[0].products).toHaveLength(32);
    expect(singlePlan.capacity.isOverflowingSinglePage).toBe(true);
    expect(singlePlan.capacity.appliedScaleFactor).toBeGreaterThanOrEqual(0.56);
    expect(singlePlan.capacity.suggestions.length).toBeGreaterThanOrEqual(3);

    // Selected-only mode includes strictly chosen references
    const selectedWs = createDefaultWorkspace('ws-sel', 'Selected Only', {
      pageSize: 'A4',
      orientation: 'landscape',
      selectionMode: 'selected',
      selectedProductIds: [expanded[0].id, expanded[3].id],
    });
    const selectedPlan = buildWorkspaceLayoutPlan(demo, selectedWs);
    expect(selectedPlan.products.map((p) => p.id)).toEqual([
      expanded[0].id,
      expanded[3].id,
    ]);

    // Multi-page distribution splits all 32 products without dropping any
    const multiWs = {
      ...singleWs,
      pageDistribution: 'multi-page' as const,
    };
    const multiPlan = buildWorkspaceLayoutPlan(demo, multiWs);
    expect(multiPlan.pages.length).toBeGreaterThan(1);
    const totalDistributed = multiPlan.pages.reduce(
      (sum, pg) => sum + pg.products.length,
      0
    );
    expect(totalDistributed).toBe(32);
  });

  it('handles Workspace display duplicates and non-destructive exclusions cleanly without altering original DB records', () => {
    const demo = createDemoProject();
    expect(demo.products).toHaveLength(4);
    const p1 = demo.products[0];
    const p2 = demo.products[1];

    const ws = createDefaultWorkspace('ws-ops', 'Operations Test', {
      selectionMode: 'all',
      excludedProductIds: [p2.id],
      duplicatedCards: [
        { instanceId: 'wdup-001', productId: p1.id, insertAfterKey: p1.id },
      ],
    });

    const items = resolveOrderedWorkspaceDisplayItems(demo, ws);
    // 4 original - 1 excluded + 1 display duplicate = 4 display items, while demo.products stays strictly 4!
    expect(demo.products).toHaveLength(4);
    expect(items).toHaveLength(4);
    expect(items.some((it) => it.product.id === p2.id)).toBe(false);
    expect(items.filter((it) => it.product.id === p1.id)).toHaveLength(2);
    expect(items.find((it) => it.isDuplicate)?.instanceKey).toBe('wdup-001');

    // Restoring excluded product brings it back seamlessly
    ws.excludedProductIds = [];
    const restoredItems = resolveOrderedWorkspaceDisplayItems(demo, ws);
    expect(restoredItems.some((it) => it.product.id === p2.id)).toBe(true);
    expect(restoredItems).toHaveLength(5);
  });

  it('caps toast notifications at 4, sets proper default durations, and keeps playSound SSR-safe', () => {
    const store = useToastStore.getState();
    store.clear();

    const ids: string[] = [];
    for (let i = 1; i <= 6; i++) {
      ids.push(
        store.push({
          kind: i === 6 ? 'error' : 'success',
          title: `Toast ${i}`,
          durationMs: 0,
        })
      );
    }

    const active = useToastStore.getState().toasts;
    expect(active).toHaveLength(4);
    expect(active.map((t) => t.title)).toEqual([
      'Toast 3',
      'Toast 4',
      'Toast 5',
      'Toast 6',
    ]);

    const errToast = store.push({ kind: 'error', title: 'Network Error' });
    const infoToast = store.push({ kind: 'info', title: 'Info Notice' });
    const current = useToastStore.getState().toasts;
    expect(current.find((t) => t.id === errToast)?.durationMs).toBe(6500);
    expect(current.find((t) => t.id === infoToast)?.durationMs).toBe(3500);

    store.dismiss(errToast);
    expect(
      useToastStore.getState().toasts.some((t) => t.id === errToast)
    ).toBe(false);
    store.clear();
    expect(useToastStore.getState().toasts).toHaveLength(0);

    // Safe no-op in Node without Web Audio API
    expect(() => playSound('success')).not.toThrow();
    expect(playSound('error')).toBe(false);
  });

  it('auto-discovers arbitrary dosage forms dynamically, searches/sorts custom fields, and builds undo-safe Smart Organize plans respecting locked items', () => {
    const demo = createDemoProject();
    demo.customFieldDefinitions = [
      {
        id: 'cf-price',
        key: 'price',
        label: 'Price',
        type: 'currency',
        currencySymbol: '$',
        visible: true,
        showInCatalogPrint: true,
        order: 0,
      },
      {
        id: 'cf-sku',
        key: 'sku',
        label: 'SKU',
        type: 'text',
        visible: true,
        showInCatalogPrint: false,
        order: 1,
      },
    ];

    // Add an arbitrary new dosage form ("Suppository") & custom field values
    const extraProd: Product = {
      ...structuredClone(demo.products[0]),
      id: 'prod-supp-1',
      productName: 'PROCTO-SUPP',
      productNameArabic: 'تحميلة شرجية',
      dosageForm: 'Suppository',
      therapeuticCategory: 'Anorectal & Proctology',
      locked: true,
      customFields: { price: 8.5, sku: 'UM-990' },
    };
    demo.products[0].customFields = { price: 18, sku: 'UM-101' };
    demo.products[1].customFields = { price: 12, sku: 'UM-102' };
    demo.products[2].customFields = { price: 25, sku: 'UM-103' };
    demo.products[3].customFields = { price: 5, sku: 'UM-104' };
    demo.products.push(extraProd);
    demo.pages[0].placements.push({
      placementId: 'plc-supp-1',
      productId: extraProd.id,
      rowHeightMm: null,
      locked: true,
    });

    // Dynamic form discovery picks up "Suppository" automatically without hardcoding
    const avail = getAvailableFilters(demo.products);
    expect(avail.forms.some((f) => f.label === 'Suppository' && f.count === 1)).toBe(true);

    // Search & Sort by custom field ("UM-990" & priceAsc)
    const skuMatch = filterProducts(demo.products, { query: 'UM-990' });
    expect(skuMatch.map((p) => p.productName)).toEqual(['PROCTO-SUPP']);

    const byPrice = sortProducts(demo.products, 'priceAsc', demo);
    expect(byPrice[0].productName).toBe('ADAPALEN'); // $5 lowest
    expect(byPrice[byPrice.length - 1].productName).toBe('Neproct'); // $25 highest

    // Smart Organize Plan previews moves & keeps locked item at its exact page/slot
    const plan = buildSmartOrganizePlan(demo, {
      primaryRule: 'nameAsc',
      respectLockedPositions: true,
    });
    expect(plan.totalProducts).toBe(5);
    expect(plan.pagesAfter).toBe(2);
    expect(plan.lockedPreservedCount).toBe(1);
    expect(plan.movedProducts.length).toBeGreaterThanOrEqual(1);
  });
});
