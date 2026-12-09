import type {
  FullDesignSettings,
  PageDesignSettings,
  Product,
  ProductCustomOverrideKey,
} from '../../../shared/types';
import { createDefaultFullDesign } from '../../../shared/defaults';

export interface ResolvedProductStyles {
  nameFontSizePt: number;
  nameColor: string;
  nameFontFamily: string;
  arabicNameFontSizePt: number;
  arabicNameColor: string;
  arabicNameFontFamily: string;
  dosageFontSizePt: number;
  dosageColor: string;
  dosageFontFamily: string;
  ingredientNameFontSizePt: number;
  ingredientNameColor: string;
  ingredientQtyFontSizePt: number;
  ingredientQtyColor: string;
  ingredientFontFamily: string;
  arabicDescFontSizePt: number;
  arabicDescColor: string;
  arabicDescFontFamily: string;
  alternativeFontSizePt: number;
  alternativeColor: string;
  alternativeFontFamily: string;
  overridden: Record<ProductCustomOverrideKey, boolean>;
}

export interface ResolvedHeaderStyles {
  arabicFontSizePt: number;
  arabicColor: string;
  arabicFontFamily: string;
  englishFontSizePt: number;
  englishColor: string;
  englishFontFamily: string;
  subtitleFontSizePt: number;
  subtitleColor: string;
  isCustomOverride: boolean;
}

export interface ResolvedColumnHeadingStyles {
  fontFamily: string;
  fontSizePt: number;
  color: string;
  isCustomOverride: boolean;
}

export interface ResolvedFooterStyles {
  fontSizePt: number;
  textColor: string;
  fontFamily: string;
  isCustomOverride: boolean;
}

export function getEffectiveFullDesign(
  design: PageDesignSettings
): FullDesignSettings {
  return design.fullDesign ?? createDefaultFullDesign();
}

export function resolveProductStyles(
  product: Product,
  design: PageDesignSettings
): ResolvedProductStyles {
  const ds = product.displaySettings;
  const fd = getEffectiveFullDesign(design);
  const fdEnabled = Boolean(fd.enabled);
  const ovMap = ds.customOverrides || {};

  const isOv = (key: ProductCustomOverrideKey): boolean =>
    Boolean(ovMap[key]);

  const overridden: Record<ProductCustomOverrideKey, boolean> = {
    productName: isOv('productName'),
    productNameArabic: isOv('productNameArabic'),
    dosageForm: isOv('dosageForm'),
    ingredients: isOv('ingredients'),
    ingredientQuantity: isOv('ingredientQuantity'),
    arabicDescription: isOv('arabicDescription'),
    alternatives: isOv('alternatives'),
    fonts: isOv('fonts'),
  };

  const unified = (fd.fonts.unifiedFontFamily || '').trim();
  const useGlobalFonts = fdEnabled && !overridden.fonts;

  const globalEnglish = unified || fd.fonts.englishGlobalFont || design.typography.englishHeadingFont;
  const globalArabic = unified || fd.fonts.arabicGlobalFont || design.typography.arabicBodyFont;
  const globalBodyEnglish = unified || fd.fonts.englishGlobalFont || design.typography.englishBodyFont;

  return {
    nameFontSizePt:
      fdEnabled && !overridden.productName
        ? fd.fontSizes.productNamePt
        : ds.nameFontSizePt,
    nameColor:
      fdEnabled && !overridden.productName
        ? fd.colors.productNameColor
        : ds.nameColor,
    nameFontFamily: useGlobalFonts
      ? globalEnglish
      : ds.nameFontFamily || design.typography.englishHeadingFont,

    arabicNameFontSizePt:
      fdEnabled && !overridden.productNameArabic
        ? Math.max(7, Number((fd.fontSizes.arabicDescriptionPt * 0.92).toFixed(1)))
        : ds.arabicNameFontSizePt,
    arabicNameColor:
      fdEnabled && !overridden.productNameArabic
        ? fd.colors.arabicTextColor
        : ds.arabicNameColor,
    arabicNameFontFamily: useGlobalFonts
      ? globalArabic
      : ds.arabicDescFontFamily || design.typography.arabicBodyFont,

    dosageFontSizePt:
      fdEnabled && !overridden.dosageForm
        ? fd.fontSizes.subHeadingPt
        : ds.dosageFontSizePt,
    dosageColor:
      fdEnabled && !overridden.dosageForm
        ? fd.colors.headingColor
        : ds.dosageColor,
    dosageFontFamily: useGlobalFonts
      ? globalEnglish
      : design.typography.englishHeadingFont,

    ingredientNameFontSizePt:
      fdEnabled && !overridden.ingredients
        ? fd.fontSizes.ingredientNamePt
        : ds.ingredientFontSizePt,
    ingredientNameColor:
      fdEnabled && !overridden.ingredients
        ? fd.colors.ingredientColor
        : ds.ingredientColor,

    ingredientQtyFontSizePt:
      fdEnabled && !overridden.ingredientQuantity
        ? fd.fontSizes.ingredientQuantityPt
        : ds.ingredientQtyFontSizePt ?? ds.ingredientFontSizePt,
    ingredientQtyColor:
      fdEnabled && !overridden.ingredientQuantity
        ? overridden.ingredients
          ? ds.ingredientColor
          : fd.colors.ingredientColor
        : ds.ingredientQtyColor ?? ds.ingredientColor,
    ingredientFontFamily: useGlobalFonts
      ? globalBodyEnglish
      : design.typography.englishBodyFont,

    arabicDescFontSizePt:
      fdEnabled && !overridden.arabicDescription
        ? fd.fontSizes.arabicDescriptionPt
        : ds.arabicDescFontSizePt,
    arabicDescColor:
      fdEnabled && !overridden.arabicDescription
        ? fd.colors.arabicTextColor
        : ds.arabicDescColor,
    arabicDescFontFamily: useGlobalFonts
      ? globalArabic
      : ds.arabicDescFontFamily || design.typography.arabicBodyFont,

    alternativeFontSizePt:
      fdEnabled && !overridden.alternatives
        ? fd.fontSizes.otherTextPt
        : ds.alternativeFontSizePt,
    alternativeColor:
      fdEnabled && !overridden.alternatives
        ? fd.colors.globalTextColor
        : ds.alternativeColor,
    alternativeFontFamily: useGlobalFonts
      ? globalBodyEnglish
      : design.typography.englishBodyFont,

    overridden,
  };
}

