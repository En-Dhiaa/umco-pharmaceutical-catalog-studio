import { DatabaseSync } from 'node:sqlite';
import { v4 as uuidv4 } from 'uuid';
import {
  createDemoProject,
  createEmptyProject,
} from '../../../shared/defaults.js';
import type {
  CatalogPage,
  CatalogProject,
  PageDesignSettings,
  Product,
  ProductOverviewWorkspace,
  ProjectSummary,
} from '../../../shared/types.js';
import { insertProjectTree } from '../db/database.js';

interface ProjectRow {
  id: string;
  name: string;
  description: string;
  version: string;
  is_demo: number;
  design_json: string;
  project_meta_json?: string;
  created_at: string;
  updated_at: string;
}

interface ProductRow {
  id: string;
  project_id: string;
  sort_order: number;
  product_name: string;
  product_name_arabic: string;
  dosage_form: string;
  product_images_json: string;
  active_ingredients_json: string;
  arabic_description: string;
  alternatives_json: string;
  display_settings_json: string;
  metadata_json?: string;
  is_demo: number;
  locked: number;
  created_at: string;
  updated_at: string;
}

interface PageRow {
  id: string;
  project_id: string;
  page_order: number;
  name: string;
  placements_json: string;
  page_number_override: string | null;
  design_override_json: string | null;
  page_meta_json?: string;
  locked: number;
}

