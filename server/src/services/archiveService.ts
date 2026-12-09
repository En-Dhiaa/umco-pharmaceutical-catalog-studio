import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { v4 as uuidv4 } from 'uuid';
import {
  ASSETS_DEMO_DIR,
  ASSETS_UPLOADS_DIR,
  FONTS_DIR,
} from '../config.js';
import { catalogProjectSchema } from '../../../shared/schemas.js';
import type { CatalogProject, FontAsset } from '../../../shared/types.js';
import { getProject } from './projectService.js';
import { insertProjectTree } from '../db/database.js';

const ARCHIVE_FORMAT_VERSION = '1.0.0';

interface ArchiveManifest {
  format: 'umco-catalog-archive';
  archiveVersion: string;
  exportedAt: string;
  projectId: string;
  projectName: string;
  assetMappings: Array<{
    originalUrl: string;
    archivePath: string;
    fileName: string;
    category: 'demo' | 'upload';
    mimeType?: string;
  }>;
  fontMappings: Array<{
    family: string;
    name: string;
    weight: string;
    style: string;
    format: FontAsset['format'];
    role: FontAsset['role'];
    isBuiltin: boolean;
    originalUrl: string;
    archivePath: string;
    fileName: string;
  }>;
}

function collectReferencedAssetUrls(project: CatalogProject): string[] {
  const urls = new Set<string>();
  for (const prod of project.products) {
    for (const img of prod.productImages) {
      if (img.url) urls.add(img.url);
    }
  }
  if (project.design.background.imageUrl) {
    urls.add(project.design.background.imageUrl);
  }
  if (project.design.header.logoAssetUrl) {
    urls.add(project.design.header.logoAssetUrl);
  }
  if (project.design.footer.logoCustomUrl) {
    urls.add(project.design.footer.logoCustomUrl);
  }
  for (const pg of project.pages) {
    if (pg.coverImage?.url) urls.add(pg.coverImage.url);
    const ov = pg.designOverride;
    if (ov?.background?.imageUrl) urls.add(ov.background.imageUrl);
    if (ov?.header?.logoAssetUrl) urls.add(ov.header.logoAssetUrl);
    if (ov?.footer?.logoCustomUrl) urls.add(ov.footer.logoCustomUrl);
  }
  for (const ws of project.workspaces || []) {
    if (ws.design.backgroundImageUrl) urls.add(ws.design.backgroundImageUrl);
    if (ws.design.logoUrl) urls.add(ws.design.logoUrl);
    for (const pageBg of Object.values(ws.pageBackgrounds || {})) {
      if (pageBg.backgroundImageUrl) urls.add(pageBg.backgroundImageUrl);
    }
    for (const ov of Object.values(ws.cardOverrides || {})) {
      if (ov.overrideImageUrl) urls.add(ov.overrideImageUrl);
    }
  }
  return Array.from(urls);
}

function resolveAssetFile(url: string): {
  filePath: string;
  category: 'demo' | 'upload';
  fileName: string;
} | null {
  if (url.startsWith('/api/assets/demo/')) {
    const fileName = decodeURIComponent(
      url.replace('/api/assets/demo/', '').split('?')[0]
    );
    const safeName = path.basename(fileName);
    const filePath = path.join(ASSETS_DEMO_DIR, safeName);
    if (fs.existsSync(filePath)) {
      return { filePath, category: 'demo', fileName: safeName };
    }
  }
  if (url.startsWith('/api/assets/uploads/')) {
    const fileName = decodeURIComponent(
      url.replace('/api/assets/uploads/', '').split('?')[0]
    );
    const safeName = path.basename(fileName);
    const filePath = path.join(ASSETS_UPLOADS_DIR, safeName);
    if (fs.existsSync(filePath)) {
      return { filePath, category: 'upload', fileName: safeName };
    }
  }
  return null;
}

