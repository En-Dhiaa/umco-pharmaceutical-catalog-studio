import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function findWorkspaceRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 6; i++) {
    if (
      fs.existsSync(path.join(dir, 'shared')) &&
      fs.existsSync(path.join(dir, 'storage'))
    ) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

export const ROOT_DIR = process.env.UMCO_ROOT_DIR
  ? path.resolve(process.env.UMCO_ROOT_DIR)
  : findWorkspaceRoot(__dirname);

export const HOST = process.env.HOST || '';
export const PORT = Number(process.env.PORT || 4000);
export const CLIENT_PORT = Number(process.env.CLIENT_PORT || 5173);
export const PUBLIC_CLIENT_URL =
  process.env.PUBLIC_CLIENT_URL || `http://localhost:${CLIENT_PORT}`;

export const STORAGE_DIR = path.resolve(
  ROOT_DIR,
  process.env.STORAGE_DIR || './storage'
);
export const DB_PATH = path.resolve(
  ROOT_DIR,
  process.env.DB_PATH || './storage/umco-studio.db'
);
export const ASSETS_DEMO_DIR = path.join(STORAGE_DIR, 'assets', 'demo');
export const ASSETS_UPLOADS_DIR = path.join(STORAGE_DIR, 'assets', 'uploads');
export const FONTS_DIR = path.join(STORAGE_DIR, 'fonts');
export const EXPORTS_DIR = path.join(STORAGE_DIR, 'exports');
export const CLIENT_DIST_DIR = process.env.CLIENT_DIST_DIR
  ? path.resolve(process.env.CLIENT_DIST_DIR)
  : path.join(ROOT_DIR, 'client', 'dist');
export const CHROMIUM_EXECUTABLE_PATH = process.env.CHROMIUM_EXECUTABLE_PATH || '';

export function ensureStorageDirectories(): void {
  for (const dir of [
    STORAGE_DIR,
    ASSETS_DEMO_DIR,
    ASSETS_UPLOADS_DIR,
    FONTS_DIR,
    EXPORTS_DIR,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
