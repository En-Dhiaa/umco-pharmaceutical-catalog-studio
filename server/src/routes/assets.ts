import { Router } from 'express';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { ASSETS_DEMO_DIR, ASSETS_UPLOADS_DIR } from '../config.js';
import type { AssetItem } from '../../../shared/types.js';

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
]);

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

export function createAssetsRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : null;
    const rows = (
      category
        ? db
            .prepare(
              'SELECT * FROM assets WHERE category = ? ORDER BY is_builtin DESC, created_at DESC'
            )
            .all(category)
        : db
            .prepare('SELECT * FROM assets ORDER BY is_builtin DESC, created_at DESC')
            .all()
    ) as Array<{
      id: string;
      name: string;
      original_name: string;
      category: AssetItem['category'];
      mime_type: string;
      size_bytes: number;
      filename: string;
      url: string;
      is_builtin: number;
      created_at: string;
    }>;

    const assets: AssetItem[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      originalName: r.original_name,
      category: r.category,
      mimeType: r.mime_type,
      sizeBytes: r.size_bytes,
      url: r.url,
      isBuiltin: Boolean(r.is_builtin),
      createdAt: r.created_at,
    }));

    res.json({ assets });
  });

  router.post('/upload', uploadImage.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Image file is required.' });
      return;
    }

    const mime = req.file.mimetype.toLowerCase();
    const extRaw = path.extname(req.file.originalname).toLowerCase();
    const validExt = ['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(extRaw);
    if (!ALLOWED_IMAGE_MIME.has(mime) && !validExt) {
      res.status(400).json({
        error: 'Unsupported file type. Allowed: PNG, JPG, JPEG, WebP, SVG.',
      });
      return;
    }

    const categoryRaw = String(req.body?.category || 'product');
    const category: AssetItem['category'] = ['product', 'logo', 'background', 'other'].includes(
      categoryRaw
    )
      ? (categoryRaw as AssetItem['category'])
      : 'product';

    const ext = validExt ? extRaw : mime === 'image/webp' ? '.webp' : mime === 'image/jpeg' ? '.jpg' : '.png';
    const id = `ast-${uuidv4().slice(0, 8)}`;
    const safeFilename = `${id}${ext}`;
    const targetPath = path.join(ASSETS_UPLOADS_DIR, safeFilename);
    fs.writeFileSync(targetPath, req.file.buffer);

    const displayName =
      (typeof req.body?.name === 'string' && req.body.name.trim()) ||
      path.basename(req.file.originalname, extRaw);
    const url = `/api/assets/uploads/${safeFilename}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO assets (id, name, original_name, category, mime_type, size_bytes, filename, url, is_builtin, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      id,
      displayName,
      req.file.originalname,
      category,
      req.file.mimetype,
      req.file.size,
      safeFilename,
      url,
      now
    );

    const asset: AssetItem = {
      id,
      name: displayName,
      originalName: req.file.originalname,
      category,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      url,
      isBuiltin: false,
      createdAt: now,
    };

    res.status(201).json({ asset });
  });

  router.get('/demo/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const target = path.join(ASSETS_DEMO_DIR, safeName);
    if (!fs.existsSync(target)) {
      res.status(404).json({ error: 'Demo asset not found' });
      return;
    }
    res.sendFile(target);
  });

  router.get('/uploads/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const target = path.join(ASSETS_UPLOADS_DIR, safeName);
    if (!fs.existsSync(target)) {
      res.status(404).json({ error: 'Uploaded asset not found' });
      return;
    }
    res.sendFile(target);
  });

  router.delete('/:id', (req, res) => {
    const row = db
      .prepare('SELECT * FROM assets WHERE id = ?')
      .get(req.params.id) as
      | { id: string; filename: string; is_builtin: number }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    if (row.is_builtin) {
      res.status(400).json({ error: 'Built-in demo assets cannot be deleted.' });
      return;
    }
    const filePath = path.join(ASSETS_UPLOADS_DIR, path.basename(row.filename));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    db.prepare('DELETE FROM assets WHERE id = ?').run(row.id);
    res.json({ deleted: true });
  });

  return router;
}
