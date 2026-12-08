import { Router } from 'express';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { productSchema } from '../../../shared/schemas.js';
import { ROOT_DIR } from '../config.js';
import {
  buildResearchReport,
  commitBulkImportToProject,
  importPackageImageToStorage,
  matchImagesForProductName,
  researchReportToCsv,
  scanDefaultWorkspaceSources,
} from '../services/bulkImportService.js';
import {
  applyPdfAlternativesToProject,
  extractPdfAlternativesFromFile,
  findDefaultPdfPath,
  previewPdfAlternativesForProject,
} from '../services/pdfAlternativesService.js';
import { getProject } from '../services/projectService.js';

export function createImportRouter(db: DatabaseSync): Router {
  const router = Router();

  router.post('/scan', async (req, res) => {
    try {
      const schema = z.object({
        imagesDir: z.string().optional(),
        docxPath: z.string().optional(),
        docxPassword: z.string().optional(),
        fullCatalogImagePath: z.string().optional(),
        projectId: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body || {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid scan request' });
        return;
      }

      const scan = await scanDefaultWorkspaceSources(parsed.data);
      const proj = parsed.data.projectId
        ? getProject(db, parsed.data.projectId)
        : null;

      const productMatches = (proj?.products || []).map((prod) => {
        const resMatch = matchImagesForProductName(prod.productName, scan.images);
        return {
          productId: prod.id,
          productName: prod.productName,
          matchedFiles: resMatch.matches.map((m) => m.fileName),
          confidence: resMatch.confidence,
        };
      });

      const matchedSet = new Set(
        productMatches.flatMap((m) => m.matchedFiles)
      );
      const unmatchedImages = scan.images.filter(
        (img) => !matchedSet.has(img.fileName)
      );

      res.json({
        scan,
        productMatches,
        unmatchedImages,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to scan sources',
      });
    }
  });

  router.post('/assign-local-image', async (req, res) => {
    const schema = z.object({
      sourcePath: z.string().min(1),
      displayName: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image path' });
      return;
    }
    try {
      const imported = await importPackageImageToStorage(
        db,
        parsed.data.sourcePath,
        parsed.data.displayName
      );
      res.status(201).json(imported);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to import image',
      });
    }
  });

  router.post('/commit', (req, res) => {
    const schema = z.object({
      targetProjectId: z.string().optional(),
      newProjectName: z.string().optional(),
      overwriteExisting: z.boolean().optional(),
      perPage: z.number().int().min(1).max(8).optional(),
      products: z.array(productSchema),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid import commit payload',
      });
      return;
    }

    try {
      const project = commitBulkImportToProject(db, parsed.data);
      res.status(201).json({ project });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to commit bulk import',
      });
    }
  });

  router.get('/report/:projectId', (req, res) => {
    const project = getProject(db, req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const rows = buildResearchReport(project);
    if (req.query.format === 'csv') {
      const csv = researchReportToCsv(rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(`${project.name}-research-report.csv`)}`
      );
      res.send(csv);
      return;
    }
    res.json({ projectId: project.id, projectName: project.name, rows });
  });

  router.post('/pdf-alternatives/preview', async (req, res) => {
    const schema = z.object({
      projectId: z.string().min(1),
      pdfPath: z.string().optional(),
      pdfBase64: z.string().optional(),
      pdfFileName: z.string().optional(),
      manualOverrides: z.record(z.string(), z.string().nullable()).optional(),
      exclusivePdfMode: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid PDF alternatives preview request' });
      return;
    }

    const project = getProject(db, parsed.data.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    let tempPdfPath: string | null = null;
    try {
      let targetPdfPath = parsed.data.pdfPath;
      if (parsed.data.pdfBase64) {
        const tmpDir = path.join(ROOT_DIR, 'storage', 'tmp');
        fs.mkdirSync(tmpDir, { recursive: true });
        const safeName = (parsed.data.pdfFileName || 'uploaded-alternatives.pdf').replace(
          /[^a-zA-Z0-9._-\u0600-\u06ff]/g,
          '_'
        );
        tempPdfPath = path.join(tmpDir, `${Date.now()}-${safeName}`);
        fs.writeFileSync(tempPdfPath, Buffer.from(parsed.data.pdfBase64, 'base64'));
        targetPdfPath = tempPdfPath;
      }

      const extracted = await extractPdfAlternativesFromFile(targetPdfPath);
      const preview = previewPdfAlternativesForProject(project, extracted, {
        manualOverrides: parsed.data.manualOverrides,
        exclusivePdfMode: parsed.data.exclusivePdfMode,
      });
      res.json({
        defaultPdfPath: findDefaultPdfPath(),
        ...preview,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to preview PDF alternatives',
      });
    } finally {
      if (tempPdfPath && fs.existsSync(tempPdfPath)) {
        fs.unlinkSync(tempPdfPath);
      }
    }
  });

  router.post('/pdf-alternatives/apply', async (req, res) => {
    const schema = z.object({
      projectId: z.string().min(1),
      pdfPath: z.string().optional(),
      pdfBase64: z.string().optional(),
      pdfFileName: z.string().optional(),
      manualOverrides: z.record(z.string(), z.string().nullable()).optional(),
      exclusivePdfMode: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid PDF alternatives apply request' });
      return;
    }

    let tempPdfPath: string | null = null;
    try {
      let targetPdfPath = parsed.data.pdfPath;
      if (parsed.data.pdfBase64) {
        const tmpDir = path.join(ROOT_DIR, 'storage', 'tmp');
        fs.mkdirSync(tmpDir, { recursive: true });
        const safeName = (parsed.data.pdfFileName || 'uploaded-alternatives.pdf').replace(
          /[^a-zA-Z0-9._-\u0600-\u06ff]/g,
          '_'
        );
        tempPdfPath = path.join(tmpDir, `${Date.now()}-${safeName}`);
        fs.writeFileSync(tempPdfPath, Buffer.from(parsed.data.pdfBase64, 'base64'));
        targetPdfPath = tempPdfPath;
      }

      const result = await applyPdfAlternativesToProject(db, parsed.data.projectId, {
        pdfPath: targetPdfPath,
        manualOverrides: parsed.data.manualOverrides,
        exclusivePdfMode: parsed.data.exclusivePdfMode,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to apply PDF alternatives',
      });
    } finally {
      if (tempPdfPath && fs.existsSync(tempPdfPath)) {
        fs.unlinkSync(tempPdfPath);
      }
    }
  });

  return router;
}
