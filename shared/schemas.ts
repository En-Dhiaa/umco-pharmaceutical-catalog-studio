import { z } from 'zod';
import type { PageDesignOverride } from './types.js';

export const activeIngredientSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  amount: z.string(),
  unit: z.string(),
});

export const pdfMatchStatusSchema = z.enum([
  'matched',
  'new_alternative',
  'duplicate',
  'needs_review',
  'unmatched',
]);

export const alternativeNameSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  isDemo: z.boolean().optional(),
  color: z.string().optional(),
  fontSizePt: z.number().optional(),
  fontWeight: z.string().optional(),
  status: z.enum(['pending_review', 'approved', 'rejected']).optional(),
  matchClass: z.enum(['A', 'B', 'C']).optional(),
  arabicName: z.string().optional(),
  englishName: z.string().optional(),
  manufacturer: z.string().optional(),
  distributor: z.string().optional(),
  ingredientsText: z.string().optional(),
  strength: z.string().optional(),
  dosageForm: z.string().optional(),
  evidenceType: z
    .enum([
      'pdf_official',
      'official_registration',
      'yemeni_distributor',
      'drug_directory',
      'historical',
      'online_mention',
    ])
    .optional(),
  sourceUrl: z.string().optional(),
  researchDate: z.string().optional(),
  confidence: z.enum(['high', 'medium', 'low']).optional(),
  notes: z.string().optional(),
  sourcePdfFile: z.string().optional(),
  pdfPageNumber: z.number().int().optional(),
  extractedProductName: z.string().optional(),
  associatedOriginalProductId: z.string().optional(),
  importDate: z.string().optional(),
  matchingStatus: pdfMatchStatusSchema.optional(),
});

export const productImageSchema = z.object({
  id: z.string().min(1),
  assetId: z.string().optional(),
  url: z.string().min(1),
  fit: z.enum(['contain', 'cover']),
  positionX: z.number().min(0).max(100),
  positionY: z.number().min(0).max(100),
  scale: z.number().min(0.2).max(3),
  paddingMm: z.number().min(0).max(20),
  widthPct: z.number().min(10).max(100),
  heightPct: z.number().min(10).max(100),
  alt: z.string().optional(),
});

export const elementKeySchema = z.enum([
  'productName',
  'dosageForm',
  'ingredients',
  'arabicDescription',
]);

export const productDisplaySettingsSchema = z.object({
  uppercaseName: z.boolean(),
  nameColor: z.string(),
  nameFontSizePt: z.number().min(6).max(72),
  nameAlign: z.enum(['left', 'center', 'right']),
  nameFontFamily: z.string().optional(),
  showArabicName: z.boolean(),
  arabicNameColor: z.string(),
  arabicNameFontSizePt: z.number().min(6).max(48),
  showDosageForm: z.boolean(),
  dosageColor: z.string(),
  dosageFontSizePt: z.number().min(6).max(36),
  dosageFontWeight: z.string(),
  dosageMarginBottomMm: z.number().min(0).max(15),
  showIngredients: z.boolean(),
  ingredientFontSizePt: z.number().min(6).max(24),
  ingredientColor: z.string(),
  ingredientLeaderStyle: z.enum(['dotted', 'dashed', 'solid', 'none']),
  ingredientLeaderColor: z.string(),
  ingredientRowGapPx: z.number().min(0).max(20),
  showArabicDescription: z.boolean(),
  arabicDescFontSizePt: z.number().min(6).max(32),
  arabicDescColor: z.string(),
  arabicDescAlign: z.enum(['center', 'right', 'left']),
  arabicDescLineHeight: z.number().min(0.9).max(3),
  arabicDescFontFamily: z.string().optional(),
  alternativeFontSizePt: z.number().min(5).max(24),
  alternativeColor: z.string(),
  alternativeFontWeight: z.string(),
  alternativeAlign: z.enum(['left', 'center', 'right']),
  alternativeLineHeight: z.number().min(0.9).max(2.5),
  elementOrder: z.array(elementKeySchema).min(1),
  hiddenElements: z.array(elementKeySchema),
});

