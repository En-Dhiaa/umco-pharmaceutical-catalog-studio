import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../shared/defaults.js';
import {
  analyzePageLayout,
  computePageDisplayNumber,
} from '../client/src/utils/layoutEngine.js';
import {
  buildFilteredProjectSnapshot,
  buildPagesFromOrderedProducts,
  classifyProductForms,
  filterProducts,
  getAvailableFilters,
  sortProducts,
} from '../client/src/utils/productFiltering.js';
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
});
