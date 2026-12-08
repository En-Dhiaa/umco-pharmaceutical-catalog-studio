import { Router } from 'express';
import { DatabaseSync } from 'node:sqlite';
import multer from 'multer';
import { z } from 'zod';
import { catalogProjectSchema } from '../../../shared/schemas.js';
import {
  createProject,
  deleteProject,
  duplicateProject,
  getProject,
  listProjects,
  renameProject,
  saveProject,
} from '../services/projectService.js';
import {
  exportProjectArchive,
  importProjectArchive,
} from '../services/archiveService.js';

const uploadZip = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

export function createProjectsRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const projects = listProjects(db);
    res.json({ projects });
  });

  router.post('/', (req, res) => {
    const schema = z.object({
      name: z.string().min(1).max(150),
      mode: z.enum(['empty', 'demo']).optional().default('empty'),
      description: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payload' });
      return;
    }
    const project = createProject(db, parsed.data);
    res.status(201).json({ project });
  });

  router.post('/import', uploadZip.single('archive'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Archive file is required (.zip).' });
        return;
      }
      const result = await importProjectArchive(db, req.file.buffer);
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to import project archive.',
      });
    }
  });

  router.get('/:id', (req, res) => {
    const project = getProject(db, req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ project });
  });

  router.put('/:id', (req, res) => {
    const bodyProject = req.body?.project ?? req.body;
    const parsed = catalogProjectSchema.safeParse(bodyProject);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      res.status(400).json({
        error: `Validation failed at ${issue?.path.join('.') || 'root'}: ${issue?.message || 'invalid'}`,
      });
      return;
    }
    if (parsed.data.id !== req.params.id) {
      res.status(400).json({ error: 'Project ID mismatch' });
      return;
    }
    const saved = saveProject(db, parsed.data);
    res.json({ project: saved });
  });

  router.patch('/:id/rename', (req, res) => {
    const parsed = z.object({ name: z.string().min(1).max(150) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid project name is required' });
      return;
    }
    const updated = renameProject(db, req.params.id, parsed.data.name);
    if (!updated) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ project: updated });
  });

  router.post('/:id/duplicate', (req, res) => {
    const duplicated = duplicateProject(db, req.params.id);
    if (!duplicated) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.status(201).json({ project: duplicated });
  });

  router.get('/:id/export-archive', async (req, res) => {
    try {
      const { buffer, fileName } = await exportProjectArchive(db, req.params.id);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`
      );
      res.send(buffer);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Failed to export archive',
      });
    }
  });

  router.delete('/:id', (req, res) => {
    const ok = deleteProject(db, req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ deleted: true });
  });

  return router;
}
