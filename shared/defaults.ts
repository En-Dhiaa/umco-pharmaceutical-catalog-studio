import type {
  CatalogProject,
  CustomFieldDefinition,
  ExportOrientation,
  ExportPaperSize,
  FullDesignSettings,
  PageDesignSettings,
  Product,
  ProductDisplaySettings,
  ProductOverviewWorkspace,
  WorkspaceOrientation,
  WorkspacePageSize,
} from './types.js';

export const REFERENCE_RED = '#d9242b';
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const A3_WIDTH_MM = 297;
export const A3_HEIGHT_MM = 420;
export const LETTER_WIDTH_MM = 215.9;
export const LETTER_HEIGHT_MM = 279.4;
export const LEGAL_WIDTH_MM = 215.9;
export const LEGAL_HEIGHT_MM = 355.6;
export const MM_TO_PX = 96 / 25.4;

export function getExportPaperDimensionsMm(
  paperSize: ExportPaperSize = 'A4',
  orientation: ExportOrientation = 'portrait',
  customWidthMm?: number,
  customHeightMm?: number
): { widthMm: number; heightMm: number } {
  let baseW = A4_WIDTH_MM;
  let baseH = A4_HEIGHT_MM;
  if (paperSize === 'A3') {
    baseW = A3_WIDTH_MM;
    baseH = A3_HEIGHT_MM;
  } else if (paperSize === 'Letter') {
    baseW = LETTER_WIDTH_MM;
    baseH = LETTER_HEIGHT_MM;
  } else if (paperSize === 'Legal') {
    baseW = LEGAL_WIDTH_MM;
    baseH = LEGAL_HEIGHT_MM;
  } else if (paperSize === 'custom') {
    baseW = Math.max(80, Math.min(1200, customWidthMm || A4_WIDTH_MM));
    baseH = Math.max(80, Math.min(1200, customHeightMm || A4_HEIGHT_MM));
  }

  if (orientation === 'landscape') {
    return {
      widthMm: Math.max(baseW, baseH),
      heightMm: Math.min(baseW, baseH),
    };
  }
  return {
    widthMm: Math.min(baseW, baseH),
    heightMm: Math.max(baseW, baseH),
  };
}

export const STARTER_CUSTOM_FIELD_PRESETS: Array<
  Omit<CustomFieldDefinition, 'id' | 'order'>
> = [
  {
    key: 'price',
    label: 'Price',
    labelAr: 'السعر',
    type: 'currency',
    currencySymbol: '$',
    required: false,
    visible: true,
    showInCatalogPrint: true,
  },
  {
    key: 'wholesale_price',
    label: 'Wholesale Price',
    labelAr: 'سعر الجملة',
    type: 'currency',
    currencySymbol: '$',
    required: false,
    visible: true,
    showInCatalogPrint: false,
  },
  {
    key: 'manufacturer',
    label: 'Manufacturer',
    labelAr: 'الشركة المصنعة',
    type: 'text',
    required: false,
    visible: true,
    showInCatalogPrint: false,
  },
  {
    key: 'country_origin',
    label: 'Country of Origin',
    labelAr: 'بلد المنشأ',
    type: 'text',
    required: false,
    visible: true,
    showInCatalogPrint: false,
  },
  {
    key: 'sku',
    label: 'SKU',
    labelAr: 'رقم الصنف',
    type: 'text',
    required: false,
    visible: true,
    showInCatalogPrint: false,
  },
  {
    key: 'pack_size',
    label: 'Pack Size',
    labelAr: 'حجم العبوة',
    type: 'text',
    required: false,
    visible: true,
    showInCatalogPrint: true,
  },
  {
    key: 'notes',
    label: 'Notes',
    labelAr: 'ملاحظات',
    type: 'textarea',
    required: false,
    visible: true,
    showInCatalogPrint: false,
  },
];

export function getWorkspaceDimensionsMm(
  pageSize: WorkspacePageSize,
  orientation: WorkspaceOrientation,
  customWidthMm?: number,
  customHeightMm?: number
): { widthMm: number; heightMm: number } {
  const baseW =
    pageSize === 'A3'
      ? A3_WIDTH_MM
      : pageSize === 'A4'
        ? A4_WIDTH_MM
        : customWidthMm || A3_WIDTH_MM;
  const baseH =
    pageSize === 'A3'
      ? A3_HEIGHT_MM
      : pageSize === 'A4'
        ? A4_HEIGHT_MM
        : customHeightMm || A3_HEIGHT_MM;

  if (orientation === 'landscape') {
    return {
      widthMm: Math.max(baseW, baseH),
      heightMm: Math.min(baseW, baseH),
    };
  }
  return {
    widthMm: Math.min(baseW, baseH),
    heightMm: Math.max(baseW, baseH),
  };
}

