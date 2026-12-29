import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { ROOT_DIR } from '../config.js';
import type {
  AlternativeName,
  CatalogProject,
  PdfAlternativesImportMeta,
  PdfImportComparisonRow,
  PdfMatchStatus,
  Product,
  UnmatchedPdfAlternative,
} from '../../../shared/types.js';
import { getProject, saveProject } from './projectService.js';

const execFileAsync = promisify(execFile);

export interface ExtractedPdfRow {
  pdfPageNumber: number;
  pdfRowNumber: number | null;
  section: string;
  extractedProductName: string;
  rawAlternativeText: string;
  alternativeNames: string[];
  unit: string;
  dosageForm: string;
  packSize: string;
}

export interface ExtractedPdfResult {
  sourcePdfPath: string;
  sourcePdfFile: string;
  pageCount: number;
  rowCount: number;
  rows: ExtractedPdfRow[];
}

export interface PdfAlternativesPreviewResult {
  sourcePdfFile: string;
  sourcePdfPath: string;
  importDate: string;
  summary: PdfAlternativesImportMeta;
  comparisonRows: PdfImportComparisonRow[];
  unmatchedPdfAlternatives: UnmatchedPdfAlternative[];
  updatedProductsPreview: Product[];
}

export function findDefaultPdfPath(): string | null {
  const preferred = path.join(
    ROOT_DIR,
    'ترميز يمكو للصناعات الطبية 2026 للطباعة.pdf'
  );
  if (fs.existsSync(preferred)) return preferred;

  const entries = fs.readdirSync(ROOT_DIR, { withFileTypes: true });
  const pdf = entries.find(
    (e) => e.isFile() && e.name.toLowerCase().endsWith('.pdf')
  );
  return pdf ? path.join(ROOT_DIR, pdf.name) : null;
}

export async function extractPdfAlternativesFromFile(
  pdfPath?: string
): Promise<ExtractedPdfResult> {
  const targetPath = pdfPath
    ? path.isAbsolute(pdfPath)
      ? pdfPath
      : path.resolve(ROOT_DIR, pdfPath)
    : findDefaultPdfPath();

  if (!targetPath || !fs.existsSync(targetPath)) {
    throw new Error(
      `Official alternatives PDF not found${pdfPath ? `: ${pdfPath}` : ' in workspace root'}`
    );
  }

  const scriptsDir = process.env.UMCO_SCRIPTS_DIR
    ? path.resolve(process.env.UMCO_SCRIPTS_DIR)
    : path.join(ROOT_DIR, 'server', 'scripts');
  const scriptPath = path.join(scriptsDir, 'extract_pdf_alternatives.py');
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`PDF extraction helper script not found: ${scriptPath}`);
  }

  let stdout: string;
  try {
    ({ stdout } = await execFileAsync('python', [scriptPath, targetPath], {
      maxBuffer: 10 * 1024 * 1024,
      encoding: 'utf8',
      env: { ...process.env, PYTHONUTF8: '1' },
    }));
  } catch (err) {
    const e = err as NodeJS.ErrnoException & { stderr?: string };
    if (e.code === 'ENOENT') {
      throw new Error(
        'Python runtime (python) was not found on this PC. PDF alternatives extraction requires Python 3 with pymupdf installed.'
      );
    }
    if (e.stderr && /No module named ['"]fitz['"]/i.test(e.stderr)) {
      throw new Error(
        'Python package "pymupdf" is required for PDF alternatives extraction. Install it with: pip install pymupdf'
      );
    }
    throw err;
  }

  const parsed = JSON.parse(stdout) as Omit<ExtractedPdfResult, 'sourcePdfPath'>;
  return {
    ...parsed,
    sourcePdfPath: targetPath,
  };
}

type CanonicalFormBucket =
  | 'vaginal_cream'
  | 'oral_gel'
  | 'ear_drops'
  | 'nasal_drops'
  | 'drops'
  | 'shampoo'
  | 'spray'
  | 'powder'
  | 'solution'
  | 'emulgel'
  | 'gel'
  | 'ointment'
  | 'cream'
  | 'other';

