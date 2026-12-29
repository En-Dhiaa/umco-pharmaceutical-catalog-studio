import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const stagingRoot = path.join(rootDir, 'dist-desktop', 'staging');
const backendStaging = path.join(stagingRoot, 'backend');
const runtimeStaging = path.join(stagingRoot, 'runtime');
const includeLocalDb = process.argv.includes('--with-local-db');

function cleanDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.mkdirSync(dir, { recursive: true });
}

function copyDirRecursive(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(s, d);
    } else if (entry.isFile() || entry.isSymbolicLink()) {
      const real = fs.realpathSync(s);
      const stat = fs.statSync(real);
      if (stat.isDirectory()) {
        copyDirRecursive(real, d);
      } else {
        fs.copyFileSync(real, d);
      }
    }
  }
}

function resolvePackageDir(pkgName, fromDirs) {
  for (const base of fromDirs) {
    const candidate = path.join(base, 'node_modules', ...pkgName.split('/'));
    if (fs.existsSync(path.join(candidate, 'package.json'))) {
      return fs.realpathSync(candidate);
    }
  }
  return null;
}

function collectRuntimeDeps(rootPkgJsonPath, searchBases) {
  const queue = [];
  const collected = new Map();

  const rootPkg = JSON.parse(fs.readFileSync(rootPkgJsonPath, 'utf8'));
  for (const dep of Object.keys(rootPkg.dependencies || {})) {
    queue.push(dep);
  }

  while (queue.length > 0) {
    const pkgName = queue.shift();
    if (!pkgName || collected.has(pkgName)) continue;

    const dir = resolvePackageDir(pkgName, searchBases);
    if (!dir) {
      console.warn(`[staging] Warning: dependency "${pkgName}" not found in node_modules`);
      continue;
    }
    collected.set(pkgName, dir);

    const pkgMeta = JSON.parse(
      fs.readFileSync(path.join(dir, 'package.json'), 'utf8')
    );
    const subDeps = {
      ...(pkgMeta.dependencies || {}),
      ...(pkgMeta.optionalDependencies || {}),
    };
    for (const sub of Object.keys(subDeps)) {
      if (!collected.has(sub)) {
        queue.push(sub);
      }
    }
  }

  return collected;
}