export function listProjects(db: DatabaseSync): ProjectSummary[] {
  const rows = db
    .prepare(
      `
      SELECT p.id, p.name, p.description, p.is_demo, p.created_at, p.updated_at,
             (SELECT COUNT(*) FROM pages pg WHERE pg.project_id = p.id) AS page_count,
             (SELECT COUNT(*) FROM products pr WHERE pr.project_id = p.id) AS product_count
      FROM projects p
      ORDER BY p.updated_at DESC
    `
    )
    .all() as Array<{
    id: string;
    name: string;
    description: string;
    is_demo: number;
    created_at: string;
    updated_at: string;
    page_count: number;
    product_count: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isDemo: Boolean(r.is_demo),
    pageCount: r.page_count,
    productCount: r.product_count,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function getProject(db: DatabaseSync, id: string): CatalogProject | null {
  const row = db
    .prepare('SELECT * FROM projects WHERE id = ?')
    .get(id) as ProjectRow | undefined;
  if (!row) return null;

  const productRows = db
    .prepare('SELECT * FROM products WHERE project_id = ? ORDER BY sort_order ASC')
    .all(id) as unknown as ProductRow[];

  const pageRows = db
    .prepare('SELECT * FROM pages WHERE project_id = ? ORDER BY page_order ASC')
    .all(id) as unknown as PageRow[];

  const workspaceRows = db
    .prepare(
      'SELECT config_json FROM workspaces WHERE project_id = ? ORDER BY sort_order ASC'
    )
    .all(id) as Array<{ config_json: string }>;
  const workspaces: ProductOverviewWorkspace[] = workspaceRows.map(
    (wr) => JSON.parse(wr.config_json) as ProductOverviewWorkspace
  );

  const products: Product[] = productRows.map((pr) => {
    const meta = pr.metadata_json
      ? (JSON.parse(pr.metadata_json) as Partial<Product>)
      : {};
    return {
      ...meta,
      id: pr.id,
      productName: pr.product_name,
      productNameArabic: pr.product_name_arabic,
      dosageForm: pr.dosage_form,
      productImages: JSON.parse(pr.product_images_json),
      activeIngredients: JSON.parse(pr.active_ingredients_json),
      arabicDescription: pr.arabic_description,
      alternatives: JSON.parse(pr.alternatives_json),
      displaySettings: JSON.parse(pr.display_settings_json),
      isDemo: Boolean(pr.is_demo),
      locked: Boolean(pr.locked),
      createdAt: pr.created_at,
      updatedAt: pr.updated_at,
    };
  });

  const pages: CatalogPage[] = pageRows.map((pg) => {
    const pageMeta = pg.page_meta_json
      ? (JSON.parse(pg.page_meta_json) as Pick<
          CatalogPage,
          'pageType' | 'coverImage'
        >)
      : {};
    return {
      id: pg.id,
      name: pg.name,
      ...(pageMeta.pageType ? { pageType: pageMeta.pageType } : {}),
      ...(pageMeta.coverImage !== undefined
        ? { coverImage: pageMeta.coverImage }
        : {}),
      placements: JSON.parse(pg.placements_json),
      pageNumberOverride: pg.page_number_override,
      designOverride: pg.design_override_json
        ? JSON.parse(pg.design_override_json)
        : null,
      locked: Boolean(pg.locked),
    };
  });

  const projectMeta = row.project_meta_json
    ? (JSON.parse(row.project_meta_json) as Pick<
        CatalogProject,
        | 'unmatchedPdfAlternatives'
        | 'originalProductOrder'
        | 'pdfAlternativesMeta'
        | 'customFieldDefinitions'
      >)
    : {};

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    version: row.version,
    isDemo: Boolean(row.is_demo),
    design: JSON.parse(row.design_json) as PageDesignSettings,
    products,
    pages,
    workspaces,
    ...(projectMeta.unmatchedPdfAlternatives !== undefined
      ? { unmatchedPdfAlternatives: projectMeta.unmatchedPdfAlternatives }
      : {}),
    ...(projectMeta.originalProductOrder !== undefined
      ? { originalProductOrder: projectMeta.originalProductOrder }
      : {}),
    ...(projectMeta.pdfAlternativesMeta !== undefined
      ? { pdfAlternativesMeta: projectMeta.pdfAlternativesMeta }
      : {}),
    ...(projectMeta.customFieldDefinitions !== undefined
      ? { customFieldDefinitions: projectMeta.customFieldDefinitions }
      : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createProject(
  db: DatabaseSync,
  input: { name: string; mode?: 'empty' | 'demo'; description?: string }
): CatalogProject {
  const id = `proj-${uuidv4().slice(0, 8)}`;
  const project =
    input.mode === 'demo'
      ? (() => {
          const demo = createDemoProject(id);
          demo.name = input.name || demo.name;
          // Ensure fresh unique product & page IDs so multiple projects never collide
          const prodIdMap = new Map<string, string>();
          demo.products = demo.products.map((p) => {
            const newPid = `prod-${uuidv4().slice(0, 8)}`;
            prodIdMap.set(p.id, newPid);
            return { ...p, id: newPid };
          });
          demo.pages = demo.pages.map((pg) => ({
            ...pg,
            id: `page-${uuidv4().slice(0, 8)}`,
            placements: pg.placements.map((pl) => ({
              ...pl,
              placementId: `plc-${uuidv4().slice(0, 8)}`,
              productId: prodIdMap.get(pl.productId) || pl.productId,
            })),
          }));
          return demo;
        })()
      : createEmptyProject(id, input.name);

  if (input.description !== undefined) {
    project.description = input.description;
  }
  insertProjectTree(db, project);
  return project;
}

export function saveProject(
  db: DatabaseSync,
  project: CatalogProject
): CatalogProject {
  const existing = db
    .prepare('SELECT id FROM projects WHERE id = ?')
    .get(project.id);
  const now = new Date().toISOString();
  const updated: CatalogProject = {
    ...project,
    updatedAt: now,
  };

  if (!existing) {
    insertProjectTree(db, updated);
    return updated;
  }

  const projectMeta = {
    unmatchedPdfAlternatives: updated.unmatchedPdfAlternatives,
    originalProductOrder: updated.originalProductOrder,
    pdfAlternativesMeta: updated.pdfAlternativesMeta,
    customFieldDefinitions: updated.customFieldDefinitions,
  };

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE projects
      SET name = ?, description = ?, version = ?, is_demo = ?, design_json = ?, project_meta_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      updated.name,
      updated.description,
      updated.version,
      updated.isDemo ? 1 : 0,
      JSON.stringify(updated.design),
      JSON.stringify(projectMeta),
      updated.updatedAt,
      updated.id
    );

    db.prepare('DELETE FROM products WHERE project_id = ?').run(updated.id);
    db.prepare('DELETE FROM pages WHERE project_id = ?').run(updated.id);
    db.prepare('DELETE FROM workspaces WHERE project_id = ?').run(updated.id);

    const insertProduct = db.prepare(`
      INSERT INTO products (
        id, project_id, sort_order, product_name, product_name_arabic, dosage_form,
        product_images_json, active_ingredients_json, arabic_description,
        alternatives_json, display_settings_json, metadata_json, is_demo, locked, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    updated.products.forEach((prod, idx) => {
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
        updated.id,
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
        now
      );
    });

    const insertPage = db.prepare(`
      INSERT INTO pages (id, project_id, page_order, name, placements_json, page_number_override, design_override_json, page_meta_json, locked)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    updated.pages.forEach((pg, idx) => {
      const pageMeta = {
        pageType: pg.pageType,
        coverImage: pg.coverImage,
      };
      insertPage.run(
        pg.id,
        updated.id,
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
    (updated.workspaces || []).forEach((ws, idx) => {
      insertWorkspace.run(
        ws.id,
        updated.id,
        idx,
        ws.name,
        JSON.stringify({ ...ws, updatedAt: now }),
        ws.createdAt,
        now
      );
    });

    db.exec('COMMIT');
    return updated;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function renameProject(
  db: DatabaseSync,
  id: string,
  name: string
): CatalogProject | null {
  const now = new Date().toISOString();
  const res = db
    .prepare('UPDATE projects SET name = ?, updated_at = ? WHERE id = ?')
    .run(name, now, id);
  if (res.changes === 0) return null;
  return getProject(db, id);
}

export function duplicateProject(
  db: DatabaseSync,
  id: string
): CatalogProject | null {
  const source = getProject(db, id);
  if (!source) return null;

  const now = new Date().toISOString();
  const newId = `proj-${uuidv4().slice(0, 8)}`;
  const prodIdMap = new Map<string, string>();
  const products = source.products.map((p) => {
    const newPid = `prod-${uuidv4().slice(0, 8)}`;
    prodIdMap.set(p.id, newPid);
    return {
      ...p,
      id: newPid,
      createdAt: now,
      updatedAt: now,
    };
  });

  const pages = source.pages.map((pg) => ({
    ...pg,
    id: `page-${uuidv4().slice(0, 8)}`,
    placements: pg.placements.map((pl) => ({
      ...pl,
      placementId: `plc-${uuidv4().slice(0, 8)}`,
      productId: prodIdMap.get(pl.productId) || pl.productId,
    })),
  }));

  const workspaces = (source.workspaces || []).map((ws) => {
    const nextOverrides: typeof ws.cardOverrides = {};
    for (const [k, v] of Object.entries(ws.cardOverrides || {})) {
      nextOverrides[prodIdMap.get(k) || k] = v;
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
      cardOverrides: nextOverrides,
      ordering: {
        ...ws.ordering,
        manualProductIds: ws.ordering.manualProductIds.map(
          (pid) => prodIdMap.get(pid) || pid
        ),
      },
      createdAt: now,
      updatedAt: now,
    };
  });

  const duplicated: CatalogProject = {
    ...source,
    id: newId,
    name: `${source.name} (Copy)`,
    isDemo: false,
    products,
    pages,
    workspaces,
    createdAt: now,
    updatedAt: now,
  };

  insertProjectTree(db, duplicated);
  return duplicated;
}

export function deleteProject(db: DatabaseSync, id: string): boolean {
  const res = db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  return res.changes > 0;
}
