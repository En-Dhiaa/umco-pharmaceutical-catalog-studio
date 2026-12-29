import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { v4 as uuidv4 } from 'uuid';
import { ASSETS_UPLOADS_DIR, ROOT_DIR } from '../config.js';
import { createDefaultPageDesign } from '../../../shared/defaults.js';
import type {
  CatalogPage,
  CatalogProject,
  Product,
} from '../../../shared/types.js';
import { getProject, saveProject } from './projectService.js';
import { insertProjectTree } from '../db/database.js';

const execFileAsync = promisify(execFile);

export interface ScannedImageFile {
  fileName: string;
  fullPath: string;
  format: string;
  mode: string;
  width: number;
  height: number;
  hasAlpha: boolean;
  sizeBytes: number;
  normalizedKey: string;
}

export interface DocxExtractionResult {
  attempted: boolean;
  filePath: string;
  status: 'extracted' | 'missing' | 'password_failed' | 'error';
  message: string;
  paragraphs: string[];
  tables: string[][][];
}

export interface SourceScanResult {
  imagesDir: string;
  fullCatalogImagePath: string | null;
  docx: DocxExtractionResult;
  images: ScannedImageFile[];
}

export function normalizeMatchKey(raw: string): string {
  return raw
    .replace(/\.(png|jpe?g|webp|svg)$/i, '')
    .replace(/\bcopy\b/gi, '')
    .replace(/\(\d+\)/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '');
}

const KNOWN_SYNONYM_MAP: Record<string, string[]> = {
  adapalen: ['apalene', 'adapalene'],
  clotrimazole: ['coltrimazole', 'clotrimazole'],
  dactazontopicalcream: ['دكتازون1'],
  dactazonoralgel: ['دكتازون2'],
  umcovate: ['يمكوفيت', 'يمكوفيتمرهم'],
  umcocort: ['يكموكورتكريم', 'يكموكورتمرهم'],
  umcocortn: ['يكموكورتnكريم', 'يكموكورتnمرهم'],
  nystazin: ['نستازينكريم', 'نستازينمرهم'],
  carebaby: ['كيربيبيكريم'],
  lidopainspray: ['ليدوبينبخاخ'],
  hexodent: ['هيكسودنتفراولة', 'هيكسودنتنعناع'],
  sodiwash: ['صوديووش'],
  vagiwash: ['فاجيووش'],
  vagicid: ['فاجيسيد'],
  femalecare: ['فيميلكير'],
  lactiwash: ['لاكتيووش'],
  nstacomb: ['nystacombcream', 'nystacomboint'],
  facid: ['facidcream', 'facidointment'],
  hydrocortisone: ['hydrocortisone', 'hydrocortisoneointment'],
};

export function matchImagesForProductName(
  productName: string,
  images: ScannedImageFile[]
): { matches: ScannedImageFile[]; confidence: 'exact' | 'normalized' | 'none' } {
  const key = normalizeMatchKey(productName);
  if (!key) return { matches: [], confidence: 'none' };

  // 1. Direct normalized substring/equality check
  const direct = images.filter((img) => img.normalizedKey === key);
  if (direct.length > 0) {
    return { matches: direct, confidence: 'exact' };
  }

  // 2. Synonym / bilingual alias map
  const aliases = KNOWN_SYNONYM_MAP[key];
  if (aliases) {
    const aliasMatches = images.filter((img) =>
      aliases.includes(img.normalizedKey)
    );
    if (aliasMatches.length > 0) {
      return { matches: aliasMatches, confidence: 'normalized' };
    }
  }

  // 3. Partial contains check when unambiguous
  const partial = images.filter(
    (img) =>
      (img.normalizedKey.includes(key) && key.length >= 4) ||
      (key.includes(img.normalizedKey) && img.normalizedKey.length >= 4)
  );
  if (partial.length === 1) {
    return { matches: partial, confidence: 'normalized' };
  }

  return { matches: [], confidence: 'none' };
}

