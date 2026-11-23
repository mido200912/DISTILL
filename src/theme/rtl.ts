import type { TextStyle } from 'react-native';

export type AppLanguage = 'en' | 'ar';
export type LanguagePreference = 'system' | AppLanguage;
export type TextDirection = 'ltr' | 'rtl';

const ARABIC_CHAR_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN_CHAR_REGEX = /[A-Za-z]/;

/**
 * Detects natural base script direction by scanning the first strong
 * directional character. Handles Arabic, Egyptian dialect, English,
 * and mixed code-switching strings gracefully.
 */
export function detectTextDirection(
  text: string,
  fallback: TextDirection = 'ltr',
): TextDirection {
  if (!text || text.trim().length === 0) {
    return fallback;
  }

  for (const ch of text) {
    if (ARABIC_CHAR_REGEX.test(ch)) {
      return 'rtl';
    }
    if (LATIN_CHAR_REGEX.test(ch)) {
      return 'ltr';
    }
  }

  return fallback;
}

export function resolveAppLanguage(
  preference: LanguagePreference,
  deviceLocale?: string | null,
): AppLanguage {
  if (preference === 'ar' || preference === 'en') {
    return preference;
  }
  const normalized = (deviceLocale ?? '').toLowerCase();
  return normalized.startsWith('ar') ? 'ar' : 'en';
}

export function getDirectionalTextStyle(
  text: string,
  appIsRTL: boolean,
): Pick<TextStyle, 'writingDirection' | 'textAlign'> {
  const dir = detectTextDirection(text, appIsRTL ? 'rtl' : 'ltr');
  return {
    writingDirection: dir,
    textAlign: dir === 'rtl' ? 'right' : 'left',
  };
}

/**
 * Returns flexDirection aligned to the active layout direction.
 */
export function getRowDirection(isRTL: boolean): 'row' | 'row-reverse' {
  return isRTL ? 'row-reverse' : 'row';
}