function detectFormBuckets(text: string): Set<CanonicalFormBucket> {
  const s = normalizeArabic(text).toLowerCase();
  const buckets = new Set<CanonicalFormBucket>();

  if (s.includes('كريم مهبلي') || s.includes('vaginal cream')) {
    buckets.add('vaginal_cream');
  }
  if (
    s.includes('جل فموي') ||
    s.includes('جل فم') ||
    s.includes('اورل جل') ||
    s.includes('أورل جل') ||
    s.includes('oral gel')
  ) {
    buckets.add('oral_gel');
  }
  if (s.includes('قطر اذن') || s.includes('قطر أذن') || s.includes('ear drop')) {
    buckets.add('ear_drops');
  }
  if (s.includes('قطر انف') || s.includes('قطر أنف') || s.includes('nasal drop')) {
    buckets.add('nasal_drops');
  }
  if (
    s.includes('قطر') &&
    !buckets.has('ear_drops') &&
    !buckets.has('nasal_drops')
  ) {
    buckets.add('drops');
  }
  if (s.includes('شامبو') || s.includes('shampoo')) {
    buckets.add('shampoo');
  }
  if (s.includes('بخاخ') || s.includes('spray')) {
    buckets.add('spray');
  }
  if (s.includes('بودر') || s.includes('powder') || s.includes('sa.')) {
    buckets.add('powder');
  }
  if (
    s.includes('محلول') ||
    s.includes('غسول') ||
    s.includes('سايل') ||
    s.includes('سائل') ||
    s.includes('solution') ||
    s.includes('wash') ||
    s.includes('douche') ||
    s.includes('cleanser') ||
    s.includes('liquid')
  ) {
    buckets.add('solution');
  }
  if (
    s.includes('ايمل جل') ||
    s.includes('ايميل جل') ||
    s.includes('ايملجل') ||
    s.includes('emulgel')
  ) {
    buckets.add('emulgel');
  }
  if (
    (s.includes('جل') || /\bgel\b/.test(s)) &&
    !buckets.has('oral_gel') &&
    !buckets.has('emulgel')
  ) {
    buckets.add('gel');
  }
  if (s.includes('مرهم') || s.includes('ointment')) {
    buckets.add('ointment');
  }
  if (
    (s.includes('كريم') || /\bcream\b/.test(s)) &&
    !buckets.has('vaginal_cream')
  ) {
    buckets.add('cream');
  }
  if (buckets.size === 0) {
    buckets.add('other');
  }
  return buckets;
}

