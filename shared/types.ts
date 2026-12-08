export type ElementKey =
  | 'productName'
  | 'dosageForm'
  | 'ingredients'
  | 'arabicDescription';

export type LeaderStyle = 'dotted' | 'dashed' | 'solid' | 'none';
export type TextAlign = 'left' | 'center' | 'right';
export type BorderStyle = 'solid' | 'dashed' | 'dotted';
export type ImageFit = 'contain' | 'cover';

export interface ActiveIngredient {
  id: string;
  name: string;
  amount: string;
  unit: string;
}

export interface AlternativeName {
  id: string;
  name: string;
  isDemo?: boolean;
  color?: string;
  fontSizePt?: number;
  fontWeight?: string;
  status?: 'pending_review' | 'approved' | 'rejected';
  matchClass?: 'A' | 'B' | 'C';
  arabicName?: string;
  englishName?: string;
  manufacturer?: string;
  distributor?: string;
  ingredientsText?: string;
  strength?: string;
  dosageForm?: string;
  evidenceType?:
    | 'pdf_official'
    | 'official_registration'
    | 'yemeni_distributor'
    | 'drug_directory'
    | 'historical'
    | 'online_mention';
  sourceUrl?: string;
  researchDate?: string;
  confidence?: 'high' | 'medium' | 'low';
  notes?: string;
  // Internal PDF traceability metadata (hidden from catalog print layout)
  sourcePdfFile?: string;
  pdfPageNumber?: number;
  extractedProductName?: string;
  associatedOriginalProductId?: string;
  importDate?: string;
  matchingStatus?: PdfMatchStatus;
}

export type PdfMatchStatus =
  | 'matched'
  | 'new_alternative'
  | 'duplicate'
  | 'needs_review'
  | 'unmatched';

export interface UnmatchedPdfAlternative {
  id: string;
  pdfRowNumber: number | null;
  section?: string;
  extractedProductName: string;
  alternativeNames: string[];
  dosageForm?: string;
  packSize?: string;
  ingredientsText?: string;
  sourcePdfFile: string;
  pdfPageNumber: number;
  importDate: string;
  matchingStatus: PdfMatchStatus;
  candidateProductId?: string;
  candidateProductName?: string;
  assignedProductId?: string;
  reason?: string;
  resolved?: boolean;
}

export interface PdfImportComparisonRow {
  id: string;
  pdfRowNumber: number | null;
  section?: string;
  extractedProductName: string;
  dosageForm?: string;
  packSize?: string;
  alternativeNames: string[];
  newAlternativeNames: string[];
  duplicateAlternativeNames: string[];
  originalProductId?: string;
  originalProductName?: string;
  originalProductDosageForm?: string;
  matchStatus: PdfMatchStatus;
  action: string;
  reason?: string;
  sourcePdfFile: string;
  pdfPageNumber: number;
  importDate: string;
}

export interface PdfAlternativesImportMeta {
  sourcePdfFile: string;
  importDate: string;
  totalPdfRows: number;
  matchedRows: number;
  newAlternativeEntries: number;
  duplicateEntries: number;
  needsReviewCount: number;
  unmatchedCount: number;
}

export interface ProductImage {
  id: string;
  assetId?: string;
  url: string;
  fit: ImageFit;
  positionX: number; // percentage 0..100 (50 = center)
  positionY: number; // percentage 0..100 (50 = center)
  scale: number; // 0.3 .. 2.5
  paddingMm: number;
  widthPct: number;
  heightPct: number;
  alt?: string;
}