export function createDefaultWorkspace(
  id: string,
  name = 'UMCO Product Overview Sheet',
  overrides: Partial<ProductOverviewWorkspace> = {}
): ProductOverviewWorkspace {
  const now = new Date().toISOString();
  const pageSize = overrides.pageSize || 'A3';
  const orientation = overrides.orientation || 'portrait';
  const defaultCols =
    pageSize === 'A3'
      ? orientation === 'landscape'
        ? 8
        : 6
      : orientation === 'landscape'
        ? 5
        : 4;

  return {
    id,
    name,
    pageSize,
    orientation,
    customWidthMm: overrides.customWidthMm ?? A3_WIDTH_MM,
    customHeightMm: overrides.customHeightMm ?? A3_HEIGHT_MM,
    layoutMode: overrides.layoutMode || 'cards',
    pageDistribution: overrides.pageDistribution || 'single-page',
    selectionMode: overrides.selectionMode || 'all',
    selectedProductIds: overrides.selectedProductIds || [],
    excludedProductIds: overrides.excludedProductIds || [],
    duplicatedCards: overrides.duplicatedCards || [],
    pageBackgrounds: overrides.pageBackgrounds || {},
    ordering: {
      mode: 'form-priority',
      formPriority: [
        'Cream',
        'Gel',
        'Ointment',
        'Lotion',
        'Spray',
        'Drops',
        'Solution',
        'Syrup',
        'Tablets',
        'Capsules',
      ],
      categoryPriority: [
        'Dermatology & Skin Care',
        'Pediatric Skin Care',
        'Anorectal & Proctology',
        'Musculoskeletal & Analgesics',
        'Oral & Dental Care',
        'Gynecology & Intimate Care',
      ],
      secondarySort: 'productName',
      manualProductIds: [],
      ...(overrides.ordering || {}),
    },
    planningGrid: {
      enabled: false,
      showGuideLinesInEditor: true,
      hideGuidesOnExport: true,
      columns: defaultCols,
      rows: 8,
      horizontalGapMm: 2.5,
      verticalGapMm: 2.5,
      cellWidthMm: null,
      cellHeightMm: null,
      innerPaddingMm: 2,
      cellAlign: 'stretch',
      ...(overrides.planningGrid || {}),
    },
    design: {
      backgroundMode: 'solid',
      backgroundColor: '#ffffff',
      backgroundImageUrl: '',
      backgroundFit: 'cover',
      backgroundOpacity: 1,
      marginsMm: { top: 7, right: 7, bottom: 7, left: 7 },
      showHeader: true,
      headerTitle: 'منتجات يمكو فارم للعناية بالصحة والجلد — نظرة شاملة',
      headerSubtitle: 'UMCO PHARM Complete Pharmaceutical Product Overview',
      showLogo: true,
      logoUrl: '',
      logoPosition: 'left',
      logoHeightMm: 11,
      showFooter: true,
      footerText:
        "UMCO PHARM • Email: umco.medical@gmail.com • Hadda Zone - Sana'a - Yemen • Tel: +967-1414035",
      syncWithFullDesign: false,
      columns: defaultCols,
      cardGapMm: 2.4,
      cardPaddingMm: 2,
      imageDetailsGapMm: 1.5,
      imageHeightMm: pageSize === 'A3' ? 20 : 18,
      imageWidthMm: null,
      imagePosition: 'top',
      imageFit: 'contain',
      imageAlign: 'center',
      imagePaddingMm: 1,
      imageBoxBackgroundColor: 'transparent',
      imageBoxBorderWidthPx: 0,
      imageBoxBorderColor: '#e2e8f0',
      imageBoxBorderRadiusMm: 1.5,
      imageBoxShadow: 'none',
      detailsWidthPct: 62,
      cardMinHeightMm: null,
      productNamePt: 9.5,
      productNameWeight: '800',
      arabicNamePt: 7.5,
      arabicNameWeight: '700',
      dosageFormPt: 7,
      dosageFormWeight: '700',
      ingredientsPt: 6.5,
      ingredientQtyPt: 6.5,
      ingredientsWeight: '600',
      arabicDescPt: 7.2,
      arabicDescWeight: '500',
      arabicFontFamily: 'AbdoLineBold',
      englishFontFamily: 'KabelUltraBT',
      lineHeight: 1.32,
      paragraphSpacingMm: 0.8,
      englishDirection: 'ltr',
      arabicDirection: 'rtl',
      elementOrder: [
        'productName',
        'arabicName',
        'dosageForm',
        'ingredients',
        'arabicDescription',
      ],
      textAlign: 'center',
      titleColor: REFERENCE_RED,
      dosageColor: '#b91c1c',
      ingredientColor: '#111827',
      arabicDescColor: '#1e293b',
      textColor: '#111827',
      cardBackgroundColor: '#ffffff',
      cardBorderColor: '#cbd5e1',
      accentColor: REFERENCE_RED,
      borderWidthPx: 1,
      borderRadiusMm: 2.5,
      shadow: 'subtle',
      showProductName: true,
      showArabicName: true,
      showDosageForm: true,
      showIngredients: true,
      showArabicDescription: true,
      ...(overrides.design || {}),
    },
    cardOverrides: overrides.cardOverrides || {},
    createdAt: overrides.createdAt || now,
    updatedAt: overrides.updatedAt || now,
  };
}

