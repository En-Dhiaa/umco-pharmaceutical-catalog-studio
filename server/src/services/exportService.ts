import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';
import JSZip from 'jszip';
import { v4 as uuidv4 } from 'uuid';
import {
  CHROMIUM_EXECUTABLE_PATH,
  CLIENT_DIST_DIR,
  PORT,
  PUBLIC_CLIENT_URL,
} from '../config.js';
import type {
  CatalogProject,
  ExportRequest,
  ProductOverviewWorkspace,
  WorkspaceExportRequest,
} from '../../../shared/types.js';
import {
  getExportPaperDimensionsMm,
  getWorkspaceDimensionsMm,
} from '../../../shared/defaults.js';

interface SnapshotEntry {
  project: CatalogProject;
  expiresAt: number;
}

interface WorkspaceSnapshotEntry {
  project: CatalogProject;
  workspace: ProductOverviewWorkspace;
  expiresAt: number;
}

const snapshotStore = new Map<string, SnapshotEntry>();
const workspaceSnapshotStore = new Map<string, WorkspaceSnapshotEntry>();

export function putExportSnapshot(project: CatalogProject): string {
  const now = Date.now();
  for (const [k, v] of snapshotStore.entries()) {
    if (v.expiresAt < now) snapshotStore.delete(k);
  }
  const token = uuidv4();
  snapshotStore.set(token, {
    project,
    expiresAt: now + 5 * 60 * 1000,
  });
  return token;
}

export function getExportSnapshot(token: string): CatalogProject | null {
  const entry = snapshotStore.get(token);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    snapshotStore.delete(token);
    return null;
  }
  return entry.project;
}

export function putWorkspaceExportSnapshot(
  project: CatalogProject,
  workspace: ProductOverviewWorkspace
): string {
  const now = Date.now();
  for (const [k, v] of workspaceSnapshotStore.entries()) {
    if (v.expiresAt < now) workspaceSnapshotStore.delete(k);
  }
  const token = uuidv4();
  workspaceSnapshotStore.set(token, {
    project,
    workspace,
    expiresAt: now + 5 * 60 * 1000,
  });
  return token;
}

export function getWorkspaceExportSnapshot(
  token: string
): { project: CatalogProject; workspace: ProductOverviewWorkspace } | null {
  const entry = workspaceSnapshotStore.get(token);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    workspaceSnapshotStore.delete(token);
    return null;
  }
  return { project: entry.project, workspace: entry.workspace };
}

export function parsePageRange(rangeStr: string, totalPages: number): number[] {
  const indices = new Set<number>();
  const parts = rangeStr
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-').map((s) => s.trim());
      const start = Number.parseInt(startStr, 10);
      const end = Number.parseInt(endStr, 10);
      if (Number.isFinite(start) && Number.isFinite(end)) {
        const lo = Math.max(1, Math.min(start, end));
        const hi = Math.min(totalPages, Math.max(start, end));
        for (let p = lo; p <= hi; p++) {
          indices.add(p - 1);
        }
      }
    } else {
      const p = Number.parseInt(part, 10);
      if (Number.isFinite(p) && p >= 1 && p <= totalPages) {
        indices.add(p - 1);
      }
    }
  }
  return Array.from(indices).sort((a, b) => a - b);
}

async function resolveFrontendBaseUrl(serverPort: number): Promise<string> {
  // If running on an isolated/ephemeral port (e.g. test runner) with built dist, use this server directly
  if (
    serverPort !== PORT &&
    fs.existsSync(path.join(CLIENT_DIST_DIR, 'index.html'))
  ) {
    return `http://127.0.0.1:${serverPort}`;
  }

  // Prefer Vite dev server if running during development
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    const res = await fetch(`${PUBLIC_CLIENT_URL}/`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      return PUBLIC_CLIENT_URL;
    }
  } catch {
    // Dev server not listening; try built static dist served by backend
  }

  if (fs.existsSync(path.join(CLIENT_DIST_DIR, 'index.html'))) {
    return `http://127.0.0.1:${serverPort}`;
  }

  return PUBLIC_CLIENT_URL;
}