export interface ProductDisplaySettings {
  uppercaseName: boolean;
  nameColor: string;
  nameFontSizePt: number;
  nameAlign: TextAlign;
  nameFontFamily?: string;
  showArabicName: boolean;
  arabicNameColor: string;
  arabicNameFontSizePt: number;
  showDosageForm: boolean;
  dosageColor: string;
  dosageFontSizePt: number;
  dosageFontWeight: string;
  dosageMarginBottomMm: number;
  showIngredients: boolean;
  ingredientFontSizePt: number;
  ingredientColor: string;
  ingredientLeaderStyle: LeaderStyle;
  ingredientLeaderColor: string;
  ingredientRowGapPx: number;
  showArabicDescription: boolean;
  arabicDescFontSizePt: number;
  arabicDescColor: string;
  arabicDescAlign: 'center' | 'right' | 'left';
  arabicDescLineHeight: number;
  arabicDescFontFamily?: string;
  alternativeFontSizePt: number;
  alternativeColor: string;
  alternativeFontWeight: string;
  alternativeAlign: TextAlign;
  alternativeLineHeight: number;
  elementOrder: ElementKey[];
  hiddenElements: ElementKey[];
}

export interface ProductImageMatchMeta {
  fileName: string;
  status: 'matched' | 'unmatched' | 'missing' | 'ambiguous' | 'reference_fallback';
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  notes?: string;
}

export interface ProductResearchMeta {
  status: 'pending_review' | 'approved' | 'rejected' | 'no_match';
  category?: string;
  subcategory?: string;
  sources: string[];
  lastResearchedAt: string | null;
  notes?: string;
}

export interface Product {
  id: string;
  productName: string;
  productNameArabic: string;
  dosageForm: string;
  productImages: ProductImage[];
  activeIngredients: ActiveIngredient[];
  arabicDescription: string;
  alternatives: AlternativeName[];
  displaySettings: ProductDisplaySettings;
  isDemo?: boolean;
  locked?: boolean;
  therapeuticCategory?: string;
  subcategory?: string;
  therapeuticUse?: string;
  classificationEvidence?: string;
  classificationSource?: string;
  classificationConfidence?: 'high' | 'medium' | 'low';
  classificationStatus?: 'verified' | 'pending_review' | 'needs_review';
  source?: string;
  importStatus?:
    | 'ready'
    | 'pending_review'
    | 'missing_details'
    | 'needs_classification';
  imageMatch?: ProductImageMatchMeta;
  research?: ProductResearchMeta;
  createdAt: string;
  updatedAt: string;
}

export interface PageProductPlacement {
  placementId: string;
  productId: string;
  rowHeightMm: number | null;
  locked?: boolean;
}

export interface HeaderConfig {
  visible: boolean;
  arabicTitle: string;
  englishTitle: string;
  subtitle: string;
  showArabicTitle: boolean;
  showEnglishTitle: boolean;
  showSubtitle: boolean;
  showLogo: boolean;
  logoAssetUrl: string;
  logoPosition: 'left' | 'right' | 'top';
  logoHeightMm: number;
  arabicFontFamily: string;
  arabicFontSizePt: number;
  arabicColor: string;
  englishFontFamily: string;
  englishFontSizePt: number;
  englishColor: string;
  subtitleFontSizePt: number;
  subtitleColor: string;
  alignment: TextAlign;
  heightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
}

export interface ColumnHeadingConfig {
  visible: boolean;
  packageLabel: string;
  detailsLabel: string;
  alternativeLabel: string;
  fontFamily: string;
  fontSizePt: number;
  color: string;
  lineColor: string;
  lineWidthPx: number;
  heightMm: number;
  archRadiusMm: number;
}

export interface FooterContactItem {
  id: string;
  type: 'email' | 'branch' | 'address' | 'phone' | 'mobile' | 'custom';
  label: string;
  value: string;
  icon: 'mail' | 'building' | 'pin' | 'phone' | 'smartphone' | 'globe';
  visible: boolean;
  column: 'left' | 'right';
}

export interface PageNumberBadgeConfig {
  visible: boolean;
  format: 'two-digit' | 'standard';
  startNumber: number;
  borderColor: string;
  backgroundColor: string;
  textColor: string;
  shape: 'octagon' | 'circle' | 'rounded';
}

