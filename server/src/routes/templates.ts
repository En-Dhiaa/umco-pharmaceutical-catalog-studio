import { Router } from 'express';
import { DatabaseSync } from 'node:sqlite';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import {
  pageDesignSettingsSchema,
  workspaceDesignSettingsSchema,
} from '../../../shared/schemas.js';
import type { PageTemplate, WorkspaceDesignPreset } from '../../../shared/types.js';

export function createTemplatesRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM templates ORDER BY is_builtin DESC, created_at DESC')
      .all() as Array<{
      id: string;
      name: string;
      description: string;
      design_json: string;
      is_builtin: number;
      created_at: string;
    }>;

    const templates: PageTemplate[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      design: JSON.parse(r.design_json),
      isBuiltin: Boolean(r.is_builtin),
      createdAt: r.created_at,
    }));

    res.json({ templates });
  });

  router.post('/', (req, res) => {
    const schema = z.object({
      name: z.string().min(1).max(120),
      description: z.string().optional().default(''),
      design: pageDesignSettingsSchema,
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid template data' });
      return;
    }

    const id = `tpl-${uuidv4().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO templates (id, name, description, design_json, is_builtin, created_at)
      VALUES (?, ?, ?, ?, 0, ?)
    `).run(
      id,
      parsed.data.name,
      parsed.data.description,
      JSON.stringify(parsed.data.design),
      now
    );

    const template: PageTemplate = {
      id,
      name: parsed.data.name,
      description: parsed.data.description,
      design: parsed.data.design,
      isBuiltin: false,
      createdAt: now,
    };

    res.status(201).json({ template });
  });

  router.delete('/:id', (req, res) => {
    const row = db
      .prepare('SELECT is_builtin FROM templates WHERE id = ?')
      .get(req.params.id) as { is_builtin: number } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }
    if (row.is_builtin) {
      res.status(400).json({ error: 'Built-in templates cannot be deleted.' });
      return;
    }
    db.prepare('DELETE FROM templates WHERE id = ?').run(req.params.id);
    res.json({ deleted: true });
  });

  return router;
}

export function createWorkspacePresetsRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM workspace_presets ORDER BY is_builtin DESC, created_at DESC')
      .all() as Array<{
      id: string;
      name: string;
      description: string;
      layout_mode: string;
      design_json: string;
      is_builtin: number;
      created_at: string;
    }>;

    const presets: WorkspaceDesignPreset[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      layoutMode: r.layout_mode as WorkspaceDesignPreset['layoutMode'],
      design: JSON.parse(r.design_json),
      isBuiltin: Boolean(r.is_builtin),
      createdAt: r.created_at,
    }));

    res.json({ presets });
  });

  router.post('/', (req, res) => {
    const schema = z.object({
      name: z.string().min(1).max(120),
      description: z.string().optional().default(''),
      layoutMode: z.enum([
        'cards',
        'grid',
        'compact',
        'image-details',
        'grouped-form',
        'grouped-category',
        'custom',
      ]),
      design: workspaceDesignSettingsSchema.partial(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid preset data' });
      return;
    }

    const id = `ws-preset-${uuidv4().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO workspace_presets (id, name, description, layout_mode, design_json, is_builtin, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?)
    `).run(
      id,
      parsed.data.name,
      parsed.data.description,
      parsed.data.layoutMode,
      JSON.stringify(parsed.data.design),
      now
    );

    const preset: WorkspaceDesignPreset = {
      id,
      name: parsed.data.name,
      description: parsed.data.description,
      layoutMode: parsed.data.layoutMode,
      design: parsed.data.design,
      isBuiltin: false,
      createdAt: now,
    };

    res.status(201).json({ preset });
  });

  router.delete('/:id', (req, res) => {
    const row = db
      .prepare('SELECT is_builtin FROM workspace_presets WHERE id = ?')
      .get(req.params.id) as { is_builtin: number } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Workspace preset not found' });
      return;
    }
    if (row.is_builtin) {
      res.status(400).json({ error: 'Built-in presets cannot be deleted.' });
      return;
    }
    db.prepare('DELETE FROM workspace_presets WHERE id = ?').run(req.params.id);
    res.json({ deleted: true });
  });

  return router;
}