async function launchBrowser(): Promise<Browser> {
  if (CHROMIUM_EXECUTABLE_PATH && fs.existsSync(CHROMIUM_EXECUTABLE_PATH)) {
    return chromium.launch({
      headless: true,
      executablePath: CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
  }

  try {
    return await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
  } catch (err) {
    const fallbacks = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ];
    for (const candidate of fallbacks) {
      if (fs.existsSync(candidate)) {
        return chromium.launch({
          headless: true,
          executablePath: candidate,
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        });
      }
    }
    throw err;
  }
}

export interface ExportOutput {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  pageCount: number;
}

export async function runPlaywrightExport(
  project: CatalogProject,
  request: ExportRequest,
  serverPort: number
): Promise<ExportOutput> {
  // Always enforce canonical book order for Full Book export:
  // 1) Front Cover (if present), 2) All Product Pages, 3) Back Cover (if present)
  const frontCovers = project.pages.filter((p) => p.pageType === 'front-cover');
  const backCovers = project.pages.filter((p) => p.pageType === 'back-cover');
  const productPages = project.pages.filter(
    (p) => p.pageType !== 'front-cover' && p.pageType !== 'back-cover'
  );
  const normalizedProject: CatalogProject =
    request.scope === 'book'
      ? { ...project, pages: [...frontCovers, ...productPages, ...backCovers] }
      : request.scope === 'filtered'
        ? { ...project, pages: productPages }
        : project;

  const totalPages = normalizedProject.pages.length;
  let pageIndices: number[] = [];

  if (request.scope === 'book') {
    pageIndices = Array.from({ length: totalPages }, (_, i) => i);
  } else if (request.scope === 'current') {
    const idx = Math.max(
      0,
      Math.min(totalPages - 1, request.currentPageIndex ?? 0)
    );
    pageIndices = [idx];
  } else if (request.scope === 'selected') {
    const idSet = new Set(request.selectedPageIds || []);
    pageIndices = normalizedProject.pages
      .map((pg, idx) => (idSet.has(pg.id) ? idx : -1))
      .filter((idx) => idx >= 0);
  } else if (request.scope === 'range') {
    pageIndices = parsePageRange(request.pageRange || '1', totalPages);
  } else if (request.scope === 'filtered') {
    pageIndices = Array.from({ length: totalPages }, (_, i) => i);
  }

  if (pageIndices.length === 0) {
    throw new Error('No pages matched the selected export scope or page range.');
  }

  // Apply optional print margin/background overrides onto snapshot design safely without mutating stored project
  const effectiveProjectSnapshot: CatalogProject =
    request.marginOverrideMm || request.backgroundColorOverride
      ? {
          ...normalizedProject,
          design: {
            ...normalizedProject.design,
            ...(request.marginOverrideMm
              ? {
                  marginTopMm: request.marginOverrideMm.top,
                  marginRightMm: request.marginOverrideMm.right,
                  marginBottomMm: request.marginOverrideMm.bottom,
                  marginLeftMm: request.marginOverrideMm.left,
                }
              : {}),
            ...(request.backgroundColorOverride
              ? {
                  background: {
                    ...normalizedProject.design.background,
                    mode: 'solid' as const,
                    color: request.backgroundColorOverride,
                  },
                }
              : {}),
          },
        }
      : normalizedProject;

  const snapshotToken = putExportSnapshot(effectiveProjectSnapshot);
  const baseUrl = await resolveFrontendBaseUrl(serverPort);
  const oneBasedPages = pageIndices.map((i) => i + 1).join(',');
  const transparentBg = Boolean(
    request.transparentBackground &&
      (request.format === 'png' || request.format === 'images-zip')
  );

  const paperSize = request.paperSize || 'A4';
  const orientation = request.orientation || 'portrait';
  const paperDims = getExportPaperDimensionsMm(
    paperSize,
    orientation,
    request.customWidthMm,
    request.customHeightMm
  );

  const targetUrl = `${baseUrl}/print/${encodeURIComponent(project.id)}?snapshot=${encodeURIComponent(snapshotToken)}&pages=${encodeURIComponent(oneBasedPages)}&transparent=${transparentBg ? '1' : '0'}`;

  const safeBaseName =
    (request.fileName || project.name || 'umco-catalog')
      .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'umco-catalog';

  const dpi = Math.max(72, Math.min(1200, request.dpi ?? 300));
  const scaleFactor = dpi / 96;
  const isImageExport = request.format !== 'pdf';
  const browser = await launchBrowser();

  try {
    const context = await browser.newContext({
      viewport: {
        width: Math.max(900, Math.ceil((paperDims.widthMm * 96) / 25.4) + 40),
        height: Math.max(1200, Math.ceil((paperDims.heightMm * 96) / 25.4) + 40),
      },
      deviceScaleFactor: isImageExport ? scaleFactor : 1,
    });
    const page = await context.newPage();

    await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForSelector('[data-print-ready="true"]', { timeout: 30000 });

    // Wait for all custom fonts & images to fully decode
    await page.evaluate(async () => {
      await document.fonts.ready;
      const imgs = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          });
        })
      );
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });

    if (request.format === 'pdf') {
      await page.emulateMedia({ media: 'print' });
      const pdfBuffer = await page.pdf({
        width: `${paperDims.widthMm}mm`,
        height: `${paperDims.heightMm}mm`,
        printBackground: true,
        preferCSSPageSize: paperSize === 'A4' && orientation === 'portrait',
        margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      });
      return {
        buffer: Buffer.from(pdfBuffer),
        mimeType: 'application/pdf',
        fileName: `${safeBaseName}.pdf`,
        pageCount: pageIndices.length,
      };
    }

    // High-resolution 300 DPI image export (PNG / JPG / ZIP of PNGs)
    const pageElements = page.locator('.catalog-print-page');
    const count = await pageElements.count();
    if (count === 0) {
      throw new Error('No printable catalog pages rendered for export.');
    }

    const jpgQuality = Math.max(
      50,
      Math.min(100, request.jpgQuality ?? 92)
    );

    if (count === 1 && (request.format === 'png' || request.format === 'jpg')) {
      const el = pageElements.first();
      const imgBuffer = await el.screenshot({
        type: request.format === 'jpg' ? 'jpeg' : 'png',
        quality: request.format === 'jpg' ? jpgQuality : undefined,
        omitBackground: request.format === 'png' && transparentBg,
      });
      const ext = request.format === 'jpg' ? 'jpg' : 'png';
      return {
        buffer: Buffer.from(imgBuffer),
        mimeType: request.format === 'jpg' ? 'image/jpeg' : 'image/png',
        fileName: `${safeBaseName}-page-${String(pageIndices[0] + 1).padStart(2, '0')}.${ext}`,
        pageCount: 1,
      };
    }

    // Multiple pages or images-zip -> bundle cleanly into ZIP
    const zip = new JSZip();
    const imgExt = request.format === 'jpg' ? 'jpg' : 'png';
    for (let i = 0; i < count; i++) {
      const el = pageElements.nth(i);
      const buf = await el.screenshot({
        type: imgExt === 'jpg' ? 'jpeg' : 'png',
        quality: imgExt === 'jpg' ? jpgQuality : undefined,
        omitBackground: imgExt === 'png' && transparentBg,
      });
      const pageNum = String(pageIndices[i] + 1).padStart(2, '0');
      zip.file(`${safeBaseName}-page-${pageNum}.${imgExt}`, buf);
    }
    const zipBuffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    return {
      buffer: zipBuffer,
      mimeType: 'application/zip',
      fileName: `${safeBaseName}-pages-${imgExt}.zip`,
      pageCount: count,
    };
  } finally {
    await browser.close();
  }
}