export function resolveHeaderStyles(
  design: PageDesignSettings
): ResolvedHeaderStyles {
  const fd = getEffectiveFullDesign(design);
  const h = design.header;
  const isCustomOverride = Boolean(h.useCustomOverride);
  if (!fd.enabled || isCustomOverride) {
    return {
      arabicFontSizePt: h.arabicFontSizePt,
      arabicColor: h.arabicColor,
      arabicFontFamily: h.arabicFontFamily,
      englishFontSizePt: h.englishFontSizePt,
      englishColor: h.englishColor,
      englishFontFamily: h.englishFontFamily,
      subtitleFontSizePt: h.subtitleFontSizePt,
      subtitleColor: h.subtitleColor,
      isCustomOverride,
    };
  }
  const unified = (fd.fonts.unifiedFontFamily || '').trim();
  return {
    arabicFontSizePt: fd.fontSizes.mainHeadingPt,
    arabicColor: fd.colors.headingColor,
    arabicFontFamily: unified || fd.fonts.arabicGlobalFont || h.arabicFontFamily,
    englishFontSizePt: Math.max(8, Number((fd.fontSizes.mainHeadingPt * 0.55).toFixed(1))),
    englishColor: fd.colors.headingColor,
    englishFontFamily: unified || fd.fonts.englishGlobalFont || h.englishFontFamily,
    subtitleFontSizePt: fd.fontSizes.subHeadingPt,
    subtitleColor: fd.colors.headingColor,
    isCustomOverride: false,
  };
}

export function resolveColumnHeadingStyles(
  design: PageDesignSettings
): ResolvedColumnHeadingStyles {
  const fd = getEffectiveFullDesign(design);
  const ch = design.columnHeadings;
  const isCustomOverride = Boolean(ch.useCustomOverride);
  if (!fd.enabled || isCustomOverride) {
    return {
      fontFamily: ch.fontFamily,
      fontSizePt: ch.fontSizePt,
      color: ch.color,
      isCustomOverride,
    };
  }
  const unified = (fd.fonts.unifiedFontFamily || '').trim();
  return {
    fontFamily: unified || fd.fonts.englishGlobalFont || ch.fontFamily,
    fontSizePt: Math.min(15, Math.max(7.5, Number((fd.fontSizes.subHeadingPt * 0.9).toFixed(1)))),
    color: fd.colors.globalTextColor,
    isCustomOverride: false,
  };
}

export function resolveFooterStyles(
  design: PageDesignSettings
): ResolvedFooterStyles {
  const fd = getEffectiveFullDesign(design);
  const ft = design.footer;
  const isCustomOverride = Boolean(ft.useCustomOverride);
  if (!fd.enabled || isCustomOverride) {
    return {
      fontSizePt: ft.fontSizePt,
      textColor: ft.textColor,
      fontFamily: "'Cairo', sans-serif",
      isCustomOverride,
    };
  }
  const unified = (fd.fonts.unifiedFontFamily || '').trim();
  return {
    fontSizePt: fd.fontSizes.footerTextPt,
    textColor: fd.colors.globalTextColor,
    fontFamily: unified || fd.fonts.englishGlobalFont || "'Cairo', sans-serif",
    isCustomOverride: false,
  };
}
