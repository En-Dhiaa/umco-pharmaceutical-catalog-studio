import { Router } from 'express';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { FONTS_DIR } from '../config.js';
import type { FontAsset } from '../../../shared/types.js';

const uploadFont = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const EXT_TO_FORMAT: Record<string, FontAsset['format']> = {
  '.woff': 'woff',
  '.woff2': 'woff2',
  '.ttf': 'ttf',
  '.otf': 'otf',
};

const EXT_TO_MIME: Record<string, string> = {
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

export function createFontsRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM fonts ORDER BY is_builtin DESC, name ASC')
      .all() as Array<{
      id: string;
      name: string;
      family: string;
      weight: string;
      style: string;
      format: FontAsset['format'];
      filename: string;
      url: string;
      role: FontAsset['role'];
      is_builtin: number;
      created_at: string;
    }>;

    const fonts: FontAsset[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      family: r.family,
      weight: r.weight,
      style: r.style,
      format: r.format,
      url: r.url,
      role: r.role,
      isBuiltin: Boolean(r.is_builtin),
      createdAt: r.created_at,
    }));

    res.json({ fonts });
  });

  router.post('/upload', uploadFont.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Font file is required.' });
      return;
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const format = EXT_TO_FORMAT[ext];
    if (!format) {
      res.status(400).json({
        error: 'Unsupported font format. Allowed: WOFF, WOFF2, TTF, OTF.',
      });
      return;
    }

    const id = `font-${uuidv4().slice(0, 8)}`;
    const baseName = path.basename(req.file.originalname, ext);
    const displayName =
      (typeof req.body?.name === 'string' && req.body.name.trim()) || baseName;
    const rawFamily =
      (typeof req.body?.family === 'string' && req.body.family.trim()) ||
      displayName.replace(/[^a-zA-Z0-9_-]/g, '');
    const family = rawFamily || `CustomFont_${id.slice(-4)}`;
    const weight =
      (typeof req.body?.weight === 'string' && req.body.weight.trim()) || '400';
    const roleRaw = String(req.body?.role || 'all');
    const role: FontAsset['role'] = [
      'arabic-heading',
      'arabic-body',
      'english-heading',
      'english-body',
      'all',
    ].includes(roleRaw)
      ? (roleRaw as FontAsset['role'])
      : 'all';

    const safeFilename = `${id}${ext}`;
    fs.writeFileSync(path.join(FONTS_DIR, safeFilename), req.file.buffer);
    const url = `/api/fonts/files/${encodeURIComponent(safeFilename)}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO fonts (id, name, family, weight, style, format, filename, url, role, is_builtin, created_at)
      VALUES (?, ?, ?, ?, 'normal', ?, ?, ?, ?, 0, ?)
    `).run(id, displayName, family, weight, format, safeFilename, url, role, now);

    const font: FontAsset = {
      id,
      name: displayName,
      family,
      weight,
      style: 'normal',
      format,
      url,
      role,
      isBuiltin: false,
      createdAt: now,
    };

    res.status(201).json({ font });
  });

  router.get('/files/:filename', (req, res) => {
    const safeName = path.basename(decodeURIComponent(req.params.filename));
    const target = path.join(FONTS_DIR, safeName);
    if (!fs.existsSync(target)) {
      res.status(404).json({ error: 'Font file not found' });
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    if (EXT_TO_MIME[ext]) {
      res.setHeader('Content-Type', EXT_TO_MIME[ext]);
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000');
    res.sendFile(target);
  });

  router.delete('/:id', (req, res) => {
    const row = db
      .prepare('SELECT * FROM fonts WHERE id = ?')
      .get(req.params.id) as
      | { id: string; filename: string; is_builtin: number }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Font not found' });
      return;
    }
    if (row.is_builtin) {
      res.status(400).json({ error: 'Built-in fonts cannot be deleted.' });
      return;
    }
    const p = path.join(FONTS_DIR, path.basename(row.filename));
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
    }
    db.prepare('DELETE FROM fonts WHERE id = ?').run(row.id);
    res.json({ deleted: true });
  });

  return router;
}
