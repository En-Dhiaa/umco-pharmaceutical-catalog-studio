import { Router } from 'express';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  catalogProjectSchema,
  productOverviewWorkspaceSchema,
} from '../../../shared/schemas.js';
import { getProject } from '../services/projectService.js';
import {
  getExportSnapshot,
  getWorkspaceExportSnapshot,
  runPlaywrightExport,
  runWorkspacePlaywrightExport,
} from '../services/exportService.js';

const workspaceExportRequestSchema = z.object({
  projectId: z.string().min(1),
  workspaceId: z.string().min(1),
  format: z.enum(['pdf', 'png', 'jpg', 'images-zip']),
  scope: z.enum(['all', 'current']),
  currentPageIndex: z.number().int().min(0).optional(),
  dpi: z.number().min(72).max(1200).optional(),
  jpgQuality: z.number().min(50).max(100).optional(),
  transparentBackground: z.boolean().optional(),
  fileName: z.string().optional(),
  liveWorkspaceSnapshot: productOverviewWorkspaceSchema.optional(),
  liveProjectSnapshot: catalogProjectSchema.optional(),
});

const exportRequestSchema = z.object({
  projectId: z.string().min(1),
  format: z.enum(['pdf', 'png', 'jpg', 'images-zip']),
  scope: z.enum(['book', 'current', 'selected', 'range', 'filtered']),
  currentPageIndex: z.number().int().min(0).optional(),
  selectedPageIds: z.array(z.string()).optional(),
  filteredProductIds: z.array(z.string()).optional(),
  pageRange: z.string().optional(),
  paperSize: z.enum(['A4', 'A3', 'Letter', 'Legal', 'custom']).optional(),
  orientation: z.enum(['portrait', 'landscape']).optional(),
  customWidthMm: z.number().min(80).max(1200).optional(),
  customHeightMm: z.number().min(80).max(1200).optional(),
  dpi: z.number().min(72).max(1200).optional(),
  jpgQuality: z.number().min(50).max(100).optional(),
  transparentBackground: z.boolean().optional(),
  marginOverrideMm: z
    .object({
      top: z.number().min(0).max(50),
      right: z.number().min(0).max(50),
      bottom: z.number().min(0).max(50),
      left: z.number().min(0).max(50),
    })
    .optional(),
  backgroundColorOverride: z.string().optional(),
  embedFonts: z.boolean().optional(),
  preserveVectorText: z.boolean().optional(),
  fileName: z.string().optional(),
  liveProjectSnapshot: catalogProjectSchema.optional(),
});

export function createExportRouter(
  db: DatabaseSync,
  getServerPort: () => number
): Router {
  const router = Router();

  router.get('/snapshot/:token', (req, res) => {
    const snap = getExportSnapshot(req.params.token);
    if (!snap) {
      res.status(404).json({ error: 'Export snapshot expired or not found' });
      return;
    }
    res.json({ project: snap });
  });

  router.get('/workspace-snapshot/:token', (req, res) => {
    const snap = getWorkspaceExportSnapshot(req.params.token);
    if (!snap) {
      res.status(404).json({ error: 'Workspace export snapshot expired or not found' });
      return;
    }
    res.json(snap);
  });

  router.post('/', async (req, res) => {
    const parsed = exportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid export options',
      });
      return;
    }

    const request = parsed.data;
    const project =
      request.liveProjectSnapshot || getProject(db, request.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    try {
      const output = await runPlaywrightExport(
        project,
        request,
        getServerPort()
      );
      res.setHeader('Content-Type', output.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(output.fileName)}`
      );
      res.setHeader('X-Export-Pages', String(output.pageCount));
      res.setHeader('X-Export-Filename', encodeURIComponent(output.fileName));
      res.send(output.buffer);
    } catch (err) {
      console.error('[export] failed:', err);
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Export failed while rendering pages.',
      });
    }
  });

  router.post('/workspace', async (req, res) => {
    const parsed = workspaceExportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message || 'Invalid workspace export options',
      });
      return;
    }

    const request = parsed.data;
    const project =
      request.liveProjectSnapshot || getProject(db, request.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const workspace =
      request.liveWorkspaceSnapshot ||
      (project.workspaces ?? []).find((ws) => ws.id === request.workspaceId);
    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    try {
      const output = await runWorkspacePlaywrightExport(
        project,
        workspace,
        request,
        getServerPort()
      );
      res.setHeader('Content-Type', output.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(output.fileName)}`
      );
      res.setHeader('X-Export-Pages', String(output.pageCount));
      res.setHeader('X-Export-Filename', encodeURIComponent(output.fileName));
      res.send(output.buffer);
    } catch (err) {
      console.error('[export/workspace] failed:', err);
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Workspace export failed while rendering pages.',
      });
    }
  });

  return router;
}