export const productSchema = z.object({
  id: z.string().min(1),
  productName: z.string(),
  productNameArabic: z.string(),
  dosageForm: z.string(),
  productImages: z.array(productImageSchema),
  activeIngredients: z.array(activeIngredientSchema),
  arabicDescription: z.string(),
  alternatives: z.array(alternativeNameSchema),
  displaySettings: productDisplaySettingsSchema,
  isDemo: z.boolean().optional(),
  locked: z.boolean().optional(),
  therapeuticCategory: z.string().optional(),
  subcategory: z.string().optional(),
  therapeuticUse: z.string().optional(),
  classificationEvidence: z.string().optional(),
  classificationSource: z.string().optional(),
  classificationConfidence: z.enum(['high', 'medium', 'low']).optional(),
  classificationStatus: z
    .enum(['verified', 'pending_review', 'needs_review'])
    .optional(),
  source: z.string().optional(),
  importStatus: z
    .enum(['ready', 'pending_review', 'missing_details', 'needs_classification'])
    .optional(),
  imageMatch: z
    .object({
      fileName: z.string(),
      status: z.enum([
        'matched',
        'unmatched',
        'missing',
        'ambiguous',
        'reference_fallback',
      ]),
      width: z.number().optional(),
      height: z.number().optional(),
      hasAlpha: z.boolean().optional(),
      notes: z.string().optional(),
    })
    .optional(),
  research: z
    .object({
      status: z.enum(['pending_review', 'approved', 'rejected', 'no_match']),
      category: z.string().optional(),
      subcategory: z.string().optional(),
      sources: z.array(z.string()),
      lastResearchedAt: z.string().nullable(),
      notes: z.string().optional(),
    })
    .optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const placementSchema = z.object({
  placementId: z.string().min(1),
  productId: z.string().min(1),
  rowHeightMm: z.number().nullable(),
  locked: z.boolean().optional(),
});

export const footerContactItemSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['email', 'branch', 'address', 'phone', 'mobile', 'custom']),
  label: z.string(),
  value: z.string(),
  icon: z.enum(['mail', 'building', 'pin', 'phone', 'smartphone', 'globe']),
  visible: z.boolean(),
  column: z.enum(['left', 'right']),
});

export const headerConfigSchema = z.object({
  visible: z.boolean(),
  arabicTitle: z.string(),
  englishTitle: z.string(),
  subtitle: z.string(),
  showArabicTitle: z.boolean(),
  showEnglishTitle: z.boolean(),
  showSubtitle: z.boolean(),
  showLogo: z.boolean(),
  logoAssetUrl: z.string(),
  logoPosition: z.enum(['left', 'right', 'top']),
  logoHeightMm: z.number(),
  arabicFontFamily: z.string(),
  arabicFontSizePt: z.number(),
  arabicColor: z.string(),
  englishFontFamily: z.string(),
  englishFontSizePt: z.number(),
  englishColor: z.string(),
  subtitleFontSizePt: z.number(),
  subtitleColor: z.string(),
  alignment: z.enum(['left', 'center', 'right']),
  heightMm: z.number(),
  marginTopMm: z.number(),
  marginBottomMm: z.number(),
});

export const columnHeadingConfigSchema = z.object({
  visible: z.boolean(),
  packageLabel: z.string(),
  detailsLabel: z.string(),
  alternativeLabel: z.string(),
  fontFamily: z.string(),
  fontSizePt: z.number(),
  color: z.string(),
  lineColor: z.string(),
  lineWidthPx: z.number(),
  heightMm: z.number(),
  archRadiusMm: z.number(),
});

export const footerConfigSchema = z.object({
  visible: z.boolean(),
  separatorVisible: z.boolean(),
  separatorColor: z.string(),
  separatorWidthPx: z.number(),
  showDecorativeDots: z.boolean(),
  pageNumberBadge: z.object({
    visible: z.boolean(),
    format: z.enum(['two-digit', 'standard']),
    startNumber: z.number().int().min(0),
    borderColor: z.string(),
    backgroundColor: z.string(),
    textColor: z.string(),
    shape: z.enum(['octagon', 'circle', 'rounded']),
  }),
  items: z.array(footerContactItemSchema),
  textColor: z.string(),
  iconColor: z.string(),
  fontSizePt: z.number(),
  iconSizePx: z.number(),
  spacingMm: z.number(),
  alignment: z.enum(['spread', 'left', 'center']),
  showLogo: z.boolean(),
  logoMode: z.enum(['umco-badge', 'custom-image']),
  logoArabicText: z.string(),
  logoEnglishText: z.string(),
  logoBadgeColor: z.string(),
  logoCustomUrl: z.string(),
  heightMm: z.number(),
});