export async function exportProjectArchive(
  db: DatabaseSync,
  projectId: string
): Promise<{ buffer: Buffer; fileName: string }> {
  const project = getProject(db, projectId);
  if (!project) {
    throw new Error('Project not found');
  }

  const zip = new JSZip();
  const assetMappings: ArchiveManifest['assetMappings'] = [];
  const fontMappings: ArchiveManifest['fontMappings'] = [];

  const referencedUrls = collectReferencedAssetUrls(project);
  for (const url of referencedUrls) {
    const resolved = resolveAssetFile(url);
    if (resolved) {
      const archivePath = `assets/${resolved.category}/${resolved.fileName}`;
      const fileData = fs.readFileSync(resolved.filePath);
      zip.file(archivePath, fileData);
      assetMappings.push({
        originalUrl: url,
        archivePath,
        fileName: resolved.fileName,
        category: resolved.category,
      });
    }
  }

  // Collect referenced font families
  const referencedFamilies = new Set<string>([
    project.design.typography.arabicHeadingFont,
    project.design.typography.arabicBodyFont,
    project.design.typography.englishHeadingFont,
    project.design.typography.englishBodyFont,
    project.design.header.arabicFontFamily,
    project.design.header.englishFontFamily,
    project.design.columnHeadings.fontFamily,
  ]);
  for (const prod of project.products) {
    if (prod.displaySettings.nameFontFamily) {
      referencedFamilies.add(prod.displaySettings.nameFontFamily);
    }
    if (prod.displaySettings.arabicDescFontFamily) {
      referencedFamilies.add(prod.displaySettings.arabicDescFontFamily);
    }
  }

  const allFonts = db
    .prepare('SELECT * FROM fonts')
    .all() as Array<{
    name: string;
    family: string;
    weight: string;
    style: string;
    format: FontAsset['format'];
    filename: string;
    url: string;
    role: FontAsset['role'];
    is_builtin: number;
  }>;

  for (const f of allFonts) {
    if (!referencedFamilies.has(f.family)) continue;
    const fontPath = path.join(FONTS_DIR, path.basename(f.filename));
    if (!fs.existsSync(fontPath)) continue;
    const archivePath = `fonts/${path.basename(f.filename)}`;
    zip.file(archivePath, fs.readFileSync(fontPath));
    fontMappings.push({
      family: f.family,
      name: f.name,
      weight: f.weight,
      style: f.style,
      format: f.format,
      role: f.role,
      isBuiltin: Boolean(f.is_builtin),
      originalUrl: f.url,
      archivePath,
      fileName: path.basename(f.filename),
    });
  }

  const manifest: ArchiveManifest = {
    format: 'umco-catalog-archive',
    archiveVersion: ARCHIVE_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    projectId: project.id,
    projectName: project.name,
    assetMappings,
    fontMappings,
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('project.json', JSON.stringify(project, null, 2));

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const safeSlug = project.name
    .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'umco-catalog';

  return {
    buffer,
    fileName: `${safeSlug}.umco-project.zip`,
  };
}

export interface ImportArchiveResult {
  project: CatalogProject;
  warnings: string[];
}

export async function importProjectArchive(
  db: DatabaseSync,
  zipBuffer: Buffer
): Promise<ImportArchiveResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(zipBuffer);
  } catch {
    throw new Error('Invalid archive file: unable to read ZIP contents.');
  }

  const manifestFile = zip.file('manifest.json');
  const projectFile = zip.file('project.json');
  if (!manifestFile || !projectFile) {
    throw new Error(
      'Invalid UMCO archive: missing required manifest.json or project.json.'
    );
  }

  let manifest: ArchiveManifest;
  let rawProject: unknown;
  try {
    manifest = JSON.parse(await manifestFile.async('text')) as ArchiveManifest;
    rawProject = JSON.parse(await projectFile.async('text'));
  } catch {
    throw new Error('Invalid JSON structure inside project archive.');
  }

  if (manifest.format !== 'umco-catalog-archive') {
    throw new Error('Unsupported archive format identifier.');
  }

  const parsed = catalogProjectSchema.safeParse(rawProject);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(
      `Project schema validation failed at "${firstIssue?.path.join('.') || 'root'}": ${firstIssue?.message || 'invalid data'}`
    );
  }

  const projectData = parsed.data;
  const warnings: string[] = [];
  const urlReplacementMap = new Map<string, string>();
  const now = new Date().toISOString();

  // Extract assets safely without touching DB first
  for (const mapping of manifest.assetMappings || []) {
    const entry = zip.file(mapping.archivePath);
    if (!entry) {
      warnings.push(`Missing asset in archive: ${mapping.archivePath}`);
      continue;
    }
    if (mapping.category === 'demo') {
      const demoPath = path.join(
        ASSETS_DEMO_DIR,
        path.basename(mapping.fileName)
      );
      if (fs.existsSync(demoPath)) {
        urlReplacementMap.set(
          mapping.originalUrl,
          `/api/assets/demo/${path.basename(mapping.fileName)}`
        );
        continue;
      }
    }
    const ext = path.extname(mapping.fileName) || '.png';
    const newFilename = `imp-${uuidv4().slice(0, 8)}${ext}`;
    const targetPath = path.join(ASSETS_UPLOADS_DIR, newFilename);
    const bytes = await entry.async('nodebuffer');
    fs.writeFileSync(targetPath, bytes);
    const newUrl = `/api/assets/uploads/${newFilename}`;
    urlReplacementMap.set(mapping.originalUrl, newUrl);

    const extLower = ext.toLowerCase();
    const mimeType =
      extLower === '.jpg' || extLower === '.jpeg'
        ? 'image/jpeg'
        : extLower === '.webp'
          ? 'image/webp'
          : 'image/png';

    db.prepare(`
      INSERT INTO assets (id, name, original_name, category, mime_type, size_bytes, filename, url, is_builtin, created_at)
      VALUES (?, ?, ?, 'other', ?, ?, ?, ?, 0, ?)
    `).run(
      `ast-${uuidv4().slice(0, 8)}`,
      path.basename(mapping.fileName, ext),
      mapping.fileName,
      mimeType,
      bytes.length,
      newFilename,
      newUrl,
      now
    );
  }

  // Extract custom fonts if not already present
  for (const fm of manifest.fontMappings || []) {
    const entry = zip.file(fm.archivePath);
    if (!entry) {
      warnings.push(`Missing font file in archive: ${fm.archivePath}`);
      continue;
    }
    const safeFontName = path.basename(fm.fileName);
    const targetFontPath = path.join(FONTS_DIR, safeFontName);
    if (!fs.existsSync(targetFontPath)) {
      const fontBytes = await entry.async('nodebuffer');
      fs.writeFileSync(targetFontPath, fontBytes);
      db.prepare(`
        INSERT OR IGNORE INTO fonts (id, name, family, weight, style, format, filename, url, role, is_builtin, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).run(
        `font-${uuidv4().slice(0, 8)}`,
        fm.name,
        fm.family,
        fm.weight,
        fm.style,
        fm.format,
        safeFontName,
        `/api/fonts/files/${encodeURIComponent(safeFontName)}`,
        fm.role,
        now
      );
    }
  }

  // Verify every asset URL referenced in project is resolvable
  const remapUrl = (url: string): string => {
    if (!url) return url;
    if (urlReplacementMap.has(url)) {
      return urlReplacementMap.get(url)!;
    }
    const localMatch = resolveAssetFile(url);
    if (!localMatch && (url.startsWith('/api/') || url.startsWith('assets/'))) {
      warnings.push(`Referenced asset not found locally: ${url}`);
    }
    return url;
  };

  const newProjectId = `proj-${uuidv4().slice(0, 8)}`;
  const prodIdMap = new Map<string, string>();
  const products = projectData.products.map((p) => {
    const newPid = `prod-${uuidv4().slice(0, 8)}`;
    prodIdMap.set(p.id, newPid);
    return {
      ...p,
      id: newPid,
      productImages: p.productImages.map((img) => ({
        ...img,
        id: `img-${uuidv4().slice(0, 8)}`,
        url: remapUrl(img.url),
      })),
      createdAt: now,
      updatedAt: now,
    };
  });

  const pages = projectData.pages.map((pg) => ({
    ...pg,
    id: `page-${uuidv4().slice(0, 8)}`,
    coverImage: pg.coverImage
      ? {
          ...pg.coverImage,
          url: remapUrl(pg.coverImage.url),
        }
      : pg.coverImage,
    placements: pg.placements.map((pl) => ({
      ...pl,
      placementId: `plc-${uuidv4().slice(0, 8)}`,
      productId: prodIdMap.get(pl.productId) || pl.productId,
    })),
    designOverride: pg.designOverride
      ? {
          ...pg.designOverride,
          background: pg.designOverride.background
            ? {
                ...pg.designOverride.background,
                imageUrl: pg.designOverride.background.imageUrl
                  ? remapUrl(pg.designOverride.background.imageUrl)
                  : pg.designOverride.background.imageUrl,
              }
            : undefined,
          header: pg.designOverride.header
            ? {
                ...pg.designOverride.header,
                logoAssetUrl: pg.designOverride.header.logoAssetUrl
                  ? remapUrl(pg.designOverride.header.logoAssetUrl)
                  : pg.designOverride.header.logoAssetUrl,
              }
            : undefined,
          footer: pg.designOverride.footer
            ? {
                ...pg.designOverride.footer,
                logoCustomUrl: pg.designOverride.footer.logoCustomUrl
                  ? remapUrl(pg.designOverride.footer.logoCustomUrl)
                  : pg.designOverride.footer.logoCustomUrl,
              }
            : undefined,
        }
      : null,
  }));

  const workspaces = (projectData.workspaces || []).map((ws) => {
    const nextOverrides: typeof ws.cardOverrides = {};
    for (const [k, v] of Object.entries(ws.cardOverrides || {})) {
      const mappedKey = prodIdMap.get(k) || k;
      nextOverrides[mappedKey] = {
        ...v,
        overrideImageUrl: v.overrideImageUrl ? remapUrl(v.overrideImageUrl) : v.overrideImageUrl,
      };
    }
    const nextPageBgs: typeof ws.pageBackgrounds = {};
    for (const [pgKey, bg] of Object.entries(ws.pageBackgrounds || {})) {
      nextPageBgs[pgKey] = {
        ...bg,
        backgroundImageUrl: remapUrl(bg.backgroundImageUrl),
      };
    }
    return {
      ...ws,
      id: `ws-${uuidv4().slice(0, 8)}`,
      selectedProductIds: ws.selectedProductIds.map(
        (pid) => prodIdMap.get(pid) || pid
      ),
      excludedProductIds: (ws.excludedProductIds || []).map(
        (pid) => prodIdMap.get(pid) || pid
      ),
      duplicatedCards: (ws.duplicatedCards || []).map((dup) => ({
        ...dup,
        productId: prodIdMap.get(dup.productId) || dup.productId,
        insertAfterKey: dup.insertAfterKey
          ? prodIdMap.get(dup.insertAfterKey) || dup.insertAfterKey
          : undefined,
      })),
      pageBackgrounds: nextPageBgs,
      cardOverrides: nextOverrides,
      ordering: {
        ...ws.ordering,
        manualProductIds: ws.ordering.manualProductIds.map(
          (pid) => prodIdMap.get(pid) || pid
        ),
      },
      design: {
        ...ws.design,
        backgroundImageUrl: remapUrl(ws.design.backgroundImageUrl),
        logoUrl: remapUrl(ws.design.logoUrl),
      },
      createdAt: now,
      updatedAt: now,
    };
  });

  const importedProject: CatalogProject = {
    ...projectData,
    id: newProjectId,
    name: `${projectData.name} (Imported)`,
    isDemo: false,
    design: {
      ...projectData.design,
      background: {
        ...projectData.design.background,
        imageUrl: remapUrl(projectData.design.background.imageUrl),
      },
      header: {
        ...projectData.design.header,
        logoAssetUrl: remapUrl(projectData.design.header.logoAssetUrl),
      },
      footer: {
        ...projectData.design.footer,
        logoCustomUrl: remapUrl(projectData.design.footer.logoCustomUrl),
      },
    },
    products,
    pages,
    workspaces,
    createdAt: now,
    updatedAt: now,
  };

  insertProjectTree(db, importedProject);
  return { project: importedProject, warnings };
}
