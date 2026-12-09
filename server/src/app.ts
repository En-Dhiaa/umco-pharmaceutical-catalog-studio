import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CLIENT_DIST_DIR } from './config.js';
import { createProjectsRouter } from './routes/projects.js';
import { createAssetsRouter } from './routes/assets.js';
import { createFontsRouter } from './routes/fonts.js';
import {
  createTemplatesRouter,
  createWorkspacePresetsRouter,
} from './routes/templates.js';
import { createExportRouter } from './routes/export.js';
import { createImportRouter } from './routes/import.js';

export function createApp(
  db: DatabaseSync,
  getServerPort: () => number
): express.Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'UMCO Pharmaceutical Catalog Studio API' });
  });

  app.use('/api/projects', createProjectsRouter(db));
  app.use('/api/assets', createAssetsRouter(db));
  app.use('/api/fonts', createFontsRouter(db));
  app.use('/api/templates', createTemplatesRouter(db));
  app.use('/api/workspace-presets', createWorkspacePresetsRouter(db));
  app.use('/api/export', createExportRouter(db, getServerPort));
  app.use('/api/import', createImportRouter(db));

  // Serve built client static files when running in production or standalone server mode
  if (fs.existsSync(path.join(CLIENT_DIST_DIR, 'index.html'))) {
    app.use(express.static(CLIENT_DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
    });
  }

  return app;
}