export async function inspectImagesDirectory(
  imagesDir: string
): Promise<ScannedImageFile[]> {
  if (!fs.existsSync(imagesDir)) return [];

  const pyScript = `
import os, json, sys
from PIL import Image
d = sys.argv[1]
out = []
for fn in sorted(os.listdir(d)):
    p = os.path.join(d, fn)
    if not os.path.isfile(p):
        continue
    if not fn.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
        continue
    try:
        with Image.open(p) as im:
            has_alpha = im.mode in ('RGBA', 'LA') or ('transparency' in im.info)
            out.append({
                'fileName': fn,
                'fullPath': p,
                'format': im.format or '',
                'mode': im.mode,
                'width': im.width,
                'height': im.height,
                'hasAlpha': bool(has_alpha),
                'sizeBytes': os.path.getsize(p),
            })
    except Exception:
        pass
print(json.dumps(out, ensure_ascii=False))
`;

  try {
    const { stdout } = await execFileAsync('python', ['-c', pyScript, imagesDir], {
      maxBuffer: 10 * 1024 * 1024,
    });
    const raw = JSON.parse(stdout) as Array<Omit<ScannedImageFile, 'normalizedKey'>>;
    return raw.map((item) => ({
      ...item,
      normalizedKey: normalizeMatchKey(item.fileName),
    }));
  } catch {
    // Fallback filesystem scan if Python PIL is unavailable
    return fs
      .readdirSync(imagesDir)
      .filter((fn) => /\.(png|jpe?g|webp)$/i.test(fn))
      .map((fn) => {
        const fullPath = path.join(imagesDir, fn);
        return {
          fileName: fn,
          fullPath,
          format: path.extname(fn).slice(1).toUpperCase(),
          mode: 'RGB',
          width: 0,
          height: 0,
          hasAlpha: fn.toLowerCase().endsWith('.png'),
          sizeBytes: fs.statSync(fullPath).size,
          normalizedKey: normalizeMatchKey(fn),
        };
      });
  }
}

export async function extractDocxLocally(
  docxPath: string,
  password: string
): Promise<DocxExtractionResult> {
  if (!docxPath || !fs.existsSync(docxPath)) {
    return {
      attempted: false,
      filePath: docxPath,
      status: 'missing',
      message: 'Word document not found at supplied path.',
      paragraphs: [],
      tables: [],
    };
  }

  const pyScript = `
import sys, json, io
import msoffcrypto
from docx import Document

src, pwd = sys.argv[1], sys.argv[2]
try:
    with open(src, 'rb') as f:
        of = msoffcrypto.OfficeFile(f)
        buf = io.BytesIO()
        if of.is_encrypted():
            try:
                of.load_key(password=pwd)
                of.decrypt(buf)
            except Exception as e:
                print(json.dumps({'status': 'password_failed', 'message': f'Password rejected by Word document: {str(e)}'}))
                sys.exit(0)
        else:
            buf = io.BytesIO(f.read())
        buf.seek(0)
        doc = Document(buf)
        paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        tables = [[[c.text.strip() for c in r.cells] for r in t.rows] for t in doc.tables]
        print(json.dumps({'status': 'extracted', 'message': 'Extracted successfully', 'paragraphs': paragraphs, 'tables': tables}, ensure_ascii=False))
except Exception as e:
    print(json.dumps({'status': 'error', 'message': str(e)}))
`;

  try {
    const { stdout } = await execFileAsync(
      'python',
      ['-c', pyScript, docxPath, password],
      { maxBuffer: 20 * 1024 * 1024 }
    );
    const parsed = JSON.parse(stdout) as {
      status: DocxExtractionResult['status'];
      message: string;
      paragraphs?: string[];
      tables?: string[][][];
    };
    return {
      attempted: true,
      filePath: docxPath,
      status: parsed.status,
      message: parsed.message,
      paragraphs: parsed.paragraphs || [],
      tables: parsed.tables || [],
    };
  } catch (err) {
    const e = err as NodeJS.ErrnoException & { stderr?: string };
    let message =
      err instanceof Error ? err.message : 'DOCX extraction failed';
    if (e.code === 'ENOENT') {
      message =
        'Python runtime (python) was not found on this PC. Encrypted Word (.docx) extraction requires Python 3 with msoffcrypto-tool and python-docx.';
    } else if (e.stderr && /No module named/i.test(e.stderr)) {
      message = `Missing Python library for Word extraction (${e.stderr.trim()}). Install msoffcrypto-tool and python-docx.`;
    }
    return {
      attempted: true,
      filePath: docxPath,
      status: 'error',
      message,
      paragraphs: [],
      tables: [],
    };
  }
}