export interface FooterConfig {
  visible: boolean;
  separatorVisible: boolean;
  separatorColor: string;
  separatorWidthPx: number;
  showDecorativeDots: boolean;
  pageNumberBadge: PageNumberBadgeConfig;
  items: FooterContactItem[];
  textColor: string;
  iconColor: string;
  fontSizePt: number;
  iconSizePx: number;
  spacingMm: number;
  alignment: 'spread' | 'left' | 'center';
  showLogo: boolean;
  logoMode: 'umco-badge' | 'custom-image';
  logoArabicText: string;
  logoEnglishText: string;
  logoBadgeColor: string;
  logoCustomUrl: string;
  heightMm: number;
}

export interface PageDesignSettings {
  paperSize: 'A4';
  orientation: 'portrait';
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  outerBorder: {
    visible: boolean;
    color: string;
    thicknessPx: number;
    radiusMm: number;
    style: BorderStyle;
  };
  innerGrid: {
    borderColor: string;
    borderThicknessPx: number;
    cornerRadiusMm: number;
    packageFrameRadiusMm: number;
    verticalLineColor: string;
    rowSeparatorColor: string;
    rowSeparatorStyle: BorderStyle;
  };
  columns: {
    packageWidthPct: number;
    detailsWidthPct: number;
    alternativeWidthPct: number;
  };
  rowMode: 'auto' | 'equal';
  cellPaddingMm: number;
  background: {
    mode: 'solid' | 'image' | 'transparent';
    color: string;
    imageUrl: string;
    fit: ImageFit;
    position: string;
    opacity: number;
    scale: number;
  };
  colors: {
    primaryRed: string;
    headingColor: string;
    textColor: string;
    separatorColor: string;
    footerColor: string;
  };
  typography: {
    arabicHeadingFont: string;
    arabicBodyFont: string;
    englishHeadingFont: string;
    englishBodyFont: string;
    defaultProductNameUppercase: boolean;
  };
  header: HeaderConfig;
  columnHeadings: ColumnHeadingConfig;
  footer: FooterConfig;
}

export interface PageDesignOverride {
  marginTopMm?: number;
  marginRightMm?: number;
  marginBottomMm?: number;
  marginLeftMm?: number;
  rowMode?: 'auto' | 'equal';
  background?: Partial<PageDesignSettings['background']>;
  header?: Partial<HeaderConfig>;
  footer?: Partial<FooterConfig>;
  outerBorder?: Partial<PageDesignSettings['outerBorder']>;
}

export interface CatalogPage {
  id: string;
  name: string;
  placements: PageProductPlacement[];
  pageNumberOverride: string | null;
  designOverride: PageDesignOverride | null;
  locked?: boolean;
}

export interface CatalogProject {
  id: string;
  name: string;
  description: string;
  version: string;
  isDemo: boolean;
  design: PageDesignSettings;
  products: Product[];
  pages: CatalogPage[];
  unmatchedPdfAlternatives?: UnmatchedPdfAlternative[];
  originalProductOrder?: string[];
  pdfAlternativesMeta?: PdfAlternativesImportMeta;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  isDemo: boolean;
  pageCount: number;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssetItem {
  id: string;
  name: string;
  originalName: string;
  category: 'product' | 'logo' | 'background' | 'other';
  mimeType: string;
  sizeBytes: number;
  url: string;
  isBuiltin?: boolean;
  createdAt: string;
}

export interface FontAsset {
  id: string;
  name: string;
  family: string;
  weight: string;
  style: string;
  format: 'woff' | 'woff2' | 'ttf' | 'otf';
  url: string;
  role: 'arabic-heading' | 'arabic-body' | 'english-heading' | 'english-body' | 'all';
  isBuiltin: boolean;
  createdAt: string;
}

export interface PageTemplate {
  id: string;
  name: string;
  description: string;
  design: PageDesignSettings;
  isBuiltin: boolean;
  createdAt: string;
}

export interface ExportRequest {
  projectId: string;
  format: 'pdf' | 'png' | 'jpg' | 'images-zip';
  scope: 'book' | 'current' | 'selected' | 'range' | 'filtered';
  currentPageIndex?: number;
  selectedPageIds?: string[];
  pageRange?: string;
  jpgQuality?: number;
  transparentBackground?: boolean;
  fileName?: string;
  liveProjectSnapshot?: CatalogProject;
}