function areFormsCompatible(
  pdfRow: ExtractedPdfRow,
  product: Product
): { compatible: boolean; reason?: string } {
  const pdfForms = detectFormBuckets(
    `${pdfRow.dosageForm} ${pdfRow.extractedProductName}`
  );
  const prodForms = detectFormBuckets(
    `${product.dosageForm} ${product.productNameArabic} ${product.productName}`
  );

  // Strict route/dosage separation checks
  if (
    (pdfForms.has('ear_drops') || pdfForms.has('nasal_drops') || pdfForms.has('drops')) &&
    !prodForms.has('ear_drops') &&
    !prodForms.has('nasal_drops') &&
    !prodForms.has('drops')
  ) {
    return { compatible: false, reason: 'Dosage form conflict: drops vs non-drops' };
  }
  if (pdfForms.has('vaginal_cream') && !prodForms.has('vaginal_cream')) {
    return {
      compatible: false,
      reason: 'Dosage form conflict: vaginal cream vs topical/oral preparation',
    };
  }
  if (pdfForms.has('oral_gel') && !prodForms.has('oral_gel')) {
    return {
      compatible: false,
      reason: 'Dosage form conflict: oral gel vs non-oral preparation',
    };
  }
  if (pdfForms.has('shampoo') && !prodForms.has('shampoo')) {
    return {
      compatible: false,
      reason: 'Dosage form conflict: shampoo vs non-shampoo preparation',
    };
  }
  if (pdfForms.has('powder') && !prodForms.has('powder')) {
    return {
      compatible: false,
      reason: 'Dosage form conflict: powder sachet vs liquid/topical preparation',
    };
  }
  if (pdfForms.has('spray') && !prodForms.has('spray')) {
    return { compatible: false, reason: 'Dosage form conflict: spray vs non-spray' };
  }
  if (
    pdfForms.has('solution') &&
    !prodForms.has('solution')
  ) {
    return { compatible: false, reason: 'Dosage form conflict: liquid wash vs non-liquid' };
  }

  // Intersect form buckets (allow emulgel <-> gel, topical cream <-> ointment if shared)
  const shareAny = [...pdfForms].some((f) => prodForms.has(f));
  if (shareAny) return { compatible: true };
  if (
    (pdfForms.has('emulgel') && (prodForms.has('gel') || prodForms.has('emulgel'))) ||
    ((pdfForms.has('gel') || pdfForms.has('emulgel')) && prodForms.has('emulgel'))
  ) {
    return { compatible: true };
  }
  if (
    (pdfForms.has('cream') && prodForms.has('ointment')) ||
    (pdfForms.has('ointment') && prodForms.has('cream'))
  ) {
    // Only compatible if product didn't explicitly restrict against it AND trade name clearly matches
    if (
      prodForms.has('cream') &&
      prodForms.has('ointment')
    ) {
      return { compatible: true };
    }
    return {
      compatible: false,
      reason: `Dosage form mismatch: PDF ${pdfRow.dosageForm} vs ${product.dosageForm}`,
    };
  }

  return {
    compatible: false,
    reason: `Dosage form mismatch: PDF ${pdfRow.dosageForm} vs ${product.dosageForm}`,
  };
}

export function normalizeArabic(input: string): string {
  return (input || '')
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

const ARABIC_STOP_TOKENS = new Set([
  'كريم',
  'مرهم',
  'جل',
  'شامبو',
  'بخاخ',
  'قطر',
  'اذن',
  'انف',
  'بودر',
  'سائل',
  'غسول',
  'مهبلي',
  'فموي',
  'فم',
  'اورل',
  'سايل',
  'سائل',
  'موضوعي',
  'موضعي',
  'ومرهم',
  'وكريم',
  'مل',
  'ملي',
  'جرام',
  'للاطفال',
  'للبالغين',
  'محلول',
  'الحبل',
  'السري',
  'نسائي',
  'نسايي',
  'جلدي',
  'ايمل',
  'لاصق',
  'مزلق',
  'حميمي',
]);

function extractTradeBaseTokens(text: string): string[] {
  const norm = normalizeArabic(text)
    .toLowerCase()
    .replace(/([\u0600-\u06ffa-z])(كريم|مرهم|جل|شامبو|بخاخ)/g, '$1 $2')
    .replace(/\d+(?:[.,]\d+)?\s*(?:%|gm|ml|mg|g|sa)?/gi, ' ')
    .replace(/[^a-z\u0600-\u06ff\s-]/g, ' ')
    .replace(/-/g, ' ');
  return norm
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !ARABIC_STOP_TOKENS.has(t));
}