export async function scanDefaultWorkspaceSources(params?: {
  imagesDir?: string;
  docxPath?: string;
  docxPassword?: string;
  fullCatalogImagePath?: string;
}): Promise<SourceScanResult> {
  const imagesDir =
    params?.imagesDir || path.join(ROOT_DIR, 'الصور المفرغة');
  const docxPath =
    params?.docxPath ||
    path.join(ROOT_DIR, 'قائمة الاصناف تسعيرات معدلـــــــــــة 2026.docx');
  const fullCatalogCandidate =
    params?.fullCatalogImagePath ||
    path.join(ROOT_DIR, 'صورة للاصناف كلها.jpg');

  const [images, docx] = await Promise.all([
    inspectImagesDirectory(imagesDir),
    extractDocxLocally(docxPath, params?.docxPassword ?? 'A1A'),
  ]);

  return {
    imagesDir,
    fullCatalogImagePath: fs.existsSync(fullCatalogCandidate)
      ? fullCatalogCandidate
      : null,
    docx,
    images,
  };
}

/**
 * Normalizes and optimizes an imported package image into storage/assets/uploads/:
 * - Converts CMYK JPEGs to sRGB so browsers & Chromium PDF render colors accurately
 * - Keeps RGBA transparency intact on PNGs
 * - Scales ultra-huge images (>1400px) cleanly while preserving aspect ratio for crisp 300 DPI print
 */
export async function importPackageImageToStorage(
  db: DatabaseSync,
  sourcePath: string,
  displayName: string
): Promise<{ assetId: string; url: string; width: number; height: number; hasAlpha: boolean }> {
  const originalName = path.basename(sourcePath);
  const existing = db
    .prepare(
      `SELECT id, filename, url FROM assets WHERE original_name = ? AND category = 'product' AND is_builtin = 0 LIMIT 1`
    )
    .get(originalName) as { id: string; filename: string; url: string } | undefined;

  if (
    existing &&
    fs.existsSync(path.join(ASSETS_UPLOADS_DIR, path.basename(existing.filename)))
  ) {
    return {
      assetId: existing.id,
      url: existing.url,
      width: 0,
      height: 0,
      hasAlpha: originalName.toLowerCase().endsWith('.png'),
    };
  }

  const assetId = `ast-${uuidv4().slice(0, 8)}`;
  const extRaw = path.extname(sourcePath).toLowerCase();
  const isPng = extRaw === '.png';
  const outExt = isPng ? '.png' : '.jpg';
  const outFilename = `${assetId}${outExt}`;
  const outPath = path.join(ASSETS_UPLOADS_DIR, outFilename);

  const pyNormalize = `
import sys, json, os
from PIL import Image
src, dst, is_png = sys.argv[1], sys.argv[2], sys.argv[3] == '1'
with Image.open(src) as im:
    has_alpha = im.mode in ('RGBA', 'LA') or ('transparency' in im.info)
    if is_png:
        out_im = im.convert('RGBA')
        bbox = out_im.getbbox()
        if bbox:
            # Trim excess empty transparent margin cleanly while leaving 16px breathing edge
            pad = 16
            x1 = max(0, bbox[0] - pad)
            y1 = max(0, bbox[1] - pad)
            x2 = min(out_im.width, bbox[2] + pad)
            y2 = min(out_im.height, bbox[3] + pad)
            out_im = out_im.crop((x1, y1, x2, y2))
        if max(out_im.width, out_im.height) > 1400:
            out_im.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
        out_im.save(dst, format='PNG', optimize=True)
        print(json.dumps({'width': out_im.width, 'height': out_im.height, 'hasAlpha': True}))
    else:
        out_im = im.convert('RGB')
        if max(out_im.width, out_im.height) > 1400:
            out_im.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
        out_im.save(dst, format='JPEG', quality=93)
        print(json.dumps({'width': out_im.width, 'height': out_im.height, 'hasAlpha': False}))
`;

  let width = 0;
  let height = 0;
  let hasAlpha = isPng;

  try {
    const { stdout } = await execFileAsync('python', [
      '-c',
      pyNormalize,
      sourcePath,
      outPath,
      isPng ? '1' : '0',
    ]);
    const info = JSON.parse(stdout) as {
      width: number;
      height: number;
      hasAlpha: boolean;
    };
    width = info.width;
    height = info.height;
    hasAlpha = info.hasAlpha;
  } catch {
    fs.copyFileSync(sourcePath, outPath);
  }

  const stat = fs.statSync(outPath);
  const url = `/api/assets/uploads/${outFilename}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO assets (id, name, original_name, category, mime_type, size_bytes, filename, url, is_builtin, created_at)
    VALUES (?, ?, ?, 'product', ?, ?, ?, ?, 0, ?)
  `).run(
    assetId,
    displayName,
    path.basename(sourcePath),
    isPng ? 'image/png' : 'image/jpeg',
    stat.size,
    outFilename,
    url,
    now
  );

  return { assetId, url, width, height, hasAlpha };
}

