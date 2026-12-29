import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';
import type { DatabaseSync } from 'node:sqlite';
import { getDb } from '../server/src/db/database.js';
import { createApp } from '../server/src/app.js';
import { createProject, getProject, saveProject } from '../server/src/services/projectService.js';
import {
  putExportSnapshot,
  runPlaywrightExport,
  runWorkspacePlaywrightExport,
} from '../server/src/services/exportService.js';

describe('Playwright Print Engine & Studio UI End-to-End Verification', () => {
  let db: DatabaseSync;
  let tempDbPath: string;
  let server: http.Server;
  let port: number;

  beforeAll(async () => {
    tempDbPath = path.join(os.tmpdir(), `umco-e2e-${Date.now()}.db`);
    db = getDb(tempDbPath);
    port = 0;
    const app = createApp(db, () => port);
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          port = addr.port;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    for (const suffix of ['', '-wal', '-shm']) {
      const p = `${tempDbPath}${suffix}`;
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
  });

  it('exports Demo PDF, 300 DPI PNG/JPG, Transparent PNG, and Custom Range Multi-Page PDF/ZIP', async () => {
    const demo = getProject(db, 'proj-umco-demo');
    expect(demo).not.toBeNull();

    // 1. Export Demo PDF
    const pdfOut = await runPlaywrightExport(
      demo!,
      {
        projectId: demo!.id,
        format: 'pdf',
        scope: 'book',
        fileName: 'umco-demo-verification',
      },
      port
    );

    expect(pdfOut.mimeType).toBe('application/pdf');
    expect(pdfOut.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfOut.buffer.length).toBeGreaterThan(20000);
    fs.writeFileSync(
      path.join(process.cwd(), 'storage', 'exports', 'demo-verify.pdf'),
      pdfOut.buffer
    );

    // 2. Export 300 DPI PNG (approx 2480 x 3508)
    const pngOut = await runPlaywrightExport(
      demo!,
      {
        projectId: demo!.id,
        format: 'png',
        scope: 'current',
        currentPageIndex: 0,
        fileName: 'umco-demo-verification',
      },
      port
    );
    expect(pngOut.mimeType).toBe('image/png');
    expect(pngOut.buffer.subarray(1, 4).toString('ascii')).toBe('PNG');
    const pngWidth = pngOut.buffer.readUInt32BE(16);
    const pngHeight = pngOut.buffer.readUInt32BE(20);
    expect(pngWidth).toBeGreaterThanOrEqual(2475);
    expect(pngWidth).toBeLessThanOrEqual(2485);
    expect(pngHeight).toBeGreaterThanOrEqual(3500);
    expect(pngHeight).toBeLessThanOrEqual(3515);
    fs.writeFileSync(
      path.join(process.cwd(), 'storage', 'exports', 'demo-verify-page-01.png'),
      pngOut.buffer
    );

    // 3. Export 300 DPI JPG
    const jpgOut = await runPlaywrightExport(
      demo!,
      {
        projectId: demo!.id,
        format: 'jpg',
        scope: 'current',
        currentPageIndex: 0,
        jpgQuality: 90,
        fileName: 'umco-demo-jpg',
      },
      port
    );
    expect(jpgOut.mimeType).toBe('image/jpeg');
    expect(jpgOut.buffer[0]).toBe(0xff);
    expect(jpgOut.buffer[1]).toBe(0xd8);

    // 4. Transparent PNG when page background is set to transparent
    const transparentProj = structuredClone(demo!);
    transparentProj.design.background.mode = 'transparent';
    const transOut = await runPlaywrightExport(
      transparentProj,
      {
        projectId: transparentProj.id,
        format: 'png',
        scope: 'current',
        currentPageIndex: 0,
        transparentBackground: true,
        fileName: 'umco-transparent',
      },
      port
    );
    expect(transOut.mimeType).toBe('image/png');
    // PNG color type byte at offset 25 should be 6 (RGBA)
    expect(transOut.buffer[25]).toBe(6);

    // 5. Multi-page stress test: long product name, long ingredients, 10 alternatives, missing image fallback
    const multiProj = structuredClone(demo!);
    const stressProduct = {
      ...structuredClone(multiProj.products[0]),
      id: 'prod-stress',
      productName: 'DERMA-MAX ULTRA REPAIR PRO LONG NAME',
      dosageForm: 'TOPICAL EMULSION GEL',
      productImages: [],
      activeIngredients: [
        {
          id: 'ing-stress-1',
          name: 'Hydrocortisone Butyrate Micronized Complex Extended Formula',
          amount: '125.5',
          unit: 'mg/g',
        },
        {
          id: 'ing-stress-2',
          name: 'Dexpanthenol & Ceramide NP Barrier Complex',
          amount: '50',
          unit: 'mg',
        },
      ],
      arabicDescription: 'تركيبة طبية متطورة لعلاج التهابات الجلد وتجديد البشرة الحساسة',
      alternatives: Array.from({ length: 10 }, (_, idx) => ({
        id: `alt-st-${idx}`,
        name: `Alternative Brand ${idx + 1}`,
      })),
    };
    multiProj.products.push(stressProduct);
    multiProj.pages.push({
      id: 'page-2-test',
      name: 'Page 2 Stress Test',
      placements: [
        {
          placementId: 'plc-stress-1',
          productId: stressProduct.id,
          rowHeightMm: null,
        },
      ],
      pageNumberOverride: null,
      designOverride: null,
    });

    const rangePdf = await runPlaywrightExport(
      multiProj,
      {
        projectId: multiProj.id,
        format: 'pdf',
        scope: 'range',
        pageRange: '2',
        fileName: 'umco-page2',
      },
      port
    );
    expect(rangePdf.mimeType).toBe('application/pdf');
    expect(rangePdf.pageCount).toBe(1);

    const zipOut = await runPlaywrightExport(
      multiProj,
      {
        projectId: multiProj.id,
        format: 'images-zip',
        scope: 'book',
        fileName: 'umco-multi',
      },
      port
    );
    expect(zipOut.mimeType).toBe('application/zip');
    expect(zipOut.pageCount).toBe(2);
    expect(zipOut.buffer.subarray(0, 2).toString('utf8')).toBe('PK');
  });

  it('renders interactive Studio UI, Inspector, Design Settings, Book Preview, and Mobile view without errors', async () => {
    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    const browser = await chromium.launch({
      headless: true,
      ...(fs.existsSync(chromePath) ? { executablePath: chromePath } : {}),
    });

    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];

    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('main.canvas-stage .catalog-print-page', { timeout: 15000 });

      // Verify MELA heading is rendered inside the A4 page
      const pageText = await page.textContent('main.canvas-stage .catalog-print-page');
      expect(pageText).toContain('MELA');
      expect(pageText).toContain('منتجات يمكو فارم للعناية بالصحة والجلد');

      // Click on MELA row -> verify Right Properties Panel opens Product Inspector
      await page.locator('main.canvas-stage .catalog-prod-name', { hasText: 'MELA' }).click();
      const panelHeading = await page.textContent('.right-panel-header');
      expect(panelHeading).toContain('MELA');

      // Switch sidebar tabs: Products, Assets, Templates, Pages
      await page.locator('.sidebar-tab-btn', { hasText: 'Products' }).click();
      await page.locator('.sidebar-tab-btn', { hasText: 'Assets' }).click();
      await page.locator('.sidebar-tab-btn', { hasText: 'Templates' }).click();
      await page.locator('.sidebar-tab-btn', { hasText: 'Pages' }).click();

      // Open Design Settings modal via categorized Design menu and close it
      await page.click('[data-testid="catalog-menu-design"]');
      await page.locator('button', { hasText: 'Design Settings' }).click();
      await page.waitForSelector('.modal-card');
      await page.locator('.modal-footer button', { hasText: 'Done' }).click();

      // Navigate to Book Preview via categorized View menu
      await page.click('[data-testid="catalog-menu-view"]');
      await page.locator('button', { hasText: 'Book Preview' }).click();
      await page.waitForSelector('.book-preview-grid');

      // Verify Mobile viewport preserves A4 aspect ratio on printed card
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('main.canvas-stage .catalog-print-page');
      const box = await page.locator('main.canvas-stage .catalog-print-page').boundingBox();
      expect(box).not.toBeNull();
      const ratio = box!.width / box!.height;
      // Exact A4 ratio is 210 / 297 = 0.707
      expect(ratio).toBeGreaterThan(0.69);
      expect(ratio).toBeLessThan(0.72);

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    } finally {
      await browser.close();
    }
  });

  it('enforces identical fixed row heights and strict image containment across all 6 extreme image shapes', async () => {
    const demo = getProject(db, 'proj-umco-demo')!;
    const makeSvgDataUrl = (w: number, h: number, color: string, label: string) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="12" fill="${color}" stroke="#111827" stroke-width="4"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial" font-size="${Math.max(12, Math.min(w, h) / 4)}">${label}</text></svg>`;
      return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
    };

    const cases = [
      { id: 'case-tall', name: 'TALL NARROW', url: makeSvgDataUrl(120, 2200, '#dc2626', 'TALL') },
      { id: 'case-wide', name: 'VERY WIDE', url: makeSvgDataUrl(2400, 120, '#2563eb', 'WIDE') },
      { id: 'case-square', name: 'LARGE SQUARE', url: makeSvgDataUrl(2000, 2000, '#059669', 'SQUARE') },
      { id: 'case-small', name: 'SMALL PNG', url: makeSvgDataUrl(48, 48, '#d97706', '48') },
      { id: 'case-box', name: 'NORMAL BOX', url: makeSvgDataUrl(360, 540, '#7c3aed', 'BOX') },
      { id: 'case-tube', name: 'PRODUCT TUBE', url: makeSvgDataUrl(180, 700, '#0891b2', 'TUBE') },
    ];

    const stressProject = structuredClone(demo);
    stressProject.products = cases.map((c, idx) => ({
      ...structuredClone(demo.products[idx % demo.products.length]),
      id: c.id,
      productName: c.name,
      productImages: [
        {
          id: `img-${c.id}`,
          url: c.url,
          fit: 'contain' as const,
          positionX: 50,
          positionY: 50,
          scale: 1,
          paddingMm: 3,
          widthPct: 100,
          heightPct: 100,
        },
      ],
    }));
    stressProject.pages = [
      {
        id: 'page-6-cases',
        name: '6 Image Cases Verification',
        placements: cases.map((c, idx) => ({
          placementId: `plc-case-${idx}`,
          productId: c.id,
          rowHeightMm: null,
        })),
        pageNumberOverride: null,
        designOverride: null,
      },
    ];

    const snapToken = putExportSnapshot(stressProject);
    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    const browser = await chromium.launch({
      headless: true,
      ...(fs.existsSync(chromePath) ? { executablePath: chromePath } : {}),
    });

    try {
      const page = await browser.newPage({ viewport: { width: 1000, height: 1300 } });
      await page.goto(
        `http://127.0.0.1:${port}/print/${encodeURIComponent(stressProject.id)}?snapshot=${encodeURIComponent(snapToken)}&pages=1`,
        { waitUntil: 'networkidle' }
      );
      await page.waitForSelector('[data-print-ready="true"]', { timeout: 15000 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          Array.from(document.querySelectorAll('img')).map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((r) => {
                  img.addEventListener('load', () => r(), { once: true });
                  img.addEventListener('error', () => r(), { once: true });
                })
          )
        );
      });

      const metrics = await page.evaluate(() => {
        const pageEl = document.querySelector('.catalog-print-page')!;
        const pageRect = pageEl.getBoundingClientRect();
        const pkgCells = Array.from(document.querySelectorAll('.package-cell')).map((el) =>
          el.getBoundingClientRect()
        );
        const detCells = Array.from(document.querySelectorAll('.catalog-details-cell')).map(
          (el) => el.getBoundingClientRect()
        );
        const altCells = Array.from(
          document.querySelectorAll('.catalog-alternative-cell')
        ).map((el) => el.getBoundingClientRect());
        const imgs = Array.from(
          document.querySelectorAll('.product-image-wrapper')
        ).map((wrap) => {
          const wRect = wrap.getBoundingClientRect();
          const img = wrap.querySelector('img')!;
          const iRect = img.getBoundingClientRect();
          return {
            wRect: {
              left: wRect.left,
              right: wRect.right,
              top: wRect.top,
              bottom: wRect.bottom,
              width: wRect.width,
              height: wRect.height,
            },
            iRect: {
              left: iRect.left,
              right: iRect.right,
              top: iRect.top,
              bottom: iRect.bottom,
              width: iRect.width,
              height: iRect.height,
            },
          };
        });
        return {
          pageWidth: pageRect.width,
          pageHeight: pageRect.height,
          pkgCells: pkgCells.map((r) => ({
            top: r.top,
            width: r.width,
            height: r.height,
          })),
          detCells: detCells.map((r) => ({
            top: r.top,
            width: r.width,
            height: r.height,
          })),
          altCells: altCells.map((r) => ({
            top: r.top,
            width: r.width,
            height: r.height,
          })),
          imgs,
        };
      });

      // Exact A4 dimensions at 96 DPI (~793.7 x 1122.5)
      expect(metrics.pageWidth).toBeGreaterThan(790);
      expect(metrics.pageWidth).toBeLessThan(798);
      expect(metrics.pageHeight).toBeGreaterThan(1118);
      expect(metrics.pageHeight).toBeLessThan(1126);

      expect(metrics.pkgCells).toHaveLength(6);
      const baseW = metrics.pkgCells[0].width;
      const baseH = metrics.pkgCells[0].height;

      for (let i = 0; i < 6; i++) {
        // Identical Package cell width & height across all 6 extreme image cases
        expect(Math.abs(metrics.pkgCells[i].width - baseW)).toBeLessThan(1);
        expect(Math.abs(metrics.pkgCells[i].height - baseH)).toBeLessThan(1);

        // Package, Details, Alternative columns perfectly aligned on the same row
        expect(Math.abs(metrics.detCells[i].top - metrics.pkgCells[i].top)).toBeLessThan(1);
        expect(Math.abs(metrics.altCells[i].top - metrics.pkgCells[i].top)).toBeLessThan(1);
        expect(Math.abs(metrics.detCells[i].height - baseH)).toBeLessThan(1);
        expect(Math.abs(metrics.altCells[i].height - baseH)).toBeLessThan(1);

        // Image strictly contained inside its allocated wrapper without overflow
        const { wRect, iRect } = metrics.imgs[i];
        expect(iRect.left).toBeGreaterThanOrEqual(wRect.left - 0.5);
        expect(iRect.right).toBeLessThanOrEqual(wRect.right + 0.5);
        expect(iRect.top).toBeGreaterThanOrEqual(wRect.top - 0.5);
        expect(iRect.bottom).toBeLessThanOrEqual(wRect.bottom + 0.5);
      }

      // Small 48x48 transparent image must NOT be enlarged excessively
      expect(metrics.imgs[3].iRect.width).toBeLessThanOrEqual(52);
      expect(metrics.imgs[3].iRect.height).toBeLessThanOrEqual(52);

      // Save screenshot for visual verification
      await page.locator('.catalog-print-page').screenshot({
        path: path.join(
          process.cwd(),
          'storage',
          'exports',
          'extreme-images-verify.png'
        ),
      });
    } finally {
      await browser.close();
    }
  });

  it('verifies interactive Studio filtering, sorting, Filtered View vs Complete Book preservation, Auto Organize confirmation, and Filtered PDF export', async () => {
    const demo = getProject(db, 'proj-umco-demo')!;
    expect(demo.products).toHaveLength(4);

    // Open interactive Studio on Demo Project
    const executablePath = [
      process.env.CHROMIUM_EXECUTABLE_PATH,
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    ].find((p) => p && fs.existsSync(p));

    const browser = await chromium.launch({
      headless: true,
      executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
      await page.goto(`http://127.0.0.1:${port}/studio/${demo.id}`, {
        waitUntil: 'networkidle',
      });
      await page.waitForSelector('[data-testid="filter-sort-toolbar"]');

      // 1. Form filter inside clean Filter popover: Creams shows 3 (MELA, GENTACIN, Neproct), excludes ADAPALEN Gel
      await page.click('[data-testid="filter-popover-btn"]');
      await page.click('[data-testid="form-filter-cream"]');
      await page.click('[data-testid="view-mode-filtered"]');
      await page.click('[data-testid="filter-popover-btn"]');
      await page.waitForSelector('main.canvas-stage .catalog-prod-name');
      const creamNames = await page
        .locator('main.canvas-stage .catalog-prod-name')
        .allInnerTexts();
      expect(creamNames.map((s) => s.trim().toUpperCase())).toEqual([
        'MELA',
        'GENTACIN',
        'NEPROCT',
      ]);

      // 2. Arabic search finds ADAPALEN
      await page.click('[data-testid="filter-popover-btn"]');
      await page.click('[data-testid="form-filter-all"]');
      await page.click('[data-testid="filter-popover-btn"]');
      await page.fill('[data-testid="product-search-input"]', 'حب الشباب');
      await page.waitForTimeout(150);
      const searchNames = await page
        .locator('main.canvas-stage .catalog-prod-name')
        .allInnerTexts();
      expect(searchNames.map((s) => s.trim().toUpperCase())).toEqual(['ADAPALEN']);

      // 3. Complete Book toggle confirms all 4 products remain intact
      await page.click('[data-testid="filter-popover-btn"]');
      await page.click('[data-testid="view-mode-book"]');
      await page.click('[data-testid="reset-filters-btn"]');
      await page.click('[data-testid="filter-popover-btn"]');
      await page.waitForTimeout(150);
      const bookNames = await page
        .locator('main.canvas-stage .catalog-prod-name')
        .allInnerTexts();
      expect(bookNames).toHaveLength(4);

      // 4. Verify left-aligned LTR menu bar (File | Edit | View | Help), Auto Organize preview, and Ctrl+P Smart Print Studio!
      const menuBoxes = await page.evaluate(() => {
        const ids = ['menu-file', 'menu-edit', 'menu-view', 'menu-help'];
        return ids.map((id) => {
          const el = document.querySelector(`[data-testid="${id}"]`) as HTMLElement;
          const r = el.getBoundingClientRect();
          return { id, left: r.left };
        });
      });
      expect(menuBoxes[0].left).toBeLessThan(menuBoxes[1].left);
      expect(menuBoxes[1].left).toBeLessThan(menuBoxes[2].left);
      expect(menuBoxes[2].left).toBeLessThan(menuBoxes[3].left);
      expect(menuBoxes[0].left).toBeLessThan(100);

      await page.click('[data-testid="auto-organize-btn"]');
      await page.waitForSelector('[data-testid="confirm-auto-organize-btn"]');
      await page.click('button:has-text("Cancel")');

      // Ctrl+P opens Smart Print Studio modal (NOT browser native print)
      await page.keyboard.press('Control+p');
      await page.waitForSelector('[data-testid="smart-print-modal"]');
      await page.selectOption('[data-testid="print-paper-size-select"]', 'Letter');
      await page.click('[data-testid="print-dpi-150"]');
      const summaryText = await page
        .locator('[data-testid="print-estimate-summary"]')
        .innerText();
      expect(summaryText).toContain('Letter');
      expect(summaryText).toContain('150 DPI');
      await page.keyboard.press('Escape');

      // Export 150 DPI PNG via upgraded export engine
      const png150 = await runPlaywrightExport(
        demo,
        {
          projectId: demo.id,
          format: 'png',
          scope: 'current',
          currentPageIndex: 0,
          paperSize: 'A4',
          orientation: 'portrait',
          dpi: 150,
          fileName: 'umco-150dpi-verify',
        },
        port
      );
      expect(png150.mimeType).toBe('image/png');
      const png150W = png150.buffer.readUInt32BE(16);
      // A4 @ 150 DPI ~ 1240px wide
      expect(png150W).toBeGreaterThanOrEqual(1220);
      expect(png150W).toBeLessThanOrEqual(1260);

      // 5. Filtered PDF Export renders cleanly via runPlaywrightExport
      const filteredSnap = {
        ...demo,
        products: demo.products.slice(0, 2),
        pages: [
          {
            ...demo.pages[0],
            id: 'filtered-page-1',
            placements: demo.pages[0].placements.slice(0, 2),
          },
        ],
      };
      const filteredPdf = await runPlaywrightExport(
        filteredSnap,
        {
          projectId: demo.id,
          format: 'pdf',
          scope: 'filtered',
          fileName: 'umco-filtered-verify',
        },
        port
      );
      expect(filteredPdf.mimeType).toBe('application/pdf');
      expect(filteredPdf.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
      expect(filteredPdf.pageCount).toBe(1);
    } finally {
      await browser.close();
    }
  }, 60_000);

  it('adds Front Cover & Back Cover, verifies Live Full Design with Custom Override & auto-fit, and exports Complete Ordered Book PDF', async () => {
    const demo = getProject(db, 'proj-umco-demo')!;
    const createRes = await requestBookCopy(db, demo);
    const projId = createRes.id;

    const executablePath = [
      process.env.CHROMIUM_EXECUTABLE_PATH,
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    ].find((p) => p && fs.existsSync(p));

    const browser = await chromium.launch({
      headless: true,
      executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
      await page.goto(`http://127.0.0.1:${port}/studio/${projId}`, {
        waitUntil: 'networkidle',
      });
      await page.waitForSelector('[data-testid="add-page-btn"]');

      // 1. Add Front Cover & assign demo image via cover picker
      await page.click('[data-testid="add-page-btn"]');
      await page.click('[data-testid="add-front-cover-btn"]');
      await page.waitForSelector('main.canvas-stage div.catalog-cover-page[data-page-type="front-cover"]');
      // Cover page must NOT contain product table or page number badge
      expect(await page.locator('main.canvas-stage .catalog-cover-page .catalog-grid-box').count()).toBe(0);
      expect(await page.locator('main.canvas-stage .catalog-cover-page .catalog-page-badge').count()).toBe(0);

      // Assign cover image via select in right Cover Inspector
      await page.selectOption('.right-panel select', '/api/assets/demo/mela-package.png');
      await page.waitForSelector('main.canvas-stage .catalog-cover-image');

      // 2. Add Back Cover & assign image
      await page.click('[data-testid="add-page-btn"]');
      await page.click('[data-testid="add-back-cover-btn"]');
      await page.waitForSelector('main.canvas-stage div.catalog-cover-page[data-page-type="back-cover"]');
      await page.selectOption('.right-panel select', '/api/assets/demo/adapalen-package.png');
      await page.waitForSelector('main.canvas-stage .catalog-cover-image');

      // 3. Select the product page in Left Sidebar and confirm product page number stays 01
      await page.locator('.page-thumb-card', { hasText: 'Page 01' }).click();
      await page.waitForSelector('main.canvas-stage div.catalog-print-page[data-page-number="01"]');
      expect(
        await page.locator('main.canvas-stage div.catalog-print-page[data-page-number="01"] .catalog-prod-name').count()
      ).toBe(4);

      // 4. Open Full Design modal via categorized Design menu, verify Live Preview, apply global size + color
      await page.click('[data-testid="catalog-menu-design"]');
      await page.click('[data-testid="full-design-btn"]');
      await page.waitForSelector('[data-testid="full-design-enabled-checkbox"]');
      await page.fill('[data-testid="fd-product-name-size"]', '28');
      await page.fill('[data-testid="fd-color-productNameColor"]', '#0369a1');
      await page.fill('[data-testid="fd-arabic-desc-size"]', '14.5');
      await page.fill('[data-testid="fd-color-arabicTextColor"]', '#1e293b');
      // Live preview inside modal reflects '#0369a1' before clicking Save!
      const previewHeadingColor = await page
        .locator('.modal-card .catalog-prod-name')
        .first()
        .evaluate((el) => getComputedStyle(el).color);
      expect(previewHeadingColor).toBe('rgb(3, 105, 161)');

      await page.click('[data-testid="fd-apply-save-btn"]');
      await page.click('.modal-footer button:has-text("Done")');
      await page.waitForTimeout(200);

      // Verify Studio canvas updated product names cleanly and kept cells within fixed bounds without clipping
      const fitCheck = await page.evaluate(() => {
        const dets = Array.from(document.querySelectorAll('main.canvas-stage .catalog-details-cell'));
        const names = Array.from(document.querySelectorAll('main.canvas-stage .catalog-prod-name'));
        return {
          nameColor: getComputedStyle(names[0]).color,
          allFit: dets.every((d) => d.scrollHeight <= d.clientHeight + 2),
          rowCount: dets.length,
        };
      });
      expect(fitCheck.rowCount).toBe(4);
      expect(fitCheck.nameColor).toBe('rgb(3, 105, 161)');
      expect(fitCheck.allFit).toBe(true);

      // Force Save Project & verify Full Book PDF exports 3 pages: Front Cover -> Product Page 01 -> Back Cover
      await page.click('button[title="Save Project (Ctrl+S)"]');
      await page.waitForTimeout(400);
      const reloaded = getProject(db, projId)!;
      expect(reloaded.pages).toHaveLength(3);

      const fullPdf = await runPlaywrightExport(
        reloaded,
        {
          projectId: projId,
          format: 'pdf',
          scope: 'book',
          fileName: 'umco-covers-fulldesign-verify',
        },
        port
      );
      expect(fullPdf.mimeType).toBe('application/pdf');
      expect(fullPdf.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
      expect(fullPdf.pageCount).toBe(3);

      // Also save verification PNG of Front Cover (page 0) and Styled Product Page (page 1)
      const fcPng = await runPlaywrightExport(
        reloaded,
        {
          projectId: projId,
          format: 'png',
          scope: 'current',
          currentPageIndex: 0,
          fileName: 'verify-front-cover',
        },
        port
      );
      const prodPng = await runPlaywrightExport(
        reloaded,
        {
          projectId: projId,
          format: 'png',
          scope: 'current',
          currentPageIndex: 1,
          fileName: 'verify-fulldesign-prod',
        },
        port
      );
      fs.writeFileSync(
        path.join(process.cwd(), 'storage', 'exports', 'verify-front-cover.png'),
        fcPng.buffer
      );
      fs.writeFileSync(
        path.join(process.cwd(), 'storage', 'exports', 'verify-fulldesign-page.png'),
        prodPng.buffer
      );
      fs.writeFileSync(
        path.join(process.cwd(), 'storage', 'exports', 'verify-covers-book.pdf'),
        fullPdf.buffer
      );
    } finally {
      await browser.close();
    }
  }, 60_000);

  it('creates & tests Product Overview Workspaces (A3/A4 Portrait & Landscape, All vs Selected, Priority ordering, zero Alternatives, Planning Grid hide-on-export, Persistence, PDF/PNG/JPG)', async () => {
    const created = createProject(db, {
      name: 'Workspace E2E Test Book',
      mode: 'demo',
    });
    // Ensure we have Cream, Gel, Ointment AND real competitor alternative names in DB so exclusion can be proven strictly
    created.products[0].alternatives = [
      { id: 'alt-secret-1', name: 'EXCLUDED_ALT_BRAND_X', status: 'approved' },
    ];
    created.products[3].alternatives = [
      { id: 'alt-secret-2', name: 'EXCLUDED_ALT_BRAND_Y', status: 'approved' },
    ];
    created.products.push({
      ...structuredClone(created.products[1]),
      id: 'prod-e2e-oint',
      productName: 'DERMOINT',
      productNameArabic: 'مرهم جلدي',
      dosageForm: 'OINTMENT',
      alternatives: [{ id: 'alt-secret-3', name: 'EXCLUDED_ALT_BRAND_Z', status: 'approved' }],
    });
    const savedStart = saveProject(db, created);

    const executablePath = [
      process.env.CHROMIUM_EXECUTABLE_PATH,
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    ].find((p) => p && fs.existsSync(p));

    const browser = await chromium.launch({
      headless: true,
      executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
      await page.goto(`http://127.0.0.1:${port}/studio/${savedStart.id}`, {
        waitUntil: 'networkidle',
      });
      await page.waitForSelector('[data-testid="add-workspace-btn"]');

      // 1 & 4. Create A3 Portrait Workspace with Include All Products & Priority (Cream -> Gel -> Ointment)
      await page.click('[data-testid="add-workspace-btn"]');
      await page.waitForSelector('[data-testid="workspace-setup-modal"]');
      await page.click('[data-testid="ws-include-all-btn"]');
      await page.click('[data-testid="workspace-setup-modal"] button:has-text("Creams → Gels → Ointments")');
      await page.click('[data-testid="workspace-save-btn"]');

      await page.waitForSelector('main.canvas-stage [data-testid="workspace-print-page"]');

      // 6, 7 & 8. Verify A3 Portrait aspect ratio, Cream before Gel, Ingredients/Arabic/Images rendered, ZERO Alternatives
      const a3PortraitCheck = await page.evaluate(() => {
        const sheet = document.querySelector(
          'main.canvas-stage [data-testid="workspace-print-page"]'
        ) as HTMLElement;
        const rect = sheet.getBoundingClientRect();
        const cardNames = Array.from(
          sheet.querySelectorAll('.workspace-card-name-en')
        ).map((el) => el.textContent?.trim() || '');
        const fullText = sheet.innerText;
        const hasImages = sheet.querySelectorAll('.workspace-card-image-box img').length;
        const hasIngredients = sheet.querySelectorAll('.workspace-card-ingredients').length;
        const hasArabicDesc = sheet.querySelectorAll('.workspace-card-desc-ar').length;
        return {
          pageSize: sheet.dataset.pageSize,
          orientation: sheet.dataset.orientation,
          width: rect.width,
          height: rect.height,
          cardNames,
          fullText,
          hasImages,
          hasIngredients,
          hasArabicDesc,
        };
      });

      expect(a3PortraitCheck.pageSize).toBe('A3');
      expect(a3PortraitCheck.orientation).toBe('portrait');
      expect(a3PortraitCheck.height).toBeGreaterThan(a3PortraitCheck.width);
      expect(a3PortraitCheck.cardNames).toHaveLength(5);
      expect(a3PortraitCheck.hasImages).toBeGreaterThanOrEqual(4);
      expect(a3PortraitCheck.hasIngredients).toBe(5);
      expect(a3PortraitCheck.hasArabicDesc).toBe(5);
      // Priority Check: ADAPALEN (Gel) appears before DERMOINT (Ointment), MELA (Cream) appears before ADAPALEN (Gel)
      expect(a3PortraitCheck.cardNames.indexOf('MELA')).toBeLessThan(
        a3PortraitCheck.cardNames.indexOf('ADAPALEN')
      );
      expect(a3PortraitCheck.cardNames.indexOf('ADAPALEN')).toBeLessThan(
        a3PortraitCheck.cardNames.indexOf('DERMOINT')
      );
      // STRICT ALTERNATIVES EXCLUSION
      expect(a3PortraitCheck.fullText).not.toContain('EXCLUDED_ALT_BRAND_X');
      expect(a3PortraitCheck.fullText).not.toContain('EXCLUDED_ALT_BRAND_Y');
      expect(a3PortraitCheck.fullText).not.toContain('Alternative');

      // 9. Toggle Planning Grid ("Add Layout Grid") ON in Inspector -> visible guide overlay in Editor!
      await page.click('.right-panel button:has-text("Grid")');
      await page.click('[data-testid="toggle-planning-grid-btn"]');
      await page.waitForSelector(
        'main.canvas-stage [data-testid="workspace-planning-grid-overlay"]'
      );

      // 2. Switch live to A3 Landscape in Inspector Background & Page section and verify orientation
      await page.click('[data-testid="ws-accordion-background"]');
      await page.selectOption(
        '.right-panel select >> nth=1',
        'landscape'
      );
      await page.waitForTimeout(150);
      const a3LandCheck = await page.evaluate(() => {
        const sheet = document.querySelector(
          'main.canvas-stage [data-testid="workspace-print-page"]'
        ) as HTMLElement;
        const rect = sheet.getBoundingClientRect();
        return {
          pageSize: sheet.dataset.pageSize,
          orientation: sheet.dataset.orientation,
          width: rect.width,
          height: rect.height,
        };
      });
      expect(a3LandCheck.pageSize).toBe('A3');
      expect(a3LandCheck.orientation).toBe('landscape');
      expect(a3LandCheck.width).toBeGreaterThan(a3LandCheck.height);

      // Save Project -> close & reopen / reload Studio -> confirm persistence from SQLite!
      await page.click('button[title="Save Project (Ctrl+S)"]');
      await page.waitForTimeout(500);
      await page.reload({ waitUntil: 'networkidle' });
      await page.click('[data-testid="sidebar-tab-workspaces"]');
      await page.waitForSelector('.left-sidebar .product-list-card');
      await page.locator('.left-sidebar .product-list-card').first().click();
      await page.waitForSelector(
        'main.canvas-stage [data-testid="workspace-print-page"]'
      );
      expect(
        await page
          .locator('main.canvas-stage [data-testid="workspace-print-page"]')
          .getAttribute('data-orientation')
      ).toBe('landscape');

      // Toggle Planning Grid OFF again cleanly via Manage / Grid & Presets tab for clean export test consistency
      await page.click('.right-panel button:has-text("Grid")');

      // 3 & 5. Create an A4 Portrait Selected-Products-Only Workspace via categorized Manage menu
      await page.click('[data-testid="ws-menu-manage"]');
      await page.click('[data-testid="add-workspace-btn"]');
      await page.waitForSelector('[data-testid="workspace-setup-modal"]');
      await page.click('[data-testid="workspace-setup-modal"] button:has-text("A4")');
      await page.click('[data-testid="ws-selected-only-btn"]');
      await page.click('[data-testid="workspace-setup-modal"] button:has-text("Clear Selection")');
      // Select only first two checkboxes in the picker list
      await page.locator('[data-testid="workspace-setup-modal"] label').filter({ hasText: 'MELA' }).first().click();
      await page.locator('[data-testid="workspace-setup-modal"] label').filter({ hasText: 'ADAPALEN' }).first().click();
      await page.click('[data-testid="workspace-save-btn"]');
      await page.waitForTimeout(200);
      expect(
        await page
          .locator('main.canvas-stage [data-testid="workspace-print-page"]')
          .getAttribute('data-page-size')
      ).toBe('A4');
      expect(
        await page.locator('main.canvas-stage .workspace-card-name-en').count()
      ).toBe(2);

      // Save all & run real Playwright Exports (PDF, PNG 300 DPI, JPG 300 DPI)
      await page.click('button[title="Save Project (Ctrl+S)"]');
      await page.waitForTimeout(500);
      const reloaded = getProject(db, savedStart.id)!;
      expect(reloaded.workspaces).toHaveLength(2);

      const wsA3Land = reloaded.workspaces![0];
      const wsA3Port = { ...structuredClone(wsA3Land), orientation: 'portrait' as const };
      const wsA4Land = {
        ...structuredClone(reloaded.workspaces![1]),
        orientation: 'landscape' as const,
      };

      // Confirm Planning Grid overlay is HIDDEN during print/export route (/print-workspace)
      const printCheckPage = await browser.newPage({ viewport: { width: 1400, height: 1800 } });
      await printCheckPage.goto(
        `http://127.0.0.1:${port}/print-workspace/${reloaded.id}/${wsA3Land.id}?scope=all`,
        { waitUntil: 'networkidle' }
      );
      await printCheckPage.waitForSelector('[data-print-ready="true"]');
      expect(
        await printCheckPage
          .locator('[data-testid="workspace-planning-grid-overlay"]')
          .count()
      ).toBe(0);
      await printCheckPage.close();

      const pdfResA3Port = await runWorkspacePlaywrightExport(
        reloaded,
        wsA3Port,
        {
          projectId: reloaded.id,
          workspaceId: wsA3Port.id,
          format: 'pdf',
          scope: 'all',
          fileName: 'verify-ws-a3-portrait',
        },
        port
      );
      const pngResA3Port = await runWorkspacePlaywrightExport(
        reloaded,
        wsA3Port,
        {
          projectId: reloaded.id,
          workspaceId: wsA3Port.id,
          format: 'png',
          scope: 'all',
          fileName: 'verify-ws-a3-portrait',
        },
        port
      );
      const pngResA3Land = await runWorkspacePlaywrightExport(
        reloaded,
        wsA3Land,
        {
          projectId: reloaded.id,
          workspaceId: wsA3Land.id,
          format: 'png',
          scope: 'all',
          fileName: 'verify-ws-a3-landscape',
        },
        port
      );
      const jpgResA4Land = await runWorkspacePlaywrightExport(
        reloaded,
        wsA4Land,
        {
          projectId: reloaded.id,
          workspaceId: wsA4Land.id,
          format: 'jpg',
          scope: 'all',
          jpgQuality: 92,
          fileName: 'verify-ws-a4-landscape',
        },
        port
      );

      expect(pdfResA3Port.mimeType).toBe('application/pdf');
      expect(pdfResA3Port.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
      // Ensure NO excluded alternatives appear inside PDF bytes
      expect(pdfResA3Port.buffer.toString('latin1')).not.toContain('EXCLUDED_ALT_BRAND_X');

      // Assert exact 300 DPI PNG dimensions for A3 Portrait (~3508 x 4961) & A3 Landscape (~4961 x 3508)
      const pngPortW = pngResA3Port.buffer.readUInt32BE(16);
      const pngPortH = pngResA3Port.buffer.readUInt32BE(20);
      expect(pngPortW).toBeGreaterThanOrEqual(3500);
      expect(pngPortW).toBeLessThanOrEqual(3520);
      expect(pngPortH).toBeGreaterThanOrEqual(4950);
      expect(pngPortH).toBeLessThanOrEqual(4970);

      const pngLandW = pngResA3Land.buffer.readUInt32BE(16);
      const pngLandH = pngResA3Land.buffer.readUInt32BE(20);
      expect(pngLandW).toBeGreaterThanOrEqual(4950);
      expect(pngLandH).toBeGreaterThanOrEqual(3500);
      expect(pngLandW).toBeGreaterThan(pngLandH);

      // JPG signature FF D8 FF
      expect(jpgResA4Land.mimeType).toBe('image/jpeg');
      expect(jpgResA4Land.buffer[0]).toBe(0xff);
      expect(jpgResA4Land.buffer[1]).toBe(0xd8);
      expect(jpgResA4Land.buffer[2]).toBe(0xff);

      fs.writeFileSync(
        path.join(process.cwd(), 'storage', 'exports', 'verify-workspace-a3-portrait.png'),
        pngResA3Port.buffer
      );
      fs.writeFileSync(
        path.join(process.cwd(), 'storage', 'exports', 'verify-workspace-a3-landscape.png'),
        pngResA3Land.buffer
      );
      fs.writeFileSync(
        path.join(process.cwd(), 'storage', 'exports', 'verify-workspace-a4-landscape.jpg'),
        jpgResA4Land.buffer
      );
      fs.writeFileSync(
        path.join(process.cwd(), 'storage', 'exports', 'verify-workspace-a3-portrait.pdf'),
        pdfResA3Port.buffer
      );

      // Verify UX Checklist: Hover Actions, Duplicate, Exclude/Restore, Image Left/Right/Top/Bottom, Custom Card Override, Reusable Preset, Catalog Book Nav & App Footer
      await page.click('button[title="Save Project (Ctrl+S)"]');
      await page.waitForTimeout(300);

      // Verify clean footer branding and NOT inside header
      const footerText = await page.locator('[data-testid="studio-app-footer"]').innerText();
      const headerText = await page.locator('[data-testid="workspace-header"]').innerText();
      expect(footerText).toContain('UMCO Catalog');
      expect(footerText).toContain('Developed by En-Dhiaa');
      expect(headerText).not.toContain('Developed by');

      // Verify card action toolbar is hidden by default, then fades smoothly to opacity 1 when selected
      const firstCard = page.locator('main.canvas-stage .workspace-product-card').first();
      const firstProductId = (await firstCard.getAttribute('data-testid'))!.replace('workspace-card-', '');
      const hiddenOpacity = await page
        .locator(`[data-testid="card-actions-${firstProductId}"]`)
        .evaluate((el) => getComputedStyle(el).opacity);
      expect(hiddenOpacity).toBe('0');

      await firstCard.click();
      await page.waitForTimeout(220);
      const actOpacity = await page
        .locator(`[data-testid="card-actions-${firstProductId}"]`)
        .evaluate((el) => getComputedStyle(el).opacity);
      expect(actOpacity).toBe('1');

      // Duplicate card cleanly -> +1 card on canvas while DB remains untouched
      await page.click(`[data-testid="card-act-duplicate-${firstProductId}"]`);
      await page.waitForTimeout(150);
      expect(await page.locator('main.canvas-stage .workspace-product-card').count()).toBe(3);

      // Exclude primary card -> disappears cleanly -> restore from Excluded Products modal!
      await page.click(`[data-testid="card-act-exclude-${firstProductId}"]`);
      await page.waitForTimeout(150);
      expect(await page.locator('main.canvas-stage .workspace-product-card').count()).toBe(1);

      await page.click('[data-testid="ws-menu-manage"]');
      await page.click('[data-testid="ws-menu-excluded"]');
      await page.waitForSelector(`[data-testid="restore-excluded-${firstProductId}"]`);
      await page.click('[data-testid="restore-excluded-' + firstProductId + '"]');
      await page.click('[data-testid="excluded-products-modal"] button:has-text("Done")');
      await page.waitForTimeout(150);
      expect(await page.locator('main.canvas-stage .workspace-product-card').count()).toBe(3);

      // Remove the extra display copy card cleanly via More menu
      const dupCard = page.locator('main.canvas-stage .workspace-product-card').nth(1);
      const dupKey = (await dupCard.getAttribute('data-testid'))!.replace('workspace-card-', '');
      await dupCard.click();
      await page.click(`[data-testid="card-act-more-${dupKey}"]`);
      await page.click(`[data-testid="card-more-remove-${dupKey}"]`);
      await page.waitForTimeout(150);
      expect(await page.locator('main.canvas-stage .workspace-product-card').count()).toBe(2);

      // Display Layouts: Left, Right, Bottom, Top
      await page.click('[data-testid="ws-accordion-layout"]');
      await page.click('[data-testid="layout-preset-left"]');
      expect(
        await page.locator('main.canvas-stage .workspace-product-card.horizontal-left').count()
      ).toBe(2);
      await page.click('[data-testid="layout-preset-right"]');
      expect(
        await page.locator('main.canvas-stage .workspace-product-card.horizontal-right').count()
      ).toBe(2);
      await page.click('[data-testid="layout-preset-bottom"]');
      expect(
        await page.locator('main.canvas-stage .workspace-product-card.vertical-bottom').count()
      ).toBe(2);
      await page.click('[data-testid="layout-preset-top"]');

      // Toggle Element Visibility directly in Element Positions (Reorder Details)
      expect(await page.locator('main.canvas-stage .workspace-card-desc-ar').count()).toBe(2);
      await page.click('[data-testid="ws-el-toggle-arabicDescription"]');
      expect(await page.locator('main.canvas-stage .workspace-card-desc-ar').count()).toBe(0);
      await page.click('[data-testid="ws-el-toggle-arabicDescription"]');
      expect(await page.locator('main.canvas-stage .workspace-card-desc-ar').count()).toBe(2);

      // Save reusable preset first so subsequent unsaved edit stays within 1200ms autosave window
      await page.click('[data-testid="ws-accordion-advanced"]');
      await page.fill('[data-testid="ws-preset-name-input"]', 'E2E Emerald Preset');
      await page.click('[data-testid="ws-save-preset-btn"]');
      await page.waitForTimeout(300);

      // Custom Card Override isolates typography/color + element visibility to 1 card only without altering sibling cards
      await page.locator('main.canvas-stage .workspace-product-card').first().click();
      await page.waitForSelector('[data-testid="card-custom-override-toggle"]');
      await page.click('[data-testid="card-custom-override-toggle"]');
      await page.click('[data-testid="ws-accordion-layout"]');
      await page.click('[data-testid="ws-el-toggle-arabicDescription"]');
      expect(await page.locator('main.canvas-stage .workspace-card-desc-ar').count()).toBe(1);
      await page.click('[data-testid="ws-el-toggle-arabicDescription"]');
      expect(await page.locator('main.canvas-stage .workspace-card-desc-ar').count()).toBe(2);
      await page.click('[data-testid="ws-accordion-typography"]');
      await page.fill('[data-testid="ws-color-titleColor"]', '#047857');
      await page.waitForTimeout(120);
      const cardColors = await page
        .locator('main.canvas-stage .workspace-card-name-en')
        .evaluateAll((els) => els.map((e) => getComputedStyle(e).color));
      expect(cardColors[0]).toBe('rgb(4, 120, 87)');
      expect(cardColors[1]).not.toBe('rgb(4, 120, 87)');

      // Click Catalog Book button with unsaved edits -> warning modal -> Save & Continue -> returns to Traditional Book!
      await page.click('[data-testid="back-to-catalog-book-btn"]');
      await page.waitForSelector('[data-testid="unsaved-nav-warning-modal"]');
      await page.click('[data-testid="unsaved-save-continue-btn"]');
      await page.waitForSelector('main.canvas-stage .catalog-print-page');

      // Switch back to Workspace -> verify state preserved (custom emerald card color intact!)
      await page.click('[data-testid="surface-workspace-btn"]');
      await page.waitForSelector('main.canvas-stage [data-testid="workspace-print-page"]');
      const returnedFirstColor = await page
        .locator('main.canvas-stage .workspace-card-name-en')
        .first()
        .evaluate((e) => getComputedStyle(e).color);
      expect(returnedFirstColor).toBe('rgb(4, 120, 87)');
    } finally {
      await browser.close();
    }
  }, 90_000);
});

function requestBookCopy(db: DatabaseSync, src: ReturnType<typeof getProject>) {
  const created = createProject(db, { name: 'Covers E2E Test Copy', mode: 'demo' });
  if (src) {
    created.design = structuredClone(src.design);
  }
  return saveProject(db, created);
}