export const BUILTIN_WORKSPACE_PRESETS = [
  {
    id: 'ws-preset-umco-classic',
    name: 'UMCO Classic',
    description: 'Signature UMCO red titles, centered product images, and balanced multi-column cards.',
    layoutMode: 'cards' as const,
    isBuiltin: true,
    design: {
      imagePosition: 'top' as const,
      cardBackgroundColor: '#ffffff',
      cardBorderColor: '#cbd5e1',
      titleColor: REFERENCE_RED,
      dosageColor: '#b91c1c',
      accentColor: REFERENCE_RED,
      shadow: 'subtle' as const,
      borderRadiusMm: 2.5,
      productNamePt: 9.5,
      arabicDescPt: 7.2,
      cardPaddingMm: 2,
      cardGapMm: 2.4,
    },
  },
  {
    id: 'ws-preset-compact',
    name: 'Compact Products',
    description: 'Tight spacing & concise cards designed to fit maximum UMCO items on one page cleanly.',
    layoutMode: 'compact' as const,
    isBuiltin: true,
    design: {
      imagePosition: 'top' as const,
      imageHeightMm: 14,
      cardPaddingMm: 1.4,
      cardGapMm: 1.8,
      imageDetailsGapMm: 0.9,
      productNamePt: 8.5,
      arabicNamePt: 6.8,
      dosageFormPt: 6.2,
      ingredientsPt: 5.8,
      ingredientQtyPt: 5.8,
      arabicDescPt: 6.5,
      shadow: 'none' as const,
      borderRadiusMm: 1.5,
    },
  },
  {
    id: 'ws-preset-image-focus',
    name: 'Image Focus',
    description: 'Side-by-side layout highlighting tall/large product packaging inside framed containers.',
    layoutMode: 'image-details' as const,
    isBuiltin: true,
    design: {
      imagePosition: 'side-by-side' as const,
      imageHeightMm: 28,
      imageBoxBackgroundColor: '#f8fafc',
      imageBoxBorderWidthPx: 1,
      imageBoxBorderColor: '#e2e8f0',
      imageBoxBorderRadiusMm: 2,
      imagePaddingMm: 2,
      detailsWidthPct: 62,
      textAlign: 'left' as const,
      cardPaddingMm: 2.4,
      shadow: 'medium' as const,
    },
  },
  {
    id: 'ws-preset-detailed',
    name: 'Detailed Product Layout',
    description: 'Grouped by pharmaceutical dosage form with prominent ingredients, concentrations, and Arabic notes.',
    layoutMode: 'grouped-form' as const,
    isBuiltin: true,
    design: {
      imagePosition: 'left' as const,
      imageHeightMm: 24,
      detailsWidthPct: 66,
      productNamePt: 10.5,
      ingredientsPt: 7.2,
      ingredientQtyPt: 7.2,
      arabicDescPt: 7.8,
      lineHeight: 1.42,
      textAlign: 'left' as const,
      shadow: 'subtle' as const,
    },
  },
];