const CATEGORY_SORT_ORDER = [
  'Dermatology & Skin Care',
  'Pediatric Skin Care',
  'Anorectal & Proctology',
  'Musculoskeletal & Analgesics',
  'Oral & Dental Care',
  'Gynecology & Intimate Care',
  'Ophthalmology',
  'ENT',
  'Gastroenterology',
  'Respiratory System',
  'General Medicine',
  'Needs Classification Review',
];

const SUBCATEGORY_SORT_ORDER = [
  'Skin Pigmentation',
  'Acne',
  'Skin Hydration & Repair',
  'Burns & Wound Care',
  'Bacterial Skin Infections',
  'Antibiotic + Steroid Combinations',
  'Topical Corticosteroids',
  'Topical Antifungals',
  'Diaper Rash & Antifungal Barrier',
  'Hemorrhoids & Anal Fissures',
  'Topical NSAID Analgesics',
  'Counter-Irritant Rubs',
  'Topical Local Anaesthetics',
  'Local Anaesthetic Spray',
  'Oral Antifungal',
  'Oral Antiseptic & Anaesthetic',
  'Antiseptic Mouthwash',
  'Denture Adhesive',
  'Vaginal Antifungal',
  'Intimate Lubricant',
  'Vaginal Douches & Cleansers',
];

export function organizeProductsIntoFourPerPage(
  products: Product[],
  perPage = 4
): { sortedProducts: Product[]; pages: CatalogPage[] } {
  const catRank = (cat?: string) => {
    const idx = CATEGORY_SORT_ORDER.indexOf(cat || '');
    return idx >= 0 ? idx : 99;
  };
  const subRank = (sub?: string) => {
    const idx = SUBCATEGORY_SORT_ORDER.indexOf(sub || '');
    return idx >= 0 ? idx : 99;
  };

  const sortedProducts = [...products].sort((a, b) => {
    const ca = catRank(a.therapeuticCategory);
    const cb = catRank(b.therapeuticCategory);
    if (ca !== cb) return ca - cb;
    const sa = subRank(a.subcategory);
    const sb = subRank(b.subcategory);
    if (sa !== sb) return sa - sb;
    return (a.subcategory || '').localeCompare(b.subcategory || '');
  });

  const pages: CatalogPage[] = [];
  for (let i = 0; i < sortedProducts.length; i += perPage) {
    const slice = sortedProducts.slice(i, i + perPage);
    const cats = Array.from(
      new Set(slice.map((p) => p.therapeuticCategory || 'Catalog'))
    );
    const subs = Array.from(
      new Set(slice.map((p) => p.subcategory).filter(Boolean))
    );
    const pageTitle =
      subs.length > 0 ? subs.slice(0, 2).join(' & ') : cats.join(' & ');

    pages.push({
      id: `page-${uuidv4().slice(0, 8)}`,
      name: pageTitle || `Page ${pages.length + 1}`,
      placements: slice.map((p) => ({
        placementId: `plc-${uuidv4().slice(0, 8)}`,
        productId: p.id,
        rowHeightMm: null,
      })),
      pageNumberOverride: null,
      designOverride: null,
    });
  }

  if (pages.length === 0) {
    pages.push({
      id: `page-${uuidv4().slice(0, 8)}`,
      name: 'Page 1',
      placements: [],
      pageNumberOverride: null,
      designOverride: null,
    });
  }

  return { sortedProducts, pages };
}

export interface ResearchReportRow {
  productId: string;
  productName: string;
  therapeuticCategory: string;
  subcategory: string;
  therapeuticUse: string;
  activeIngredients: string;
  dosageForm: string;
  matchedImage: string;
  imageStatus: string;
  alternatives: string;
  matchClasses: string;
  researchStatus: string;
  classificationStatus: string;
  pageNumber: string;
  rowOrder: number;
  sources: string;
}

