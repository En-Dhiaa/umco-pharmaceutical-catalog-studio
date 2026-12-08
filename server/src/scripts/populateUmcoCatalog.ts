import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { getDb, closeDb } from '../db/database.js';
import { createApp } from '../app.js';
import { EXPORTS_DIR, ROOT_DIR } from '../config.js';
import {
  buildResearchReport,
  commitBulkImportToProject,
  importPackageImageToStorage,
  researchReportToCsv,
  scanDefaultWorkspaceSources,
} from '../services/bulkImportService.js';
import { runPlaywrightExport } from '../services/exportService.js';
import {
  UMCO_48_CATALOG_SPECS,
  specToProductBase,
} from '../db/umcoCatalogSeed2026.js';
import type { Product } from '../../../shared/types.js';

async function main() {
  const db = getDb();

  console.log('1. Scanning workspace sources...');
  const scan = await scanDefaultWorkspaceSources();
  console.log('   DOCX status:', scan.docx.status, '-', scan.docx.message);
  console.log('   Images found in الصور المفرغة:', scan.images.length);
  console.log('   Full catalog poster:', scan.fullCatalogImagePath);

  const imageByFile = new Map(scan.images.map((i) => [i.fileName, i]));
  const usedImageFiles = new Set<string>();
  const nowIso = new Date().toISOString();

  const products: Product[] = [];
  let matchedCount = 0;
  let missingImageCount = 0;

  console.log('2. Importing and normalizing matched package images...');
  for (const spec of UMCO_48_CATALOG_SPECS) {
    const product = specToProductBase(spec, nowIso);

    if (spec.imageFiles.length > 0) {
      for (let i = 0; i < spec.imageFiles.length; i++) {
        const fn = spec.imageFiles[i];
        const fileInfo = imageByFile.get(fn);
        if (!fileInfo) {
          console.warn(`   WARNING: Missing expected file ${fn} for ${spec.productName}`);
          continue;
        }
        usedImageFiles.add(fn);
        const stored = await importPackageImageToStorage(
          db,
          fileInfo.fullPath,
          `${spec.productName}${spec.imageFiles.length > 1 ? ` (${i + 1})` : ''}`
        );
        product.productImages.push({
          id: `img-${spec.id}-${i + 1}`,
          assetId: stored.assetId,
          url: stored.url,
          fit: 'contain',
          positionX: 50,
          positionY: 50,
          scale: 1,
          paddingMm: 3,
          widthPct: 100,
          heightPct: 100,
          alt: spec.productName,
        });
      }
      if (product.productImages.length > 0) {
        matchedCount++;
        const firstInfo = imageByFile.get(spec.imageFiles[0]);
        product.imageMatch = {
          fileName: spec.imageFiles.join(' + '),
          status: 'matched',
          width: firstInfo?.width,
          height: firstInfo?.height,
          hasAlpha: firstInfo?.hasAlpha,
        };
      }
    } else if (spec.referenceFallbackUrl) {
      product.productImages.push({
        id: `img-${spec.id}-ref`,
        url: spec.referenceFallbackUrl,
        fit: 'contain',
        positionX: 50,
        positionY: 50,
        scale: 1,
        paddingMm: 3,
        widthPct: 100,
        heightPct: 100,
        alt: spec.productName,
      });
      product.imageMatch = {
        fileName: 'gentacin-package.png (reference)',
        status: 'reference_fallback',
        notes: 'Not present in الصور المفرغة; sourced from attached reference sheet.',
      };
      missingImageCount++;
    } else {
      product.imageMatch = {
        fileName: '',
        status: 'missing',
        notes: 'No matching package image found in الصور المفرغة.',
      };
      missingImageCount++;
    }

    products.push(product);
  }

  const unmatchedImages = scan.images.filter((i) => !usedImageFiles.has(i.fileName));
  console.log(`   Products prepared: ${products.length}`);
  console.log(`   Matched from الصور المفرغة: ${matchedCount} products (${usedImageFiles.size}/${scan.images.length} files)`);
  console.log(`   Unmatched image files: ${unmatchedImages.length}`);
  console.log(`   Products missing from الصور المفرغة: ${missingImageCount}`);

  console.log('3. Populating 12-page catalog (4 products per page) in SQLite...');
  // Remove previous populated 2026 project if re-running idempotently
  db.prepare(`DELETE FROM projects WHERE name = ?`).run(
    'UMCO Complete Pharmaceutical Catalog 2026'
  );

  const populatedProject = commitBulkImportToProject(db, {
    newProjectName: 'UMCO Complete Pharmaceutical Catalog 2026',
    overwriteExisting: true,
    perPage: 4,
    products,
  });

  // Slightly tighten cellPaddingMm so 4-ingredient & 3-line rows fit cleanly with zero clipping
  populatedProject.design.cellPaddingMm = 2.1;
  db.prepare(`UPDATE projects SET design_json = ? WHERE id = ?`).run(
    JSON.stringify(populatedProject.design),
    populatedProject.id
  );

  console.log(`   Saved project ID: ${populatedProject.id}`);
  console.log(`   Pages generated: ${populatedProject.pages.length}`);
  populatedProject.pages.forEach((pg, idx) => {
    console.log(
      `     Page ${String(idx + 1).padStart(2, '0')}: ${pg.name} (${pg.placements.length} products)`
    );
  });

  console.log('4. Generating internal extraction & research reports...');
  const reportRows = buildResearchReport(populatedProject);
  const csvContent = researchReportToCsv(reportRows);
  fs.writeFileSync(
    path.join(EXPORTS_DIR, 'UMCO-Research-Report.csv'),
    csvContent,
    'utf8'
  );
  fs.writeFileSync(
    path.join(EXPORTS_DIR, 'UMCO-Research-Report.json'),
    JSON.stringify(
      {
        projectId: populatedProject.id,
        projectName: populatedProject.name,
        generatedAt: nowIso,
        docxExtraction: {
          filePath: scan.docx.filePath,
          status: scan.docx.status,
          message: scan.docx.message,
        },
        imageStats: {
          totalFilesInFolder: scan.images.length,
          usedFilesCount: usedImageFiles.size,
          unmatchedFiles: unmatchedImages.map((u) => u.fileName),
          productsMissingFromFolder: products
            .filter((p) => p.imageMatch?.status !== 'matched')
            .map((p) => ({ productName: p.productName, status: p.imageMatch?.status })),
        },
        rows: reportRows,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log('5. Exporting complete 12-page PDF & verification page images via Playwright...');
  let boundPort = 0;
  const app = createApp(db, () => boundPort);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') boundPort = addr.port;
      resolve();
    });
  });

  try {
    const pdfOut = await runPlaywrightExport(
      populatedProject,
      {
        projectId: populatedProject.id,
        format: 'pdf',
        scope: 'book',
        fileName: 'UMCO-Complete-Catalog-2026',
      },
      boundPort
    );
    const pdfPath = path.join(EXPORTS_DIR, 'UMCO-Complete-Catalog-2026.pdf');
    fs.writeFileSync(pdfPath, pdfOut.buffer);
    console.log(`   Exported PDF: ${pdfPath} (${pdfOut.buffer.length} bytes, ${pdfOut.pageCount} pages)`);

    const pngOut = await runPlaywrightExport(
      populatedProject,
      {
        projectId: populatedProject.id,
        format: 'png',
        scope: 'current',
        currentPageIndex: 3,
        fileName: 'UMCO-Verify',
      },
      boundPort
    );
    const outPng04 = path.join(EXPORTS_DIR, 'UMCO-Catalog-Verify-Page-04.png');
    fs.writeFileSync(outPng04, pngOut.buffer);
    console.log(`   Exported verification PNG: ${outPng04}`);

    // Verify all 12 pages in Playwright for zero cell overflows & 4 products per page
    const { chromium } = await import('playwright');
    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    const browser = await chromium.launch({
      headless: true,
      ...(fs.existsSync(chromePath) ? { executablePath: chromePath } : {}),
    });
    try {
      const page = await browser.newPage({ viewport: { width: 950, height: 1250 } });
      await page.goto(
        `http://127.0.0.1:${boundPort}/print/${encodeURIComponent(populatedProject.id)}`,
        { waitUntil: 'networkidle' }
      );
      await page.waitForSelector('[data-print-ready="true"]', { timeout: 30000 });
      await page.evaluate(() => document.fonts.ready);
      const qa = await page.evaluate(() => {
        const pages = Array.from(document.querySelectorAll('.catalog-print-page'));
        return pages.map((pg, idx) => {
          const dets = Array.from(pg.querySelectorAll('.catalog-details-cell'));
          const alts = Array.from(pg.querySelectorAll('.catalog-alternative-cell'));
          const pkgs = Array.from(pg.querySelectorAll('.package-cell'));
          const detOverflow = dets.filter((el) => el.scrollHeight > el.clientHeight + 2).length;
          const altOverflow = alts.filter((el) => el.scrollHeight > el.clientHeight + 2).length;
          return {
            page: idx + 1,
            rows: pkgs.length,
            detOverflow,
            altOverflow,
          };
        });
      });
      console.log('   12-Page QA check:', JSON.stringify(qa));
    } finally {
      await browser.close();
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    closeDb();
  }

  console.log('DONE: Catalog population, reports, and PDF verification completed.');
}

main().catch((err) => {
  console.error('Population failed:', err);
  process.exit(1);
});
