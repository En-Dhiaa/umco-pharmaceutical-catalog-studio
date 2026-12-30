'use strict';

const fs = require('node:fs');
const path = require('node:path');

function copyDirectorySync(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectorySync(srcPath, dstPath);
    } else if (entry.isSymbolicLink()) {
      const target = fs.realpathSync(srcPath);
      const stat = fs.statSync(target);
      if (stat.isDirectory()) {
        copyDirectorySync(target, dstPath);
      } else {
        fs.copyFileSync(target, dstPath);
      }
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

module.exports = async function afterPack(context) {
  const rootDir = process.cwd();
  const srcNodeModules = path.join(
    rootDir,
    'dist-desktop',
    'staging',
    'backend',
    'node_modules'
  );
  const dstNodeModules = path.join(
    context.appOutDir,
    'resources',
    'backend',
    'node_modules'
  );

  if (!fs.existsSync(srcNodeModules)) {
    throw new Error(`Staged backend node_modules not found: ${srcNodeModules}`);
  }

  copyDirectorySync(srcNodeModules, dstNodeModules);

  for (const pkg of ['express', 'cors', 'multer', 'jszip', 'playwright', 'uuid', 'zod']) {
    const pkgJson = path.join(dstNodeModules, pkg, 'package.json');
    if (!fs.existsSync(pkgJson)) {
      throw new Error(`afterPack verification failed: missing ${pkgJson}`);
    }
  }

  console.log(
    `[afterPack] Copied & verified backend node_modules into ${dstNodeModules}`
  );
};
