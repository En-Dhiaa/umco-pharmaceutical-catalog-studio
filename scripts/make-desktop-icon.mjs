import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pngToIco from 'png-to-ico';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const assetsDir = path.join(rootDir, 'desktop', 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

function findSystemBrowser() {
  const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const localApp = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const iconHtml = `<!doctype html>
<html>
<body style="margin:0;padding:0;width:512px;height:512px;background:transparent;display:flex;align-items:center;justify-content:center;">
  <svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#e11d25"/>
        <stop offset="100%" stop-color="#a61117"/>
      </linearGradient>
      <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect x="24" y="24" width="464" height="464" rx="108" fill="url(#bg)"/>
    <rect x="24" y="24" width="464" height="232" rx="108" fill="url(#shine)"/>
    <rect x="34" y="34" width="444" height="444" rx="98" fill="none" stroke="#ffffff" stroke-opacity="0.32" stroke-width="6"/>
    <!-- Catalog book emblem -->
    <rect x="116" y="102" width="280" height="224" rx="26" fill="#ffffff"/>
    <line x1="256" y1="120" x2="256" y2="308" stroke="#e2e8f0" stroke-width="5"/>
    <!-- Left capsule badge -->
    <rect x="148" y="146" width="80" height="36" rx="18" fill="#d9242b"/>
    <rect x="188" y="146" width="40" height="36" rx="18" fill="#fca5a5"/>
    <rect x="148" y="206" width="80" height="14" rx="7" fill="#cbd5e1"/>
    <rect x="148" y="236" width="64" height="14" rx="7" fill="#e2e8f0"/>
    <!-- Right medical cross -->
    <rect x="312" y="146" width="22" height="62" rx="5" fill="#d9242b"/>
    <rect x="292" y="166" width="62" height="22" rx="5" fill="#d9242b"/>
    <rect x="284" y="232" width="78" height="14" rx="7" fill="#cbd5e1"/>
    <rect x="284" y="262" width="60" height="14" rx="7" fill="#e2e8f0"/>
    <!-- UMCO wordmark -->
    <text x="256" y="422" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="900" font-size="92" letter-spacing="5" fill="#ffffff">UMCO</text>
  </svg>
</body>
</html>`;

async function main() {
  const exe = findSystemBrowser();
  const browser = await chromium.launch({
    headless: true,
    ...(exe ? { executablePath: exe } : {}),
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 512, height: 512 },
      deviceScaleFactor: 1,
    });
    await page.setContent(iconHtml, { waitUntil: 'load' });
    const pngPath = path.join(assetsDir, 'icon.png');
    await page.screenshot({
      path: pngPath,
      omitBackground: true,
    });
    const icoBuf = await pngToIco(pngPath);
    const icoPath = path.join(assetsDir, 'icon.ico');
    fs.writeFileSync(icoPath, icoBuf);
    console.log(`Generated ${pngPath} and ${icoPath} (${icoBuf.length} bytes)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