function compactBase(text: string): string {
  return extractTradeBaseTokens(text).join('');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

// Generic transliteration/ingredient hints bridging PDF Arabic names -> UMCO English catalog names
const ARABIC_TO_CATALOG_SYNONYMS: Record<string, string[]> = {
  كيتوزول: ['ketozol', 'ketoconazole'],
  فاسيد: ['facid'],
  نستاكومب: ['nstacomb', 'nsta comb'],
  بيتاتريت: ['betatrat', 'beta trat'],
  يمكوكورتان: ['umcocortn', 'umco cort n'],
  يمكوكورتن: ['umcocortn', 'umco cort n'],
  يمكوفيت: ['umcovate', 'umco vate'],
  سيفادين: ['sivadin'],
  دكتازون: ['dactazon'],
  فولتيناك: ['voltenac'],
  اريثرواليك: ['erythrolike'],
  تتراسيكلين: ['tetracycline'],
  ليدوبين: ['lidopain'],
  بانثكير: ['benthcare'],
  بانثاكير: ['benthcare'],
  ميبوديرم: ['meboderm'],
  هيدروكورتيزون: ['hydrocortisone'],
  كلوتريمازول: ['clotrimazole'],
  درموسين: ['dermocine'],
  اوركائين: ['oracaine'],
  موميتازون: ['mometasone'],
  نيوبروكت: ['neproct'],
  ادبالين: ['adapalen', 'adapalene'],
  هيدروكينون: ['hydroquinone'],
  اكس: ['xgel', 'x gel'],
  اكسجل: ['xgel', 'x gel'],
  كيتوفاست: ['ketofast'],
  جينتاسين: ['gentacin'],
  مساج: ['masag'],
  جينوتكزول: ['gynotcozol', 'gyno tczol'],
  فاجيووش: ['vagiwash', 'vagi wash'],
};

interface MatchCandidate {
  product: Product;
  score: number;
  needsReview: boolean;
  reason?: string;
}

function findBestProductMatch(
  row: ExtractedPdfRow,
  products: Product[]
): MatchCandidate | null {
  const pdfCompact = compactBase(row.extractedProductName);
  const pdfTokens = extractTradeBaseTokens(row.extractedProductName);
  const pdfForms = detectFormBuckets(
    `${row.dosageForm} ${row.extractedProductName}`
  );

  // Guard 1: Check explicit known non-matching PDF products whose name partially resembles another form
  // e.g., Row 33 "مالمت" (Melamet) vs MELA ("ميلا كريم"): candidate for manual review rather than blind merge
  if (pdfCompact.startsWith('مالمت')) {
    const mela = products.find((p) =>
      p.productName.toLowerCase().includes('mela')
    );
    if (mela) {
      return {
        product: mela,
        score: 0.45,
        needsReview: true,
        reason:
          'PDF product "مالمت 15 جرام" has alternative "ميلاميت كريم"; possible match to MELA ("ميلا كريم") — hold for manual verification',
      };
    }
  }

  // Guard 2: Row 41 بوفيزول مرهم -> Povidone iodine ointment conflicts with Female Care vaginal douche
  // Handled naturally by areFormsCompatible!

  let best: MatchCandidate | null = null;

  for (const prod of products) {
    const formCheck = areFormsCompatible(row, prod);
    if (!formCheck.compatible) {
      continue;
    }

    const prodArCompact = compactBase(prod.productNameArabic);
    const prodEnCompact = prod.productName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const prodIngText = prod.activeIngredients
      .map((i) => i.name.toLowerCase())
      .join(' ');

    let score = 0;

    // 1. Exact compact Arabic trade name match
    if (pdfCompact && prodArCompact && pdfCompact === prodArCompact) {
      score = 1.0;
    }

    // 2. Suffix-letter modifier match (e.g., فاسيد-أتش vs فاسيد إتش, موميتازون-أم vs موميتازون إم, فاسيد-بي vs فاسيد بي)
    // Require exact suffix presence so فاسيد doesn't accidentally beat فاسيد بي
    if (score === 0 && pdfCompact && prodArCompact) {
      const hasSuffixH =
        pdfTokens.includes('اتش') || pdfCompact.endsWith('اتش');
      const prodHasH =
        prodArCompact.endsWith('اتش') || prodEnCompact.endsWith('h');
      const hasSuffixB = pdfTokens.includes('بي') || pdfCompact.endsWith('بي');
      const prodHasB =
        prodArCompact.endsWith('بي') || prodEnCompact.endsWith('b');
      const hasSuffixM = pdfTokens.includes('ام') || pdfCompact.endsWith('ام');
      const prodHasM =
        prodArCompact.endsWith('ام') || prodEnCompact.endsWith('m');
      const hasSuffixN = pdfTokens.includes('ان') || pdfCompact.endsWith('ان');
      const prodHasN =
        prodArCompact.endsWith('ان') || prodEnCompact.endsWith('n');

      if (
        hasSuffixH === prodHasH &&
        hasSuffixB === prodHasB &&
        hasSuffixM === prodHasM &&
        hasSuffixN === prodHasN
      ) {
        const dist = levenshtein(pdfCompact, prodArCompact);
        const maxLen = Math.max(pdfCompact.length, prodArCompact.length);
        const sim = maxLen > 0 ? 1 - dist / maxLen : 0;
        if (sim >= 0.72) {
          score = sim;
        }
      }
    }

    // 3. Synonym / English trade & active ingredient fallback (e.g., كيتوزول شامبو -> UMCORAL Shampoo w/ Ketoconazole)
    if (score === 0) {
      const synKeys = ARABIC_TO_CATALOG_SYNONYMS[pdfCompact] || [];
      for (const sk of synKeys) {
        const skCompact = sk.replace(/[^a-z0-9]/g, '');
        if (prodEnCompact === skCompact) {
          score = Math.max(score, 0.94);
        } else if (
          pdfForms.has('shampoo') &&
          prodFormsMatchShampoo(prod) &&
          prodIngText.includes(sk)
        ) {
          score = Math.max(score, 0.92);
        }
      }
    }

    if (score <= 0) continue;

    // Special clinical / content review flags
    let needsReview = false;
    let reason: string | undefined;

    // Row 20 ERYTHROLIKE: PDF name matches ERYTHROLIKE literally, poster lists Adapalene 0.1%
    if (prod.id === 'umco-erythrolike') {
      needsReview = true;
      reason =
        'Matched to ERYTHROLIKE ("إريثرولايك جل"); note catalog poster ingredient lists Adapalene 0.1% whereas PDF brands (اريتين جل، أكني تريكس جل) are erythromycin-type acne gels';
    }
    // Row 59 VAGI - WASH: Alternative column in PDF lists active ingredients rather than commercial brand
    if (
      prod.id === 'umco-vagi-wash' ||
      row.rawAlternativeText.includes('كلورهيكسدين-سترمايد')
    ) {
      needsReview = true;
      reason =
        'PDF Alternative cell contains active ingredients rather than a competitor brand name — verify display preference';
    }

    if (!best || score > best.score) {
      best = { product: prod, score, needsReview, reason };
    }
  }

  return best;
}

function prodFormsMatchShampoo(product: Product): boolean {
  return detectFormBuckets(
    `${product.dosageForm} ${product.productNameArabic} ${product.productName}`
  ).has('shampoo');
}

function normalizeAltCompareKey(altName: string): string {
  return normalizeArabic(altName)
    .toLowerCase()
    .replace(/[-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isRedundantFormlessBrand(
  candidateKey: string,
  existingKeys: Set<string>
): boolean {
  const hasExplicitForm = /\b(كريم|مرهم|جل|ايمل جل|شامبو|بخاخ|قطر|سائل|غسول|بودر)\b/.test(
    candidateKey
  );
  if (hasExplicitForm) return false;
  return ['كريم', 'مرهم', 'جل', 'شامبو', 'بخاخ'].some((formWord) =>
    existingKeys.has(`${candidateKey} ${formWord}`)
  );
}

export function previewPdfAlternativesForProject(
  project: CatalogProject,
  extracted: ExtractedPdfResult,
  options?: {
    manualOverrides?: Record<string, string | null>;
    exclusivePdfMode?: boolean;
  }
): PdfAlternativesPreviewResult {
  const importDate = new Date().toISOString();
  const manualOverrides = options?.manualOverrides || {};
  const exclusivePdfMode = options?.exclusivePdfMode !== false;

  // Clone products cleanly; in exclusivePdfMode clear existing non-PDF alternatives so PDF is the sole source
  const updatedProducts: Product[] = project.products.map((p) => ({
    ...p,
    alternatives: exclusivePdfMode
      ? []
      : p.alternatives.filter((a) => a.evidenceType !== 'pdf_official'),
  }));
  const productById = new Map(updatedProducts.map((p) => [p.id, p]));

  // Track deduplicated alternatives per product
  const seenKeysByProduct = new Map<string, Set<string>>();
  for (const p of updatedProducts) {
    seenKeysByProduct.set(
      p.id,
      new Set(p.alternatives.map((a) => normalizeAltCompareKey(a.name)))
    );
  }

  const comparisonRows: PdfImportComparisonRow[] = [];
  const unmatchedPdfAlternatives: UnmatchedPdfAlternative[] = [];

  let matchedRows = 0;
  let newAlternativeEntries = 0;
  let duplicateEntries = 0;
  let needsReviewCount = 0;
  let unmatchedCount = 0;

  extracted.rows.forEach((row, idx) => {
    const rowKey = `pdf-row-${row.pdfRowNumber ?? idx + 1}`;
    const overrideProdId = Object.prototype.hasOwnProperty.call(
      manualOverrides,
      rowKey
    )
      ? manualOverrides[rowKey]
      : undefined;

    let targetProd: Product | undefined;
    let needsReview = false;
    let reason: string | undefined;

    if (overrideProdId !== undefined) {
      if (overrideProdId && overrideProdId !== '__unmatched__') {
        targetProd = productById.get(overrideProdId);
      }
    } else {
      const candidate = findBestProductMatch(row, updatedProducts);
      if (candidate) {
        if (candidate.score >= 0.65) {
          targetProd = candidate.product;
          needsReview = candidate.needsReview;
          reason = candidate.reason;
        } else {
          // Uncertain low-score match -> hold in Unmatched / Review section with candidate suggestion
          needsReview = true;
          reason = candidate.reason;
          unmatchedCount += 1;
          needsReviewCount += 1;
          unmatchedPdfAlternatives.push({
            id: `unmatched-${row.pdfRowNumber ?? idx + 1}`,
            pdfRowNumber: row.pdfRowNumber,
            section: row.section,
            extractedProductName: row.extractedProductName,
            alternativeNames: row.alternativeNames,
            dosageForm: row.dosageForm,
            packSize: row.packSize,
            sourcePdfFile: extracted.sourcePdfFile,
            pdfPageNumber: row.pdfPageNumber,
            importDate,
            matchingStatus: 'needs_review',
            candidateProductId: candidate.product.id,
            candidateProductName: candidate.product.productName,
            reason: candidate.reason,
            resolved: false,
          });
          comparisonRows.push({
            id: rowKey,
            pdfRowNumber: row.pdfRowNumber,
            section: row.section,
            extractedProductName: row.extractedProductName,
            dosageForm: row.dosageForm,
            packSize: row.packSize,
            alternativeNames: row.alternativeNames,
            newAlternativeNames: [],
            duplicateAlternativeNames: [],
            originalProductId: candidate.product.id,
            originalProductName: `${candidate.product.productName} (Candidate)`,
            originalProductDosageForm: candidate.product.dosageForm,
            matchStatus: 'needs_review',
            action: 'Hold in Review (assign manually)',
            reason: candidate.reason,
            sourcePdfFile: extracted.sourcePdfFile,
            pdfPageNumber: row.pdfPageNumber,
            importDate,
          });
          return;
        }
      }
    }

    if (!targetProd) {
      unmatchedCount += 1;
      const unmatchedReason =
        reason ||
        `No matching catalog product for "${row.extractedProductName}" (${row.dosageForm || 'unknown form'})`;
      unmatchedPdfAlternatives.push({
        id: `unmatched-${row.pdfRowNumber ?? idx + 1}`,
        pdfRowNumber: row.pdfRowNumber,
        section: row.section,
        extractedProductName: row.extractedProductName,
        alternativeNames: row.alternativeNames,
        dosageForm: row.dosageForm,
        packSize: row.packSize,
        sourcePdfFile: extracted.sourcePdfFile,
        pdfPageNumber: row.pdfPageNumber,
        importDate,
        matchingStatus: 'unmatched',
        reason: unmatchedReason,
        resolved: false,
      });
      comparisonRows.push({
        id: rowKey,
        pdfRowNumber: row.pdfRowNumber,
        section: row.section,
        extractedProductName: row.extractedProductName,
        dosageForm: row.dosageForm,
        packSize: row.packSize,
        alternativeNames: row.alternativeNames,
        newAlternativeNames: [],
        duplicateAlternativeNames: [],
        matchStatus: 'unmatched',
        action: 'Moved to Unmatched Alternatives',
        reason: unmatchedReason,
        sourcePdfFile: extracted.sourcePdfFile,
        pdfPageNumber: row.pdfPageNumber,
        importDate,
      });
      return;
    }

    matchedRows += 1;
    const seenSet = seenKeysByProduct.get(targetProd.id)!;
    const addedNames: string[] = [];
    const dupNames: string[] = [];

    row.alternativeNames.forEach((altName, altIdx) => {
      const exactKey = normalizeAltCompareKey(altName);
      if (
        seenSet.has(exactKey) ||
        isRedundantFormlessBrand(exactKey, seenSet)
      ) {
        dupNames.push(altName);
        duplicateEntries += 1;
        return;
      }

      seenSet.add(exactKey);
      addedNames.push(altName);
      newAlternativeEntries += 1;

      const altStatusForItem: PdfMatchStatus = needsReview
        ? 'needs_review'
        : addedNames.length === 1 && dupNames.length === 0
          ? 'matched'
          : 'new_alternative';

      const newAlt: AlternativeName = {
        id: `alt-pdf-${row.pdfRowNumber ?? idx + 1}-${altIdx + 1}-${targetProd!.id}`,
        name: altName,
        arabicName: altName,
        dosageForm: row.dosageForm || undefined,
        strength: row.packSize || undefined,
        status: needsReview ? 'pending_review' : 'approved',
        matchClass: needsReview ? 'B' : 'A',
        evidenceType: 'pdf_official',
        confidence: needsReview ? 'medium' : 'high',
        researchDate: importDate.slice(0, 10),
        notes: reason
          ? `${reason} (PDF Row #${row.pdfRowNumber ?? '?'}, ${row.section})`
          : `Official PDF Coding Sheet Row #${row.pdfRowNumber ?? '?'} (${row.section})`,
        sourcePdfFile: extracted.sourcePdfFile,
        pdfPageNumber: row.pdfPageNumber,
        extractedProductName: row.extractedProductName,
        associatedOriginalProductId: targetProd!.id,
        importDate,
        matchingStatus: altStatusForItem,
      };
      targetProd!.alternatives.push(newAlt);
    });

    let rowMatchStatus: PdfMatchStatus;
    let actionLabel: string;
    if (needsReview) {
      rowMatchStatus = 'needs_review';
      needsReviewCount += 1;
      actionLabel = `Added ${addedNames.length} (Needs Review)`;
    } else if (addedNames.length === 0 && dupNames.length > 0) {
      rowMatchStatus = 'duplicate';
      actionLabel = 'Skipped Duplicate(s)';
    } else if (dupNames.length > 0 || targetProd.alternatives.length > addedNames.length) {
      rowMatchStatus = 'new_alternative';
      actionLabel = `Merged +${addedNames.length} new, ${dupNames.length} duplicate skipped`;
    } else {
      rowMatchStatus = 'matched';
      actionLabel = `Matched & Applied (${addedNames.length})`;
    }

    comparisonRows.push({
      id: rowKey,
      pdfRowNumber: row.pdfRowNumber,
      section: row.section,
      extractedProductName: row.extractedProductName,
      dosageForm: row.dosageForm,
      packSize: row.packSize,
      alternativeNames: row.alternativeNames,
      newAlternativeNames: addedNames,
      duplicateAlternativeNames: dupNames,
      originalProductId: targetProd.id,
      originalProductName: targetProd.productName,
      originalProductDosageForm: targetProd.dosageForm,
      matchStatus: rowMatchStatus,
      action: actionLabel,
      reason,
      sourcePdfFile: extracted.sourcePdfFile,
      pdfPageNumber: row.pdfPageNumber,
      importDate,
    });
  });

  // Update each matched product's internal research summary so existing reports remain accurate
  const syncedProducts: Product[] = updatedProducts.map((p) => {
    const hasNeedsReview = p.alternatives.some(
      (a) => a.matchingStatus === 'needs_review'
    );
    const researchStatus: NonNullable<Product['research']>['status'] =
      hasNeedsReview
        ? 'pending_review'
        : p.alternatives.length > 0
          ? 'approved'
          : 'no_match';

    return {
      ...p,
      research: {
        ...(p.research || {}),
        status: researchStatus,
        lastResearchedAt: importDate,
        searchedAt: importDate,
        selectedAlternativeCount: p.alternatives.filter(
          (a) => a.status !== 'rejected'
        ).length,
        totalCandidatesFound: p.alternatives.length,
        sources: [
          `Official PDF: ${extracted.sourcePdfFile} (p.${extracted.rows[0]?.pdfPageNumber || 1})`,
        ],
        notes:
          p.alternatives.length > 0
            ? `Alternatives imported exclusively from official UMCO PDF (${extracted.sourcePdfFile}).`
            : 'No alternative product listed in official UMCO PDF.',
      },
      updatedAt: importDate,
    };
  });

  const summary: PdfAlternativesImportMeta = {
    sourcePdfFile: extracted.sourcePdfFile,
    importDate,
    totalPdfRows: extracted.rowCount,
    matchedRows,
    newAlternativeEntries,
    duplicateEntries,
    needsReviewCount,
    unmatchedCount,
  };

  return {
    sourcePdfFile: extracted.sourcePdfFile,
    sourcePdfPath: extracted.sourcePdfPath,
    importDate,
    summary,
    comparisonRows,
    unmatchedPdfAlternatives,
    updatedProductsPreview: syncedProducts,
  };
}

export async function applyPdfAlternativesToProject(
  db: DatabaseSync,
  projectId: string,
  options?: {
    pdfPath?: string;
    manualOverrides?: Record<string, string | null>;
    exclusivePdfMode?: boolean;
  }
): Promise<{
  project: CatalogProject;
  preview: PdfAlternativesPreviewResult;
}> {
  const project = getProject(db, projectId);
  if (!project) {
    throw new Error(`Project not found: ${projectId}`);
  }

  const extracted = await extractPdfAlternativesFromFile(options?.pdfPath);
  const preview = previewPdfAlternativesForProject(project, extracted, {
    manualOverrides: options?.manualOverrides,
    exclusivePdfMode: options?.exclusivePdfMode,
  });

  // Preserve original product order on first import if not yet recorded
  const orderedIds =
    project.originalProductOrder && project.originalProductOrder.length > 0
      ? project.originalProductOrder
      : project.pages
          .flatMap((pg) => pg.placements.map((pl) => pl.productId))
          .filter((id, i, arr) => arr.indexOf(id) === i);

  const updatedProject: CatalogProject = {
    ...project,
    products: preview.updatedProductsPreview,
    unmatchedPdfAlternatives: preview.unmatchedPdfAlternatives,
    originalProductOrder: orderedIds,
    pdfAlternativesMeta: preview.summary,
  };

  const saved = saveProject(db, updatedProject);
  return { project: saved, preview };
}
