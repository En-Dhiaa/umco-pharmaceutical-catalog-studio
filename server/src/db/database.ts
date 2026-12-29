import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {
  ASSETS_DEMO_DIR,
  DB_PATH,
  FONTS_DIR,
  ensureStorageDirectories,
} from '../config.js';
import {
  BUILTIN_WORKSPACE_PRESETS,
  createDefaultPageDesign,
  createDemoProject,
  createEmptyProject,
} from '../../../shared/defaults.js';
import type { CatalogProject, FontAsset } from '../../../shared/types.js';

let dbInstance: DatabaseSync | null = null;

interface BuiltinFontSpec {
  id: string;
  filename: string;
  name: string;
  family: string;
  weight: string;
  style: string;
  format: 'ttf' | 'otf';
  role: FontAsset['role'];
}

export const BUILTIN_FONT_SPECS: BuiltinFontSpec[] = [
  {
    id: 'font-kabel-ultra-bt',
    filename: 'Kabel Ultra BT.ttf',
    name: 'ITC Kabel Ultra BT',
    family: 'KabelUltraBT',
    weight: '900',
    style: 'normal',
    format: 'ttf',
    role: 'english-heading',
  },
  {
    id: 'font-itc-kabel-ultra',
    filename: 'ITC Kabel Ultra Regular.otf',
    name: 'ITC Kabel Ultra Regular',
    family: 'ITCKabelUltra',
    weight: '900',
    style: 'normal',
    format: 'otf',
    role: 'english-heading',
  },
  {
    id: 'font-abdo-line-bold',
    filename: 'Abdo.Line-Bold.otf',
    name: 'AbdoLine Bold',
    family: 'AbdoLineBold',
    weight: '700',
    style: 'normal',
    format: 'otf',
    role: 'arabic-body',
  },
  {
    id: 'font-abdo-line-regular',
    filename: 'Abdo.Line.otf',
    name: 'AbdoLine Regular',
    family: 'AbdoLine',
    weight: '400',
    style: 'normal',
    format: 'otf',
    role: 'arabic-body',
  },
  {
    id: 'font-thmanyah-serif-display-bold',
    filename: 'thmanyahserifdisplay-Bold.otf',
    name: 'Thmanyah Serif Display Bold',
    family: 'ThmanyahSerifDisplayBold',
    weight: '700',
    style: 'normal',
    format: 'otf',
    role: 'arabic-heading',
  },
  {
    id: 'font-thmanyah-serif-display-regular',
    filename: 'thmanyahserifdisplay-Regular.otf',
    name: 'Thmanyah Serif Display Regular',
    family: 'ThmanyahSerifDisplay',
    weight: '400',
    style: 'normal',
    format: 'otf',
    role: 'arabic-heading',
  },
  {
    id: 'font-thmanyah-serif-text-regular',
    filename: 'thmanyahseriftext-Regular.otf',
    name: 'Thmanyah Serif Text Regular',
    family: 'ThmanyahSerifText',
    weight: '400',
    style: 'normal',
    format: 'otf',
    role: 'arabic-body',
  },
  {
    id: 'font-thmanyah-serif-text-bold',
    filename: 'thmanyahseriftext-Bold.otf',
    name: 'Thmanyah Serif Text Bold',
    family: 'ThmanyahSerifText',
    weight: '700',
    style: 'normal',
    format: 'otf',
    role: 'arabic-body',
  },
  {
    id: 'font-thmanyah-sans-regular',
    filename: 'thmanyahsans-Regular.otf',
    name: 'Thmanyah Sans Regular',
    family: 'ThmanyahSans',
    weight: '400',
    style: 'normal',
    format: 'otf',
    role: 'all',
  },
  {
    id: 'font-thmanyah-sans-bold',
    filename: 'thmanyahsans-Bold.otf',
    name: 'Thmanyah Sans Bold',
    family: 'ThmanyahSans',
    weight: '700',
    style: 'normal',
    format: 'otf',
    role: 'all',
  },
  {
    id: 'font-cairo-regular',
    filename: 'Cairo-Regular.ttf',
    name: 'Cairo Regular',
    family: 'Cairo',
    weight: '400',
    style: 'normal',
    format: 'ttf',
    role: 'all',
  },
  {
    id: 'font-cairo-bold',
    filename: 'Cairo-Bold.ttf',
    name: 'Cairo Bold',
    family: 'Cairo',
    weight: '700',
    style: 'normal',
    format: 'ttf',
    role: 'all',
  },
];