async function main() {
  const clientDistSrc = path.join(rootDir, 'client', 'dist');
  const serverDistSrc = path.join(rootDir, 'server', 'dist');
  const serverPkgPath = path.join(rootDir, 'server', 'package.json');
  const serverScriptsSrc = path.join(rootDir, 'server', 'scripts');
  const sourceStorage = path.join(rootDir, 'storage');

  if (!fs.existsSync(path.join(clientDistSrc, 'index.html'))) {
    throw new Error('client/dist missing. Run "npm run build" first.');
  }
  if (!fs.existsSync(serverDistSrc)) {
    throw new Error('server/dist missing. Run "npm run build" first.');
  }

  cleanDir(stagingRoot);
  fs.mkdirSync(backendStaging, { recursive: true });
  fs.mkdirSync(runtimeStaging, { recursive: true });

  // 1. Copy compiled frontend + backend + helper scripts
  copyDirRecursive(clientDistSrc, path.join(backendStaging, 'client-dist'));
  copyDirRecursive(serverDistSrc, path.join(backendStaging, 'server-dist'));
  if (fs.existsSync(serverScriptsSrc)) {
    copyDirRecursive(
      serverScriptsSrc,
      path.join(backendStaging, 'server', 'scripts')
    );
  }

  // 2. Write slim production package.json & copy runtime dependencies only
  const serverPkg = JSON.parse(fs.readFileSync(serverPkgPath, 'utf8'));
  fs.writeFileSync(
    path.join(backendStaging, 'package.json'),
    JSON.stringify(
      {
        name: serverPkg.name,
        version: serverPkg.version,
        private: true,
        type: 'module',
        dependencies: serverPkg.dependencies,
      },
      null,
      2
    )
  );

  const searchBases = [path.join(rootDir, 'server'), rootDir];
  const deps = collectRuntimeDeps(serverPkgPath, searchBases);
  const targetNodeModules = path.join(backendStaging, 'node_modules');
  fs.mkdirSync(targetNodeModules, { recursive: true });
  for (const [pkgName, srcDir] of deps.entries()) {
    const destDir = path.join(targetNodeModules, ...pkgName.split('/'));
    copyDirRecursive(srcDir, destDir);
  }
  console.log(`[staging] Copied ${deps.size} runtime npm packages.`);

  // 3. Stage initial user storage
  const seedStorage = path.join(backendStaging, 'seed', 'storage');
  fs.mkdirSync(path.join(seedStorage, 'assets', 'demo'), { recursive: true });
  fs.mkdirSync(path.join(seedStorage, 'assets', 'uploads'), { recursive: true });
  copyDirRecursive(
    path.join(sourceStorage, 'fonts'),
    path.join(seedStorage, 'fonts')
  );

  const seedDbPath = path.join(seedStorage, 'umco-studio.db');

  if (includeLocalDb) {
    const sourceDb = path.join(sourceStorage, 'umco-studio.db');
    if (!fs.existsSync(sourceDb)) {
      throw new Error(`Source SQLite DB not found: ${sourceDb}`);
    }
    copyDirRecursive(
      path.join(sourceStorage, 'assets'),
      path.join(seedStorage, 'assets')
    );
    const db = new DatabaseSync(sourceDb);
    try {
      db.exec(`VACUUM INTO '${seedDbPath.replace(/'/g, "''")}'`);
    } finally {
      db.close();
    }
    console.log('[staging] Staged populated local database snapshot.');
  } else {
    // Clean v1.2.0 distribution release: initialize a brand-new empty DB (0 demo products, 1 empty page)
    process.env.UMCO_EMPTY_INITIAL_DB = '1';
    process.env.STORAGE_DIR = seedStorage;
    process.env.DB_PATH = seedDbPath;
    const dbModUrl = pathToFileURL(
      path.join(serverDistSrc, 'server', 'src', 'db', 'database.js')
    ).href;
    const { getDb, closeDb } = await import(dbModUrl);
    const rawInitDb = getDb(seedDbPath);
    rawInitDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    rawInitDb.close();
    closeDb();

    // Remove transient WAL/SHM files so only single clean umco-studio.db ships
    for (const suffix of ['-wal', '-shm']) {
      const f = `${seedDbPath}${suffix}`;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }

    const verifyDb = new DatabaseSync(seedDbPath, { readOnly: true });
    try {
      const rows = verifyDb
        .prepare(
          `SELECT p.id, p.name, p.is_demo,
                  (SELECT COUNT(*) FROM products pr WHERE pr.project_id = p.id) AS productCount,
                  (SELECT COUNT(*) FROM pages pg WHERE pg.project_id = p.id) AS pageCount
           FROM projects p`
        )
        .all();
      const assetCnt = verifyDb
        .prepare('SELECT COUNT(*) as cnt FROM assets')
        .get();
      console.log('[staging] Clean release seed summary:', { rows, assets: assetCnt });
      if (rows.length !== 1 || Number(rows[0].productCount) !== 0) {
        throw new Error(
          `Clean release DB must have 1 empty project with 0 products, got: ${JSON.stringify(rows)}`
        );
      }
    } finally {
      verifyDb.close();
    }
  }

  // 4. Copy bundled Node runtime executable
  const targetNodeExe = path.join(runtimeStaging, 'node.exe');
  fs.copyFileSync(process.execPath, targetNodeExe);
  console.log(
    `[staging] Bundled Node runtime: ${process.execPath} -> ${targetNodeExe}`
  );
  console.log('[staging] Desktop staging complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