export function buildResearchReport(project: CatalogProject): ResearchReportRow[] {
  const prodMap = new Map(project.products.map((p) => [p.id, p]));
  const placementLocation = new Map<string, { pageNumber: string; rowOrder: number }>();

  let productPageCounter = 0;
  project.pages.forEach((pg) => {
    if (pg.pageType === 'front-cover' || pg.pageType === 'back-cover') {
      return;
    }
    const num =
      pg.pageNumberOverride ||
      String(
        (project.design.footer.pageNumberBadge.startNumber ?? 1) +
          productPageCounter
      ).padStart(2, '0');
    productPageCounter += 1;
    pg.placements.forEach((pl, rIdx) => {
      if (!placementLocation.has(pl.productId)) {
        placementLocation.set(pl.productId, { pageNumber: num, rowOrder: rIdx + 1 });
      }
    });
  });

  return project.products.map((p) => {
    const loc = placementLocation.get(p.id);
    const ings = p.activeIngredients
      .map((i) => `${i.name}${i.amount ? ` ${i.amount}${i.unit ? (i.unit === '%' ? '%' : ` ${i.unit}`) : ''}` : ''}`)
      .join(' + ');
    const alts = p.alternatives
      .filter((a) => a.status !== 'rejected')
      .map((a) => `${a.name} [${a.status || 'pending_review'}]`)
      .join('; ');
    const classes = Array.from(
      new Set(p.alternatives.map((a) => a.matchClass).filter(Boolean))
    ).join(', ');
    const sources = Array.from(
      new Set([
        ...(p.research?.sources || []),
        ...p.alternatives.map((a) => a.sourceUrl).filter((u): u is string => Boolean(u)),
      ])
    ).join(' | ');

    return {
      productId: p.id,
      productName: p.productName,
      therapeuticCategory: p.therapeuticCategory || 'Needs Classification Review',
      subcategory: p.subcategory || '',
      therapeuticUse: p.therapeuticUse || '',
      activeIngredients: ings,
      dosageForm: p.dosageForm,
      matchedImage:
        p.imageMatch?.fileName ||
        p.productImages[0]?.alt ||
        (p.productImages[0] ? path.basename(p.productImages[0].url) : 'Missing'),
      imageStatus:
        p.imageMatch?.status ||
        (p.productImages.length > 0 ? 'matched' : 'missing'),
      alternatives: alts,
      matchClasses: classes,
      researchStatus: p.research?.status || 'pending_review',
      classificationStatus: p.classificationStatus || 'needs_review',
      pageNumber: loc?.pageNumber || 'Unplaced',
      rowOrder: loc?.rowOrder || 0,
      sources,
    };
  });
}

export function researchReportToCsv(rows: ResearchReportRow[]): string {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const headers = [
    'Product',
    'Category',
    'Subcategory',
    'Therapeutic Use',
    'Ingredients',
    'Dosage Form',
    'Image',
    'Image Status',
    'Alternatives',
    'Match Classes',
    'Research Status',
    'Classification Status',
    'Page Number',
    'Row Order',
    'Sources',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.productName,
        r.therapeuticCategory,
        r.subcategory,
        r.therapeuticUse,
        r.activeIngredients,
        r.dosageForm,
        r.matchedImage,
        r.imageStatus,
        r.alternatives,
        r.matchClasses,
        r.researchStatus,
        r.classificationStatus,
        r.pageNumber,
        r.rowOrder,
        r.sources,
      ]
        .map(esc)
        .join(',')
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function commitBulkImportToProject(
  db: DatabaseSync,
  options: {
    targetProjectId?: string;
    newProjectName?: string;
    products: Product[];
    overwriteExisting?: boolean;
    perPage?: number;
  }
): CatalogProject {
  const now = new Date().toISOString();
  const perPage = options.perPage || 4;

  let existingProject: CatalogProject | null = null;
  if (options.targetProjectId) {
    existingProject = getProject(db, options.targetProjectId);
  }

  let finalProducts: Product[] = options.products;
  if (existingProject && !options.overwriteExisting) {
    const existingByName = new Map(
      existingProject.products.map((p) => [
        p.productName.trim().toLowerCase(),
        p,
      ])
    );
    const merged: Product[] = [...existingProject.products];
    for (const incoming of options.products) {
      const k = incoming.productName.trim().toLowerCase();
      if (!existingByName.has(k)) {
        merged.push(incoming);
      }
    }
    finalProducts = merged;
  }

  const { sortedProducts, pages } = organizeProductsIntoFourPerPage(
    finalProducts,
    perPage
  );

  if (existingProject) {
    const updated: CatalogProject = {
      ...existingProject,
      isDemo: false,
      products: sortedProducts,
      pages,
      updatedAt: now,
    };
    return saveProject(db, updated);
  }

  const newProj: CatalogProject = {
    id: `proj-${uuidv4().slice(0, 8)}`,
    name: options.newProjectName || 'UMCO Complete Pharmaceutical Catalog 2026',
    description:
      'Complete UMCO PHARM catalog organized by therapeutic specialty (4 products per page).',
    version: '1.0.0',
    isDemo: false,
    design: createDefaultPageDesign(),
    products: sortedProducts,
    pages,
    createdAt: now,
    updatedAt: now,
  };
  insertProjectTree(db, newProj);
  return newProj;
}