export function getDb(customDbPath?: string): DatabaseSync {
  if (dbInstance && !customDbPath) {
    return dbInstance;
  }
  ensureStorageDirectories();
  const targetPath = customDbPath || DB_PATH;
  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  initSchema(db);
  seedDefaults(db);
  if (!customDbPath) {
    dbInstance = db;
  }
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      version TEXT NOT NULL DEFAULT '1.0.0',
      is_demo INTEGER NOT NULL DEFAULT 0,
      design_json TEXT NOT NULL,
      project_meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      product_name TEXT NOT NULL,
      product_name_arabic TEXT NOT NULL DEFAULT '',
      dosage_form TEXT NOT NULL DEFAULT '',
      product_images_json TEXT NOT NULL DEFAULT '[]',
      active_ingredients_json TEXT NOT NULL DEFAULT '[]',
      arabic_description TEXT NOT NULL DEFAULT '',
      alternatives_json TEXT NOT NULL DEFAULT '[]',
      display_settings_json TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      is_demo INTEGER NOT NULL DEFAULT 0,
      locked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pages (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      page_order INTEGER NOT NULL DEFAULT 0,
      name TEXT NOT NULL,
      placements_json TEXT NOT NULL DEFAULT '[]',
      page_number_override TEXT,
      design_override_json TEXT,
      page_meta_json TEXT NOT NULL DEFAULT '{}',
      locked INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'product',
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      filename TEXT NOT NULL,
      url TEXT NOT NULL,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fonts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      family TEXT NOT NULL,
      weight TEXT NOT NULL DEFAULT '400',
      style TEXT NOT NULL DEFAULT 'normal',
      format TEXT NOT NULL,
      filename TEXT NOT NULL,
      url TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'all',
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      design_json TEXT NOT NULL,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      name TEXT NOT NULL,
      config_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workspace_presets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      layout_mode TEXT NOT NULL,
      design_json TEXT NOT NULL,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  // Safe schema migration for existing DB files lacking metadata_json / project_meta_json
  const projCols = db.prepare('PRAGMA table_info(projects)').all() as Array<{
    name: string;
  }>;
  if (!projCols.some((c) => c.name === 'project_meta_json')) {
    db.exec(`ALTER TABLE projects ADD COLUMN project_meta_json TEXT NOT NULL DEFAULT '{}'`);
  }

  const prodCols = db.prepare('PRAGMA table_info(products)').all() as Array<{
    name: string;
  }>;
  if (!prodCols.some((c) => c.name === 'metadata_json')) {
    db.exec(`ALTER TABLE products ADD COLUMN metadata_json TEXT NOT NULL DEFAULT '{}'`);
  }

  const pageCols = db.prepare('PRAGMA table_info(pages)').all() as Array<{
    name: string;
  }>;
  if (!pageCols.some((c) => c.name === 'page_meta_json')) {
    db.exec(`ALTER TABLE pages ADD COLUMN page_meta_json TEXT NOT NULL DEFAULT '{}'`);
  }
}

function seedDefaults(db: DatabaseSync): void {
  const now = new Date().toISOString();
  const cleanInitial = process.env.UMCO_EMPTY_INITIAL_DB === '1';

  // Seed built-in fonts if files exist
  const upsertFont = db.prepare(`
    INSERT OR IGNORE INTO fonts (id, name, family, weight, style, format, filename, url, role, is_builtin, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  for (const spec of BUILTIN_FONT_SPECS) {
    const filePath = path.join(FONTS_DIR, spec.filename);
    if (fs.existsSync(filePath)) {
      upsertFont.run(
        spec.id,
        spec.name,
        spec.family,
        spec.weight,
        spec.style,
        spec.format,
        spec.filename,
        `/api/fonts/files/${encodeURIComponent(spec.filename)}`,
        spec.role,
        now
      );
    }
  }

  // Seed demo assets only when not creating a clean empty distribution DB
  if (!cleanInitial) {
    const demoAssets = [
      { id: 'demo-mela', name: 'MELA Cream Package', filename: 'mela-package.png' },
      { id: 'demo-gentacin', name: 'GENTACIN Cream Package', filename: 'gentacin-package.png' },
      { id: 'demo-neproct', name: 'Neproct Cream Package', filename: 'neproct-package.png' },
      { id: 'demo-adapalen', name: 'ADAPALEN Gel Package', filename: 'adapalen-package.png' },
    ];
    const upsertAsset = db.prepare(`
      INSERT OR IGNORE INTO assets (id, name, original_name, category, mime_type, size_bytes, filename, url, is_builtin, created_at)
      VALUES (?, ?, ?, 'product', 'image/png', ?, ?, ?, 1, ?)
    `);
    for (const asset of demoAssets) {
      const p = path.join(ASSETS_DEMO_DIR, asset.filename);
      if (fs.existsSync(p)) {
        const size = fs.statSync(p).size;
        upsertAsset.run(
          asset.id,
          asset.name,
          asset.filename,
          size,
          asset.filename,
          `/api/assets/demo/${asset.filename}`,
          now
        );
      }
    }
  }

  // Seed built-in templates
  const refDesign = createDefaultPageDesign();
  const minimalDesign = createDefaultPageDesign();
  minimalDesign.outerBorder.thicknessPx = 1;
  minimalDesign.footer.showDecorativeDots = false;
  minimalDesign.header.showEnglishTitle = true;
  minimalDesign.header.heightMm = 21;

  const upsertTemplate = db.prepare(`
    INSERT OR REPLACE INTO templates (id, name, description, design_json, is_builtin, created_at)
    VALUES (?, ?, ?, ?, 1, ?)
  `);
  upsertTemplate.run(
    'tpl-umco-reference',
    'UMCO Original Reference Design',
    'Exact A4 portrait pharmaceutical catalog layout with red rounded outer frame, continuous Package frame, Details & Alternative rows, octagonal badge, and UMCO footer.',
    JSON.stringify(refDesign),
    now
  );
  upsertTemplate.run(
    'tpl-umco-bilingual',
    'UMCO Bilingual Header Layout',
    'Reference layout with both Arabic and English catalog titles enabled in the header.',
    JSON.stringify(minimalDesign),
    now
  );

  // Seed built-in Workspace Design Presets
  const upsertWsPreset = db.prepare(`
    INSERT OR REPLACE INTO workspace_presets (id, name, description, layout_mode, design_json, is_builtin, created_at)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);
  for (const preset of BUILTIN_WORKSPACE_PRESETS) {
    upsertWsPreset.run(
      preset.id,
      preset.name,
      preset.description,
      preset.layoutMode,
      JSON.stringify(preset.design),
      now
    );
  }

  // Seed initial project if no projects exist
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM projects').get() as {
    cnt: number;
  };
  if (countRow.cnt === 0) {
    const initialProject = cleanInitial
      ? createEmptyProject('proj-umco-main', 'UMCO Pharmaceutical Catalog')
      : createDemoProject();
    insertProjectTree(db, initialProject);
  }
}

