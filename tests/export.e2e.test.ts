import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';
import type { DatabaseSync } from 'node:sqlite';
import { getDb } from '../server/src/db/database.js';
import { createApp } from '../server/src/app.js';
import { getProject } from '../server/src/services/projectService.js';
import {
  putExportSnapshot,
  runPlaywrightExport,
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

      // Open Design Settings modal and close it
      await page.locator('button', { hasText: 'Design Settings' }).click();
      await page.waitForSelector('.modal-card');
      await page.locator('.modal-footer button', { hasText: 'Done' }).click();

      // Navigate to Book Preview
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

      // 1. Form filter: Creams shows 3 (MELA, GENTACIN, Neproct), excludes ADAPALEN Gel
      await page.click('[data-testid="form-filter-cream"]');
      await page.click('[data-testid="view-mode-filtered"]');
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
      await page.click('[data-testid="form-filter-all"]');
      await page.fill('[data-testid="product-search-input"]', 'حب الشباب');
      await page.waitForTimeout(150);
      const searchNames = await page
        .locator('main.canvas-stage .catalog-prod-name')
        .allInnerTexts();
      expect(searchNames.map((s) => s.trim().toUpperCase())).toEqual(['ADAPALEN']);

      // 3. Complete Book toggle confirms all 4 products remain intact
      await page.click('[data-testid="view-mode-book"]');
      await page.waitForTimeout(150);
      const bookNames = await page
        .locator('main.canvas-stage .catalog-prod-name')
        .allInnerTexts();
      expect(bookNames).toHaveLength(4);

      // 4. Reset filters & check Auto Organize confirmation dialog opens with Cancel + Confirm
      await page.click('[data-testid="reset-filters-btn"]');
      await page.click('[data-testid="auto-organize-btn"]');
      await page.waitForSelector('[data-testid="confirm-auto-organize-btn"]');
      await page.click('button:has-text("Cancel")');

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
});
