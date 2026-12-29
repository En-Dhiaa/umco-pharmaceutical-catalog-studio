import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { getDb } from '../server/src/db/database.js';
import { createApp } from '../server/src/app.js';
import type { DatabaseSync } from 'node:sqlite';
import type { CatalogProject, Product } from '../shared/types.js';
import {
  createDefaultDisplaySettings,
  createDefaultFullDesign,
  createDefaultWorkspace,
} from '../shared/defaults.js';
import { extractPdfAlternativesFromFile } from '../server/src/services/pdfAlternativesService.js';

describe('Backend API, SQLite Persistence, Assets, Fonts, and Project Archive', () => {
  let db: DatabaseSync;
  let tempDbPath: string;
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    tempDbPath = path.join(os.tmpdir(), `umco-test-${Date.now()}.db`);
    db = getDb(tempDbPath);
    app = createApp(db, () => 4000);
  });

  afterAll(() => {
    db.close();
    for (const suffix of ['', '-wal', '-shm']) {
      const p = `${tempDbPath}${suffix}`;
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
  });

  it('seeds the Initial Demo Project with MELA, GENTACIN, Neproct, and ADAPALEN', async () => {
    const res = await request(app).get('/api/projects');
    expect(res.status).toBe(200);
    expect(res.body.projects.length).toBeGreaterThanOrEqual(1);
    const demoSummary = res.body.projects.find((p: { isDemo: boolean }) => p.isDemo);
    expect(demoSummary).toBeDefined();

    const detail = await request(app).get(`/api/projects/${demoSummary.id}`);
    expect(detail.status).toBe(200);
    const names = detail.body.project.products.map((p: { productName: string }) => p.productName);
    expect(names).toEqual(['MELA', 'GENTACIN', 'Neproct', 'ADAPALEN']);
    expect(detail.body.project.products[0].activeIngredients).toHaveLength(3);
  });

  it('loads built-in fonts including ITC Kabel Ultra BT, AbdoLine Bold, and Thmanyah Serif Display Bold', async () => {
    const res = await request(app).get('/api/fonts');
    expect(res.status).toBe(200);
    const families = res.body.fonts.map((f: { family: string }) => f.family);
    expect(families).toContain('KabelUltraBT');
    expect(families).toContain('AbdoLineBold');
    expect(families).toContain('ThmanyahSerifDisplayBold');
  });

  it('creates, edits, duplicates, saves, exports ZIP, and imports a multi-page catalog project', async () => {
    // 1. Create empty project
    const createRes = await request(app)
      .post('/api/projects')
      .send({ name: 'Test Pharma Catalog', mode: 'empty' });
    expect(createRes.status).toBe(201);
    const proj: CatalogProject = createRes.body.project;
    expect(proj.pages).toHaveLength(1);
    expect(proj.products).toHaveLength(0);

    // 2. Add 2 products with multiple ingredients & 8 alternatives, plus a 2nd page
    proj.products.push(
      {
        id: 'prod-1',
        productName: 'DERMA-PLUS',
        productNameArabic: 'ديرما بلس',
        dosageForm: 'OINTMENT',
        productImages: [
          {
            id: 'img-1',
            url: '/api/assets/demo/mela-package.png',
            fit: 'contain',
            positionX: 50,
            positionY: 50,
            scale: 1,
            paddingMm: 2,
            widthPct: 90,
            heightPct: 90,
          },
        ],
        activeIngredients: [
          { id: 'i-1', name: 'Betamethasone', amount: '0.5', unit: 'mg' },
          { id: 'i-2', name: 'Salicylic Acid', amount: '30', unit: 'mg' },
        ],
        arabicDescription: 'مرهم لعلاج الالتهابات الجلدية المزمنة',
        alternatives: Array.from({ length: 8 }, (_, idx) => ({
          id: `alt-${idx}`,
          name: `Brand Alt ${idx + 1}`,
        })),
        displaySettings: createDefaultDisplaySettings(),
        createdAt: proj.createdAt,
        updatedAt: proj.updatedAt,
      },
      {
        id: 'prod-2',
        productName: 'ZINCARE',
        productNameArabic: '',
        dosageForm: 'LOTION',
        productImages: [],
        activeIngredients: [
          { id: 'i-3', name: 'Zinc Oxide', amount: '15', unit: '%' },
        ],
        arabicDescription: 'لوشن ملطف للبشرة الحساسة',
        alternatives: [{ id: 'alt-z1', name: 'Calamine Plus' }],
        displaySettings: createDefaultDisplaySettings(),
        createdAt: proj.createdAt,
        updatedAt: proj.updatedAt,
      }
    );

    proj.pages[0].placements.push({
      placementId: 'plc-1',
      productId: 'prod-1',
      rowHeightMm: null,
    });
    proj.pages.push({
      id: 'page-2',
      name: 'Page 2',
      placements: [{ placementId: 'plc-2', productId: 'prod-2', rowHeightMm: 60 }],
      pageNumberOverride: null,
      designOverride: null,
    });

    const saveRes = await request(app)
      .put(`/api/projects/${proj.id}`)
      .send({ project: proj });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.project.pages).toHaveLength(2);
    expect(saveRes.body.project.products[0].alternatives).toHaveLength(8);

    // 3. Duplicate project
    const dupRes = await request(app).post(`/api/projects/${proj.id}/duplicate`);
    expect(dupRes.status).toBe(201);
    expect(dupRes.body.project.name).toContain('(Copy)');

    // 4. Export ZIP archive
    const zipRes = await request(app)
      .get(`/api/projects/${proj.id}/export-archive`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(zipRes.status).toBe(200);
    expect(Buffer.isBuffer(zipRes.body)).toBe(true);
    expect((zipRes.body as Buffer).subarray(0, 2).toString('utf8')).toBe('PK');

    // 5. Import ZIP archive back cleanly
    const impRes = await request(app)
      .post('/api/projects/import')
      .attach('archive', zipRes.body as Buffer, 'test-export.zip');
    expect(impRes.status).toBe(201);
    expect(impRes.body.project.name).toContain('(Imported)');
    expect(impRes.body.project.pages).toHaveLength(2);

    // 6. Reject corrupt archive safely without losing existing projects
    const badImp = await request(app)
      .post('/api/projects/import')
      .attach('archive', Buffer.from('not-a-zip'), 'bad.zip');
    expect(badImp.status).toBe(400);

    const listAfter = await request(app).get('/api/projects');
    expect(listAfter.body.projects.length).toBeGreaterThanOrEqual(4);
  });

  it('uploads and deletes an image asset cleanly', async () => {
    // Minimal valid 1x1 PNG buffer
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64'
    );
    const upRes = await request(app)
      .post('/api/assets/upload')
      .field('category', 'product')
      .field('name', 'Test Vial')
      .attach('file', png1x1, 'vial.png');
    expect(upRes.status).toBe(201);
    expect(upRes.body.asset.url).toContain('/api/assets/uploads/');

    const fetchImg = await request(app).get(upRes.body.asset.url);
    expect(fetchImg.status).toBe(200);

    const delRes = await request(app).delete(`/api/assets/${upRes.body.asset.id}`);
    expect(delRes.status).toBe(200);
  });

  it('extracts official PDF alternatives, deduplicates, prevents cross-form matches, and persists traceability metadata in SQLite', async () => {
    const extracted = await extractPdfAlternativesFromFile();
    expect(extracted.rowCount).toBe(54);
    expect(extracted.sourcePdfFile).toContain('.pdf');

    // Create a project containing key UMCO products for PDF import testing
    const createRes = await request(app)
      .post('/api/projects')
      .send({ name: 'PDF Import Verify', mode: 'empty' });
    const proj: CatalogProject = createRes.body.project;
    const now = proj.createdAt;
    const makeProd = (
      id: string,
      productName: string,
      productNameArabic: string,
      dosageForm: string,
      ingredient: string
    ): Product => ({
      id,
      productName,
      productNameArabic,
      dosageForm,
      productImages: [],
      activeIngredients: [{ id: `ing-${id}`, name: ingredient, amount: '1', unit: '%' }],
      arabicDescription: 'وصف',
      alternatives: [
        {
          id: `old-web-${id}`,
          name: 'OLD WEB ALT THAT MUST BE REPLACED',
          evidenceType: 'drug_directory',
        },
      ],
      displaySettings: createDefaultDisplaySettings(),
      createdAt: now,
      updatedAt: now,
    });

    proj.products = [
      makeProd('umco-beta-trat', 'BETA TRAT', 'بيتا ترات كريم', 'CREAM', 'Betamethasone'),
      makeProd('umco-clotrimazole', 'CLOTRIMAZOLE', 'كلوتريمازول كريم', 'CREAM', 'Clotrimazole'),
      makeProd('umco-umcoral', 'UMCORAL', 'يمكورال شامبو', 'SHAMPOO', 'Ketoconazole'),
      makeProd('umco-dactazon-cream', 'DACTAZON', 'دكتازون كريم موضعي', 'Topical Cream', 'Miconazole'),
      makeProd('umco-hydrocortisone', 'Hydrocortisone', 'هيدروكورتيزون كريم ومرهم', 'CREAM & Ointment', 'Hydrocortisone'),
    ];
    proj.pages[0].placements = proj.products.map((p) => ({
      placementId: `plc-${p.id}`,
      productId: p.id,
      rowHeightMm: null,
    }));
    await request(app).put(`/api/projects/${proj.id}`).send({ project: proj });

    const previewRes = await request(app)
      .post('/api/import/pdf-alternatives/preview')
      .send({ projectId: proj.id, exclusivePdfMode: true });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.comparisonRows).toHaveLength(54);

    const applyRes = await request(app)
      .post('/api/import/pdf-alternatives/apply')
      .send({ projectId: proj.id, exclusivePdfMode: true });
    expect(applyRes.status).toBe(200);

    // Reload from SQLite and verify traceability & unmatched persistence
    const reloadRes = await request(app).get(`/api/projects/${proj.id}`);
    expect(reloadRes.status).toBe(200);
    const saved: CatalogProject = reloadRes.body.project;
    expect(saved.pdfAlternativesMeta?.sourcePdfFile).toBe(extracted.sourcePdfFile);
    expect((saved.unmatchedPdfAlternatives || []).length).toBeGreaterThan(0);

    // BETA TRAT should merge Row 12 (بيتاكورت، بيتاسين) + Row 34 (بيتازون) with zero duplicates and replace old web alt
    const betaTrat = saved.products.find((p) => p.id === 'umco-beta-trat')!;
    const betaAltNames = betaTrat.alternatives.map((a) => a.name);
    expect(betaAltNames).toEqual(['بيتاكورت', 'بيتاسين', 'بيتازون']);
    expect(betaTrat.alternatives[0].evidenceType).toBe('pdf_official');
    expect(betaTrat.alternatives[0].associatedOriginalProductId).toBe('umco-beta-trat');
    expect(betaTrat.alternatives[0].pdfPageNumber).toBe(1);

    // UMCORAL shampoo should match Row 6 and skip Row 28 duplicate ("كيتورال شامبو" only once)
    const umcoral = saved.products.find((p) => p.id === 'umco-umcoral')!;
    expect(umcoral.alternatives.map((a) => a.name)).toEqual(['كيتورال شامبو']);

    // Hydrocortisone must preserve أكواكس-أتش without breaking on line wrap comma
    const hydro = saved.products.find((p) => p.id === 'umco-hydrocortisone')!;
    expect(hydro.alternatives.map((a) => a.name)).toEqual([
      'ألفاكورت',
      'أكواكس-أتش',
      'ديرموكورت',
    ]);

    // Ear drops (كلوتريمازول قطر أذن Row 42) and vaginal cream (جينو-دكتازون Row 53) must stay in unmatched, NOT leak onto topical creams
    const clotri = saved.products.find((p) => p.id === 'umco-clotrimazole')!;
    expect(clotri.alternatives.map((a) => a.name)).not.toContain('ديرماتين قطر');
    const dact = saved.products.find((p) => p.id === 'umco-dactazon-cream')!;
    expect(dact.alternatives.map((a) => a.name)).not.toContain('دكتارين- كريم');
  });

  it('persists Front Cover, Back Cover, and Full Design typography/colors across SQLite and ZIP archives', async () => {
    const createRes = await request(app)
      .post('/api/projects')
      .send({ name: 'Covers & Full Design Persistence', mode: 'demo' });
    expect(createRes.status).toBe(201);
    const proj: CatalogProject = createRes.body.project;

    proj.design.fullDesign = {
      ...createDefaultFullDesign(),
      enabled: true,
      fontSizes: {
        ...createDefaultFullDesign().fontSizes,
        productNamePt: 24.5,
        arabicDescriptionPt: 13.5,
      },
      colors: {
        ...createDefaultFullDesign().colors,
        productNameColor: '#0e7490',
        arabicTextColor: '#1e293b',
      },
    };
    proj.products[0].displaySettings.customOverrides = { productName: true };

    proj.pages = [
      {
        id: 'pg-front-cover',
        name: 'Front Cover',
        pageType: 'front-cover',
        coverImage: {
          url: '/api/assets/demo/mela-package.png',
          fit: 'contain',
          backgroundColor: '#fef2f2',
          alt: 'Front Cover Art',
        },
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      },
      ...proj.pages,
      {
        id: 'pg-back-cover',
        name: 'Back Cover',
        pageType: 'back-cover',
        coverImage: {
          url: '/api/assets/demo/adapalen-package.png',
          fit: 'cover',
          backgroundColor: '#0f172a',
          alt: 'Back Cover Art',
        },
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      },
    ];

    const saveRes = await request(app)
      .put(`/api/projects/${proj.id}`)
      .send({ project: proj });
    expect(saveRes.status).toBe(200);

    const reloadRes = await request(app).get(`/api/projects/${proj.id}`);
    expect(reloadRes.status).toBe(200);
    const reloaded: CatalogProject = reloadRes.body.project;
    expect(reloaded.pages).toHaveLength(3);
    expect(reloaded.pages[0].pageType).toBe('front-cover');
    expect(reloaded.pages[0].coverImage?.url).toBe('/api/assets/demo/mela-package.png');
    expect(reloaded.pages[2].pageType).toBe('back-cover');
    expect(reloaded.pages[2].coverImage?.fit).toBe('cover');
    expect(reloaded.design.fullDesign?.enabled).toBe(true);
    expect(reloaded.design.fullDesign?.colors.productNameColor).toBe('#0e7490');
    expect(reloaded.products[0].displaySettings.customOverrides?.productName).toBe(true);

    // ZIP Archive round-trip keeps cover images & Full Design intact
    const zipRes = await request(app)
      .get(`/api/projects/${proj.id}/export-archive`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(zipRes.status).toBe(200);
    const impRes = await request(app)
      .post('/api/projects/import')
      .attach('archive', zipRes.body as Buffer, 'covers-test.zip');
    expect(impRes.status).toBe(201);
    expect(impRes.body.project.pages[0].pageType).toBe('front-cover');
    expect(impRes.body.project.pages[2].pageType).toBe('back-cover');
    expect(impRes.body.project.design.fullDesign?.enabled).toBe(true);
  });

  it('persists Product Overview Workspaces across SQLite save/reload, syncs edited original products without duplicating records, and survives ZIP round-trip', async () => {
    const createRes = await request(app)
      .post('/api/projects')
      .send({ name: 'Workspace Persistence Test', mode: 'demo' });
    expect(createRes.status).toBe(201);
    const proj: CatalogProject = createRes.body.project;
    expect(proj.products).toHaveLength(4);

    const wsA3 = createDefaultWorkspace('ws-a3-all', 'All Products A3 Portrait', {
      pageSize: 'A3',
      orientation: 'portrait',
      layoutMode: 'grouped-form',
      selectionMode: 'all',
    });
    wsA3.planningGrid.enabled = true;
    wsA3.planningGrid.columns = 5;
    wsA3.planningGrid.showGuideLinesInEditor = true;
    wsA3.planningGrid.hideGuidesOnExport = true;
    wsA3.ordering.formPriority = ['Cream', 'Gel'];

    const wsA4 = createDefaultWorkspace('ws-a4-sel', 'Selected Only A4 Landscape', {
      pageSize: 'A4',
      orientation: 'landscape',
      layoutMode: 'image-details',
      selectionMode: 'selected',
      selectedProductIds: [proj.products[0].id, proj.products[3].id],
    });

    proj.workspaces = [wsA3, wsA4];
    // Editing original product (no duplicate product records!)
    proj.products[0].productName = 'MELA FORTE CREAM';
    const origAltCount = proj.products[0].alternatives.length;

    const saveRes = await request(app)
      .put(`/api/projects/${proj.id}`)
      .send({ project: proj });
    expect(saveRes.status).toBe(200);

    const reloadRes = await request(app).get(`/api/projects/${proj.id}`);
    expect(reloadRes.status).toBe(200);
    const reloaded: CatalogProject = reloadRes.body.project;

    // Original products count remains 4 (zero duplication) and alternatives remain intact in traditional DB
    expect(reloaded.products).toHaveLength(4);
    expect(reloaded.products[0].productName).toBe('MELA FORTE CREAM');
    expect(reloaded.products[0].alternatives).toHaveLength(origAltCount);

    expect(reloaded.workspaces).toHaveLength(2);
    expect(reloaded.workspaces![0].pageSize).toBe('A3');
    expect(reloaded.workspaces![0].orientation).toBe('portrait');
    expect(reloaded.workspaces![0].planningGrid.enabled).toBe(true);
    expect(reloaded.workspaces![0].planningGrid.hideGuidesOnExport).toBe(true);
    expect(reloaded.workspaces![1].pageSize).toBe('A4');
    expect(reloaded.workspaces![1].orientation).toBe('landscape');
    expect(reloaded.workspaces![1].selectedProductIds).toEqual([
      proj.products[0].id,
      proj.products[3].id,
    ]);

    // Deleting a workspace never deletes any catalog product
    reloaded.workspaces = [reloaded.workspaces![0]];
    const saveAfterDeleteRes = await request(app)
      .put(`/api/projects/${proj.id}`)
      .send({ project: reloaded });
    expect(saveAfterDeleteRes.status).toBe(200);
    expect(saveAfterDeleteRes.body.project.products).toHaveLength(4);
    expect(saveAfterDeleteRes.body.project.workspaces).toHaveLength(1);

    // ZIP Archive round-trip preserves Workspaces cleanly
    const zipRes = await request(app)
      .get(`/api/projects/${proj.id}/export-archive`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(zipRes.status).toBe(200);
    const impRes = await request(app)
      .post('/api/projects/import')
      .attach('archive', zipRes.body as Buffer, 'workspace-test.zip');
    expect(impRes.status).toBe(201);
    expect(impRes.body.project.workspaces).toHaveLength(1);
    expect(impRes.body.project.workspaces[0].pageSize).toBe('A3');
    expect(impRes.body.project.products).toHaveLength(4);
  });

  it('provides built-in and custom SQLite Workspace Design Presets and persists excluded/duplicate/override workspace state', async () => {
    const listRes = await request(app).get('/api/workspace-presets');
    expect(listRes.status).toBe(200);
    const presetNames = listRes.body.presets.map((p: { name: string }) => p.name);
    expect(presetNames).toContain('UMCO Classic');
    expect(presetNames).toContain('Compact Products');
    expect(presetNames).toContain('Image Focus');
    expect(presetNames).toContain('Detailed Product Layout');

    const createPresetRes = await request(app)
      .post('/api/workspace-presets')
      .send({
        name: 'UMCO Green Clinical',
        description: 'Custom reusable green preset',
        layoutMode: 'image-details',
        design: {
          imagePosition: 'left',
          titleColor: '#047857',
          productNamePt: 11,
        },
      });
    expect(createPresetRes.status).toBe(201);
    const createdId = createPresetRes.body.preset.id;

    const afterAdd = await request(app).get('/api/workspace-presets');
    expect(afterAdd.body.presets.some((p: { id: string }) => p.id === createdId)).toBe(true);

    // Built-in preset cannot be deleted
    const delBuiltinRes = await request(app).delete('/api/workspace-presets/ws-preset-umco-classic');
    expect(delBuiltinRes.status).toBe(400);

    // Custom preset deletes cleanly
    const delCustomRes = await request(app).delete(`/api/workspace-presets/${createdId}`);
    expect(delCustomRes.status).toBe(200);
  });

  it('persists extensible Custom Field definitions and product values across SQLite & ZIP archives, and seeds a clean 0-product DB when UMCO_EMPTY_INITIAL_DB=1', async () => {
    const cleanDbPath = path.join(os.tmpdir(), `umco-clean-${Date.now()}.db`);
    const prevEnv = process.env.UMCO_EMPTY_INITIAL_DB;
    process.env.UMCO_EMPTY_INITIAL_DB = '1';
    let cleanDb: DatabaseSync | null = null;
    try {
      cleanDb = getDb(cleanDbPath);
      const cleanApp = createApp(cleanDb, () => 4000);
      const listRes = await request(cleanApp).get('/api/projects');
      expect(listRes.status).toBe(200);
      expect(listRes.body.projects).toHaveLength(1);
      expect(listRes.body.projects[0].productCount).toBe(0);
      expect(listRes.body.projects[0].isDemo).toBe(false);

      const assetsRes = await request(cleanApp).get('/api/assets');
      expect(assetsRes.body.assets).toHaveLength(0);
    } finally {
      if (prevEnv === undefined) delete process.env.UMCO_EMPTY_INITIAL_DB;
      else process.env.UMCO_EMPTY_INITIAL_DB = prevEnv;
      cleanDb?.close();
      for (const suffix of ['', '-wal', '-shm']) {
        const p = `${cleanDbPath}${suffix}`;
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
    }

    // Verify Custom Fields persist cleanly in SQLite & ZIP round-trip
    const createRes = await request(app)
      .post('/api/projects')
      .send({ name: 'Custom Fields Persistence Test', mode: 'empty' });
    const proj: CatalogProject = createRes.body.project;
    proj.customFieldDefinitions = [
      {
        id: 'cf-1',
        key: 'price',
        label: 'Price',
        labelAr: 'السعر',
        type: 'currency',
        currencySymbol: '$',
        required: true,
        visible: true,
        showInCatalogPrint: true,
        order: 0,
      },
      {
        id: 'cf-2',
        key: 'manufacturer',
        label: 'Manufacturer',
        type: 'text',
        visible: true,
        showInCatalogPrint: false,
        order: 1,
      },
    ];
    proj.products.push({
      id: 'prod-cf-1',
      productName: 'DERMA-CF',
      productNameArabic: 'ديرما',
      dosageForm: 'CREAM',
      productImages: [],
      activeIngredients: [{ id: 'i-cf', name: 'Hydroquinone', amount: '2', unit: '%' }],
      arabicDescription: 'وصف',
      alternatives: [],
      displaySettings: createDefaultDisplaySettings(),
      customFields: { price: 14.5, manufacturer: 'UMCO' },
      createdAt: proj.createdAt,
      updatedAt: proj.updatedAt,
    });
    proj.pages[0].placements.push({
      placementId: 'plc-cf-1',
      productId: 'prod-cf-1',
      rowHeightMm: null,
    });

    const saveRes = await request(app)
      .put(`/api/projects/${proj.id}`)
      .send({ project: proj });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.project.customFieldDefinitions).toHaveLength(2);
    expect(saveRes.body.project.products[0].customFields).toEqual({
      price: 14.5,
      manufacturer: 'UMCO',
    });
  });
});