export function createDefaultDisplaySettings(
  overrides: Partial<ProductDisplaySettings> = {}
): ProductDisplaySettings {
  return {
    uppercaseName: true,
    nameColor: '#d9242b',
    nameFontSizePt: 23,
    nameAlign: 'left',
    nameFontFamily: 'KabelUltraBT',
    showArabicName: false,
    arabicNameColor: '#1a1a1a',
    arabicNameFontSizePt: 11,
    showDosageForm: true,
    dosageColor: '#b8252b',
    dosageFontSizePt: 11.5,
    dosageFontWeight: '700',
    dosageMarginBottomMm: 1.4,
    showIngredients: true,
    ingredientFontSizePt: 9.5,
    ingredientColor: '#111111',
    ingredientLeaderStyle: 'dotted',
    ingredientLeaderColor: '#9ca3af',
    ingredientRowGapPx: 2,
    showArabicDescription: true,
    arabicDescFontSizePt: 12,
    arabicDescColor: '#141414',
    arabicDescAlign: 'center',
    arabicDescLineHeight: 1.45,
    arabicDescFontFamily: 'AbdoLineBold',
    alternativeFontSizePt: 9.2,
    alternativeColor: '#111111',
    alternativeFontWeight: '800',
    alternativeAlign: 'center',
    alternativeLineHeight: 1.32,
    elementOrder: ['productName', 'dosageForm', 'ingredients', 'arabicDescription'],
    hiddenElements: [],
    ...overrides,
  };
}

export function createDefaultFullDesign(): FullDesignSettings {
  return {
    enabled: false,
    fonts: {
      unifiedFontFamily: '',
      arabicGlobalFont: 'AbdoLineBold',
      englishGlobalFont: 'KabelUltraBT',
    },
    fontSizes: {
      productNamePt: 23,
      mainHeadingPt: 22.5,
      subHeadingPt: 11.5,
      ingredientNamePt: 9.5,
      ingredientQuantityPt: 9.5,
      arabicDescriptionPt: 12,
      otherTextPt: 9.2,
      footerTextPt: 8.2,
    },
    colors: {
      globalTextColor: '#111111',
      productNameColor: REFERENCE_RED,
      headingColor: REFERENCE_RED,
      arabicTextColor: '#141414',
      ingredientColor: '#111111',
    },
  };
}

