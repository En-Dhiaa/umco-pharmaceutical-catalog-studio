import { Router } from 'express';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { catalogProjectSchema } from '../../../shared/schemas.js';
import { getProject } from '../services/projectService.js';
import {
  getExportSnapshot,
  runPlaywrightExport,
} from '../services/exportService.js';

const exportRequestSchema = z.object({
  projectId: z.string().min(1),
  format: z.enum(['pdf', 'png', 'jpg', 'images-zip']),
  scope: z.enum(['book', 'current', 'selected', 'range']),
  currentPageIndex: z.number().int().min(0).optional(),
  selectedPageIds: z.array(z.string()).optional(),
  pageRange: z.string().optional(),
  jpgQuality: z.number().min(50).max(100).optional(),
  transparentBackground: z.boolean().optional(),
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

  return router;
}
