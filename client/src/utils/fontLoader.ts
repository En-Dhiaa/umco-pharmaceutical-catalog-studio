import type { FontAsset } from '@shared/types';

const STYLE_ELEMENT_ID = 'umco-dynamic-fonts-style';

export function syncFontFaces(fonts: FontAsset[]): void {
  if (typeof document === 'undefined') return;
  let styleEl = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
  }

  const formatMap: Record<FontAsset['format'], string> = {
    woff2: 'woff2',
    woff: 'woff',
    ttf: 'truetype',
    otf: 'opentype',
  };

  const rules = fonts.map(
    (f) => `
@font-face {
  font-family: '${f.family.replace(/'/g, '')}';
  src: url('${f.url}') format('${formatMap[f.format] || 'truetype'}');
  font-weight: ${f.weight || '400'};
  font-style: ${f.style || 'normal'};
  font-display: block;
}`
  );

  styleEl.textContent = rules.join('\n');
}

export function resolveCssFontFamily(family: string | undefined, fallback: string): string {
  if (!family) return fallback;
  const clean = family.replace(/['"]/g, '').trim();
  if (!clean) return fallback;
  return `'${clean}', ${fallback}`;
}