export function insertProjectTree(
  db: DatabaseSync,
  project: CatalogProject
): void {
  db.exec('BEGIN');
  try {
    const projectMeta = {
      unmatchedPdfAlternatives: project.unmatchedPdfAlternatives,
      originalProductOrder: project.originalProductOrder,
      pdfAlternativesMeta: project.pdfAlternativesMeta,
      customFieldDefinitions: project.customFieldDefinitions,
    };
    db.prepare(`
      INSERT INTO projects (id, name, description, version, is_demo, design_json, project_meta_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      project.id,
      project.name,
      project.description,
      project.version,
      project.isDemo ? 1 : 0,
      JSON.stringify(project.design),
      JSON.stringify(projectMeta),
      project.createdAt,
      project.updatedAt
    );

    const insertProduct = db.prepare(`
      INSERT INTO products (
        id, project_id, sort_order, product_name, product_name_arabic, dosage_form,
        product_images_json, active_ingredients_json, arabic_description,
        alternatives_json, display_settings_json, metadata_json, is_demo, locked, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    project.products.forEach((prod, idx) => {
      const meta = {
        therapeuticCategory: prod.therapeuticCategory,
        subcategory: prod.subcategory,
        therapeuticUse: prod.therapeuticUse,
        classificationEvidence: prod.classificationEvidence,
        classificationSource: prod.classificationSource,
        classificationConfidence: prod.classificationConfidence,
        classificationStatus: prod.classificationStatus,
        source: prod.source,
        importStatus: prod.importStatus,
        imageMatch: prod.imageMatch,
        research: prod.research,
        customFields: prod.customFields,
      };
      insertProduct.run(
        prod.id,
        project.id,
        idx,
        prod.productName,
        prod.productNameArabic,
        prod.dosageForm,
        JSON.stringify(prod.productImages),
        JSON.stringify(prod.activeIngredients),
        prod.arabicDescription,
        JSON.stringify(prod.alternatives),
        JSON.stringify(prod.displaySettings),
        JSON.stringify(meta),
        prod.isDemo ? 1 : 0,
        prod.locked ? 1 : 0,
        prod.createdAt,
        prod.updatedAt
      );
    });

    const insertPage = db.prepare(`
      INSERT INTO pages (id, project_id, page_order, name, placements_json, page_number_override, design_override_json, page_meta_json, locked)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    project.pages.forEach((pg, idx) => {
      const pageMeta = {
        pageType: pg.pageType,
        coverImage: pg.coverImage,
      };
      insertPage.run(
        pg.id,
        project.id,
        idx,
        pg.name,
        JSON.stringify(pg.placements),
        pg.pageNumberOverride,
        pg.designOverride ? JSON.stringify(pg.designOverride) : null,
        JSON.stringify(pageMeta),
        pg.locked ? 1 : 0
      );
    });

    const insertWorkspace = db.prepare(`
      INSERT INTO workspaces (id, project_id, sort_order, name, config_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    (project.workspaces || []).forEach((ws, idx) => {
      insertWorkspace.run(
        ws.id,
        project.id,
        idx,
        ws.name,
        JSON.stringify(ws),
        ws.createdAt,
        ws.updatedAt
      );
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