export async function runWorkspacePlaywrightExport(
  project: CatalogProject,
  workspace: ProductOverviewWorkspace,
  request: WorkspaceExportRequest,
  serverPort: number
): Promise<{
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  pageCount: number;
}> {
  const baseUrl = await resolveFrontendBaseUrl(serverPort);
  const snapshotToken = putWorkspaceExportSnapshot(project, workspace);

  const transparentBg = Boolean(
    request.transparentBackground &&
      (request.format === 'png' || request.format === 'images-zip')
  );

  const pageIndex = Math.max(0, request.currentPageIndex ?? 0);
  const targetUrl = `${baseUrl}/print-workspace/${encodeURIComponent(project.id)}/${encodeURIComponent(workspace.id)}?snapshot=${encodeURIComponent(snapshotToken)}&scope=${encodeURIComponent(request.scope)}&pageIndex=${encodeURIComponent(String(pageIndex))}&transparent=${transparentBg ? '1' : '0'}`;

  const safeBaseName =
    (request.fileName || workspace.name || project.name || 'umco-workspace')
      .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'umco-workspace';

  const { widthMm, heightMm } = getWorkspaceDimensionsMm(
    workspace.pageSize,
    workspace.orientation,
    workspace.customWidthMm,
    workspace.customHeightMm
  );
  const cssWidthPx = Math.ceil((widthMm * 96) / 25.4);
  const cssHeightPx = Math.ceil((heightMm * 96) / 25.4);

  const wsDpi = Math.max(72, Math.min(1200, request.dpi ?? 300));
  const isImageExport = request.format !== 'pdf';
  const browser = await launchBrowser();

  try {
    const context = await browser.newContext({
      viewport: {
        width: Math.max(960, cssWidthPx + 80),
        height: Math.max(1200, cssHeightPx + 80),
      },
      deviceScaleFactor: isImageExport ? wsDpi / 96 : 1,
    });
    const page = await context.newPage();

    await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForSelector('[data-print-ready="true"]', { timeout: 30000 });

    await page.evaluate(async () => {
      await document.fonts.ready;
      const imgs = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          });
        })
      );
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r))
      );
    });

    const pageElements = page.locator('.workspace-print-page');
    const count = await pageElements.count();
    if (count === 0) {
      throw new Error('No printable workspace pages rendered for export.');
    }

    if (request.format === 'pdf') {
      await page.emulateMedia({ media: 'print' });
      const pdfBuffer = await page.pdf({
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      });
      return {
        buffer: Buffer.from(pdfBuffer),
        mimeType: 'application/pdf',
        fileName: `${safeBaseName}.pdf`,
        pageCount: count,
      };
    }

    const jpgQuality = Math.max(
      50,
      Math.min(100, request.jpgQuality ?? 92)
    );

    if (count === 1 && (request.format === 'png' || request.format === 'jpg')) {
      const el = pageElements.first();
      const imgBuffer = await el.screenshot({
        type: request.format === 'jpg' ? 'jpeg' : 'png',
        quality: request.format === 'jpg' ? jpgQuality : undefined,
        omitBackground: request.format === 'png' && transparentBg,
      });
      const ext = request.format === 'jpg' ? 'jpg' : 'png';
      return {
        buffer: Buffer.from(imgBuffer),
        mimeType: request.format === 'jpg' ? 'image/jpeg' : 'image/png',
        fileName: `${safeBaseName}-page-${String(pageIndex + 1).padStart(2, '0')}.${ext}`,
        pageCount: 1,
      };
    }

    const zip = new JSZip();
    const imgExt = request.format === 'jpg' ? 'jpg' : 'png';
    const startIdx = request.scope === 'current' ? pageIndex : 0;
    for (let i = 0; i < count; i++) {
      const el = pageElements.nth(i);
      const buf = await el.screenshot({
        type: imgExt === 'jpg' ? 'jpeg' : 'png',
        quality: imgExt === 'jpg' ? jpgQuality : undefined,
        omitBackground: imgExt === 'png' && transparentBg,
      });
      const pageNum = String(startIdx + i + 1).padStart(2, '0');
      zip.file(`${safeBaseName}-page-${pageNum}.${imgExt}`, buf);
    }
    const zipBuffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    return {
      buffer: zipBuffer,
      mimeType: 'application/zip',
      fileName: `${safeBaseName}-pages-${imgExt}.zip`,
      pageCount: count,
    };
  } finally {
    await browser.close();
  }
}