export function createDefaultPageDesign(): PageDesignSettings {
  return {
    paperSize: 'A4',
    orientation: 'portrait',
    marginTopMm: 3.5,
    marginRightMm: 4,
    marginBottomMm: 3.5,
    marginLeftMm: 4,
    outerBorder: {
      visible: true,
      color: REFERENCE_RED,
      thicknessPx: 1.5,
      radiusMm: 7.5,
      style: 'solid',
    },
    innerGrid: {
      borderColor: '#1a1a1a',
      borderThicknessPx: 1,
      cornerRadiusMm: 7.5,
      packageFrameRadiusMm: 7.5,
      verticalLineColor: '#1a1a1a',
      rowSeparatorColor: '#1a1a1a',
      rowSeparatorStyle: 'solid',
    },
    columns: {
      packageWidthPct: 28,
      detailsWidthPct: 41,
      alternativeWidthPct: 31,
    },
    rowMode: 'equal',
    cellPaddingMm: 2.6,
    background: {
      mode: 'solid',
      color: '#ffffff',
      imageUrl: '',
      fit: 'cover',
      position: 'center center',
      opacity: 1,
      scale: 1,
    },
    colors: {
      primaryRed: REFERENCE_RED,
      headingColor: REFERENCE_RED,
      textColor: '#111111',
      separatorColor: '#1a1a1a',
      footerColor: REFERENCE_RED,
    },
    typography: {
      arabicHeadingFont: 'ThmanyahSerifDisplayBold',
      arabicBodyFont: 'AbdoLineBold',
      englishHeadingFont: 'KabelUltraBT',
      englishBodyFont: 'Cairo',
      defaultProductNameUppercase: true,
    },
    header: {
      visible: true,
      arabicTitle: 'منتجات يمكو فارم للعناية بالصحة والجلد',
      englishTitle: 'UMCO PHARM DERMATOLOGY & HEALTH CARE PRODUCTS',
      subtitle: '',
      showArabicTitle: true,
      showEnglishTitle: false,
      showSubtitle: false,
      showLogo: false,
      logoAssetUrl: '',
      logoPosition: 'left',
      logoHeightMm: 10,
      arabicFontFamily: 'ThmanyahSerifDisplayBold',
      arabicFontSizePt: 22.5,
      arabicColor: REFERENCE_RED,
      englishFontFamily: 'KabelUltraBT',
      englishFontSizePt: 11,
      englishColor: '#1a1a1a',
      subtitleFontSizePt: 9.5,
      subtitleColor: '#4b5563',
      alignment: 'center',
      heightMm: 16,
      marginTopMm: 2,
      marginBottomMm: 1.5,
    },
    columnHeadings: {
      visible: true,
      packageLabel: 'Package',
      detailsLabel: 'Details',
      alternativeLabel: 'Alternative',
      fontFamily: 'Cairo',
      fontSizePt: 10.2,
      color: '#111111',
      lineColor: '#1a1a1a',
      lineWidthPx: 1,
      heightMm: 6.5,
      archRadiusMm: 7.5,
    },
    footer: {
      visible: true,
      separatorVisible: true,
      separatorColor: REFERENCE_RED,
      separatorWidthPx: 2,
      showDecorativeDots: true,
      pageNumberBadge: {
        visible: true,
        format: 'two-digit',
        startNumber: 1,
        borderColor: REFERENCE_RED,
        backgroundColor: '#ffffff',
        textColor: '#111111',
        shape: 'octagon',
      },
      items: [
        {
          id: 'footer-email',
          type: 'email',
          label: 'Email:',
          value: 'umco.medical@gmail.com',
          icon: 'mail',
          visible: true,
          column: 'left',
        },
        {
          id: 'footer-branch',
          type: 'branch',
          label: "Sana'a Branch:",
          value: '+967 773335372 | 776666676',
          icon: 'building',
          visible: true,
          column: 'left',
        },
        {
          id: 'footer-address',
          type: 'address',
          label: '',
          value: "Hadda Zone - Sana'a -Yemen",
          icon: 'pin',
          visible: true,
          column: 'right',
        },
        {
          id: 'footer-tel',
          type: 'phone',
          label: 'Tel:',
          value: '+967-1414035  -01-414025',
          icon: 'smartphone',
          visible: true,
          column: 'right',
        },
      ],
      textColor: REFERENCE_RED,
      iconColor: REFERENCE_RED,
      fontSizePt: 8.2,
      iconSizePx: 11,
      spacingMm: 1.5,
      alignment: 'spread',
      showLogo: true,
      logoMode: 'umco-badge',
      logoArabicText: 'يمكو فارم',
      logoEnglishText: 'UMCO PHARM',
      logoBadgeColor: REFERENCE_RED,
      logoCustomUrl: '',
      heightMm: 22,
    },
    fullDesign: createDefaultFullDesign(),
  };
}