export const pageDesignSettingsSchema = z.object({
  paperSize: z.literal('A4'),
  orientation: z.literal('portrait'),
  marginTopMm: z.number(),
  marginRightMm: z.number(),
  marginBottomMm: z.number(),
  marginLeftMm: z.number(),
  outerBorder: z.object({
    visible: z.boolean(),
    color: z.string(),
    thicknessPx: z.number(),
    radiusMm: z.number(),
    style: z.enum(['solid', 'dashed', 'dotted']),
  }),
  innerGrid: z.object({
    borderColor: z.string(),
    borderThicknessPx: z.number(),
    cornerRadiusMm: z.number(),
    packageFrameRadiusMm: z.number(),
    verticalLineColor: z.string(),
    rowSeparatorColor: z.string(),
    rowSeparatorStyle: z.enum(['solid', 'dashed', 'dotted']),
  }),
  columns: z.object({
    packageWidthPct: z.number().min(10).max(60),
    detailsWidthPct: z.number().min(20).max(70),
    alternativeWidthPct: z.number().min(10).max(60),
  }),
  rowMode: z.enum(['auto', 'equal']),
  cellPaddingMm: z.number().min(0).max(15),
  background: z.object({
    mode: z.enum(['solid', 'image', 'transparent']),
    color: z.string(),
    imageUrl: z.string(),
    fit: z.enum(['contain', 'cover']),
    position: z.string(),
    opacity: z.number().min(0).max(1),
    scale: z.number().min(0.2).max(3),
  }),
  colors: z.object({
    primaryRed: z.string(),
    headingColor: z.string(),
    textColor: z.string(),
    separatorColor: z.string(),
    footerColor: z.string(),
  }),
  typography: z.object({
    arabicHeadingFont: z.string(),
    arabicBodyFont: z.string(),
    englishHeadingFont: z.string(),
    englishBodyFont: z.string(),
    defaultProductNameUppercase: z.boolean(),
  }),
  header: headerConfigSchema,
  columnHeadings: columnHeadingConfigSchema,
  footer: footerConfigSchema,
});

export const catalogPageSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  placements: z.array(placementSchema),
  pageNumberOverride: z.string().nullable(),
  designOverride: z.custom<PageDesignOverride | null>((v) => v === null || typeof v === 'object'),
  locked: z.boolean().optional(),
});

export const unmatchedPdfAlternativeSchema = z.object({
  id: z.string().min(1),
  pdfRowNumber: z.number().int().nullable(),
  section: z.string().optional(),
  extractedProductName: z.string(),
  alternativeNames: z.array(z.string()),
  dosageForm: z.string().optional(),
  packSize: z.string().optional(),
  ingredientsText: z.string().optional(),
  sourcePdfFile: z.string(),
  pdfPageNumber: z.number().int(),
  importDate: z.string(),
  matchingStatus: pdfMatchStatusSchema,
  candidateProductId: z.string().optional(),
  candidateProductName: z.string().optional(),
  assignedProductId: z.string().optional(),
  reason: z.string().optional(),
  resolved: z.boolean().optional(),
});

export const pdfAlternativesImportMetaSchema = z.object({
  sourcePdfFile: z.string(),
  importDate: z.string(),
  totalPdfRows: z.number().int(),
  matchedRows: z.number().int(),
  newAlternativeEntries: z.number().int(),
  duplicateEntries: z.number().int(),
  needsReviewCount: z.number().int(),
  unmatchedCount: z.number().int(),
});

export const catalogProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  version: z.string(),
  isDemo: z.boolean(),
  design: pageDesignSettingsSchema,
  products: z.array(productSchema),
  pages: z.array(catalogPageSchema).min(1),
  unmatchedPdfAlternatives: z.array(unmatchedPdfAlternativeSchema).optional(),
  originalProductOrder: z.array(z.string()).optional(),
  pdfAlternativesMeta: pdfAlternativesImportMetaSchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
