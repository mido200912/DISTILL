import type { TextStyle } from 'react-native';

export const FONT_FAMILIES = {
  latin: {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semibold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
  },
  arabic: {
    regular: 'Cairo_400Regular',
    medium: 'Cairo_500Medium',
    semibold: 'Cairo_600SemiBold',
    bold: 'Cairo_700Bold',
  },
} as const;

export type TypographyVariant =
  | 'display'
  | 'title'
  | 'headline'
  | 'body'
  | 'subhead'
  | 'caption'
  | 'label';

export function getTypography(isRTL: boolean): Record<TypographyVariant, TextStyle> {
  const family = isRTL ? FONT_FAMILIES.arabic : FONT_FAMILIES.latin;
  const lineHeightScale = isRTL ? 1.15 : 1;

  return {
    display: {
      fontFamily: family.bold,
      fontSize: 32,
      lineHeight: Math.round(38 * lineHeightScale),
      letterSpacing: isRTL ? 0 : -0.6,
    },
    title: {
      fontFamily: family.semibold,
      fontSize: 22,
      lineHeight: Math.round(28 * lineHeightScale),
      letterSpacing: isRTL ? 0 : -0.35,
    },
    headline: {
      fontFamily: family.semibold,
      fontSize: 17,
      lineHeight: Math.round(23 * lineHeightScale),
      letterSpacing: isRTL ? 0 : -0.2,
    },
    body: {
      fontFamily: family.regular,
      fontSize: 16,
      lineHeight: Math.round(23 * lineHeightScale),
    },
    subhead: {
      fontFamily: family.medium,
      fontSize: 14,
      lineHeight: Math.round(20 * lineHeightScale),
    },
    caption: {
      fontFamily: family.regular,
      fontSize: 12,
      lineHeight: Math.round(17 * lineHeightScale),
    },
    label: {
      fontFamily: family.semibold,
      fontSize: 11,
      lineHeight: Math.round(15 * lineHeightScale),
      letterSpacing: isRTL ? 0 : 0.8,
      textTransform: isRTL ? 'none' : 'uppercase',
    },
  };
}