export function createDemoProducts(nowIso: string): Product[] {
  return [
    {
      id: 'prod-demo-mela',
      productName: 'MELA',
      productNameArabic: 'ميلا كريم',
      dosageForm: 'CREAM',
      productImages: [
        {
          id: 'img-mela-1',
          assetId: 'demo-mela',
          url: '/api/assets/demo/mela-package.png',
          fit: 'contain',
          positionX: 50,
          positionY: 50,
          scale: 1,
          paddingMm: 3,
          widthPct: 100,
          heightPct: 100,
          alt: 'MELA Cream Package',
        },
      ],
      activeIngredients: [
        { id: 'ing-mela-1', name: 'Hydroquinone', amount: '20', unit: 'mg' },
        { id: 'ing-mela-2', name: 'Tretinoin', amount: '0.25', unit: 'mg' },
        { id: 'ing-mela-3', name: 'Mometasone Furoate', amount: '1', unit: 'mg' },
      ],
      arabicDescription: 'كريم لتبييض وتفتيح البشرة',
      alternatives: Array.from({ length: 6 }, (_, i) => ({
        id: `alt-mela-${i + 1}`,
        name: `Alternative name ${i + 1}`,
        isDemo: true,
      })),
      displaySettings: createDefaultDisplaySettings({
        uppercaseName: true,
        nameColor: '#d0242c',
        dosageColor: '#b42c30',
      }),
      isDemo: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'prod-demo-gentacin',
      productName: 'GENTACIN',
      productNameArabic: 'جنتاسين كريم',
      dosageForm: 'CREAM',
      productImages: [
        {
          id: 'img-gentacin-1',
          assetId: 'demo-gentacin',
          url: '/api/assets/demo/gentacin-package.png',
          fit: 'contain',
          positionX: 50,
          positionY: 50,
          scale: 1,
          paddingMm: 3,
          widthPct: 100,
          heightPct: 100,
          alt: 'GENTACIN Cream Package',
        },
      ],
      activeIngredients: [
        { id: 'ing-gentacin-1', name: 'Gentaycin', amount: '0.3', unit: '%' },
      ],
      arabicDescription: 'كريم مضاد للبكتيريا\nوالالتهابات الجلدية',
      alternatives: Array.from({ length: 4 }, (_, i) => ({
        id: `alt-gentacin-${i + 1}`,
        name: `Alternative name ${i + 1}`,
        isDemo: true,
      })),
      displaySettings: createDefaultDisplaySettings({
        uppercaseName: true,
        nameColor: '#e45c24',
        dosageColor: '#eab308',
      }),
      isDemo: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'prod-demo-neproct',
      productName: 'Neproct',
      productNameArabic: 'نيبروكت كريم',
      dosageForm: 'CREAM',
      productImages: [
        {
          id: 'img-neproct-1',
          assetId: 'demo-neproct',
          url: '/api/assets/demo/neproct-package.png',
          fit: 'contain',
          positionX: 50,
          positionY: 50,
          scale: 1,
          paddingMm: 3,
          widthPct: 100,
          heightPct: 100,
          alt: 'Neproct Cream Package',
        },
      ],
      activeIngredients: [
        { id: 'ing-neproct-1', name: 'Hydrocortisone', amount: '0.5', unit: '%' },
        { id: 'ing-neproct-2', name: 'Cinchocaine HCL', amount: '0.5', unit: '%' },
      ],
      arabicDescription: 'لعلاج البواسير\nالشق الشرجي\nالحكة الشرجية',
      alternatives: Array.from({ length: 3 }, (_, i) => ({
        id: `alt-neproct-${i + 1}`,
        name: `Alternative name ${i + 1}`,
        isDemo: true,
      })),
      displaySettings: createDefaultDisplaySettings({
        uppercaseName: false,
        nameColor: '#dc2428',
        dosageColor: '#65a30d',
      }),
      isDemo: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'prod-demo-adapalen',
      productName: 'ADAPALEN',
      productNameArabic: 'أدابالين جل',
      dosageForm: 'Gel',
      productImages: [
        {
          id: 'img-adapalen-1',
          assetId: 'demo-adapalen',
          url: '/api/assets/demo/adapalen-package.png',
          fit: 'contain',
          positionX: 50,
          positionY: 50,
          scale: 1,
          paddingMm: 3,
          widthPct: 100,
          heightPct: 100,
          alt: 'ADAPALEN Gel Package',
        },
      ],
      activeIngredients: [
        { id: 'ing-adapalen-1', name: 'Adapalene', amount: '0.1', unit: '%' },
      ],
      arabicDescription: 'لعلاج حب الشباب',
      alternatives: Array.from({ length: 6 }, (_, i) => ({
        id: `alt-adapalen-${i + 1}`,
        name: `Alternative name ${i + 1}`,
        isDemo: true,
      })),
      displaySettings: createDefaultDisplaySettings({
        uppercaseName: true,
        nameColor: '#141418',
        dosageColor: '#f59e0b',
      }),
      isDemo: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function createDemoProject(id = 'proj-umco-demo'): CatalogProject {
  const now = new Date().toISOString();
  const products = createDemoProducts(now);
  return {
    id,
    name: 'UMCO Dermatology Catalog (Demo)',
    description: 'Reference demonstration catalog featuring MELA, GENTACIN, Neproct, and ADAPALEN.',
    version: '1.0.0',
    isDemo: true,
    design: createDefaultPageDesign(),
    products,
    pages: [
      {
        id: 'page-demo-1',
        name: 'Dermatology Page 1',
        placements: products.map((p, idx) => ({
          placementId: `plc-demo-${idx + 1}`,
          productId: p.id,
          rowHeightMm: null,
        })),
        pageNumberOverride: null,
        designOverride: null,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export function createEmptyProject(id: string, name: string): CatalogProject {
  const now = new Date().toISOString();
  return {
    id,
    name,
    description: 'Clean pharmaceutical catalog project',
    version: '1.2.0',
    isDemo: false,
    design: createDefaultPageDesign(),
    products: [],
    pages: [
      {
        id: `page-${Date.now()}`,
        name: 'Page 1',
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      },
    ],
    customFieldDefinitions: [],
    createdAt: now,
    updatedAt: now,
  };
}
