import { create } from 'zustand';
import { getKVStore, KV_KEYS } from '@/data/storage/kv-store';
import {
  DISTILL_COLORS,
  getTypography,
  resolveAppLanguage,
  type AppLanguage,
  type DistillColorPalette,
  type LanguagePreference,
  type ThemeMode,
  type ThemePreference,
  type TypographyVariant,
} from '@/theme';
import type { TextStyle } from 'react-native';

export interface ThemeState {
  preference: ThemePreference;
  mode: ThemeMode;
  colors: DistillColorPalette;
  languagePreference: LanguagePreference;
  language: AppLanguage;
  isRTL: boolean;
  typography: Record<TypographyVariant, TextStyle>;
  hydrate: (
    systemScheme?: 'dark' | 'light' | null,
    deviceLocale?: string | null,
  ) => void;
  setThemePreference: (
    preference: ThemePreference,
    systemScheme?: 'dark' | 'light' | null,
  ) => void;
  setLanguagePreference: (
    preference: LanguagePreference,
    deviceLocale?: string | null,
  ) => void;
}

function resolveMode(
  preference: ThemePreference,
  systemScheme?: 'dark' | 'light' | null,
): ThemeMode {
  if (preference === 'dark' || preference === 'light') {
    return preference;
  }
  return systemScheme === 'light' ? 'light' : 'dark';
}

export const useThemeStore = create<ThemeState>((set) => ({
  preference: 'dark',
  mode: 'dark',
  colors: DISTILL_COLORS.dark,
  languagePreference: 'system',
  language: 'en',
  isRTL: false,
  typography: getTypography(false),

  hydrate: (systemScheme, deviceLocale) => {
    const kv = getKVStore();
    const savedTheme = kv.getString(KV_KEYS.THEME_PREFERENCE) as
      | ThemePreference
      | undefined;
    const savedLang = kv.getString(KV_KEYS.LANGUAGE_PREFERENCE) as
      | LanguagePreference
      | undefined;

    const preference: ThemePreference =
      savedTheme === 'dark' || savedTheme === 'light' || savedTheme === 'system'
        ? savedTheme
        : 'dark';
    const languagePreference: LanguagePreference =
      savedLang === 'en' || savedLang === 'ar' || savedLang === 'system'
        ? savedLang
        : 'system';

    const mode = resolveMode(preference, systemScheme);
    const language = resolveAppLanguage(languagePreference, deviceLocale);
    const isRTL = language === 'ar';

    set({
      preference,
      mode,
      colors: DISTILL_COLORS[mode],
      languagePreference,
      language,
      isRTL,
      typography: getTypography(isRTL),
    });
  },

  setThemePreference: (preference, systemScheme) => {
    getKVStore().set(KV_KEYS.THEME_PREFERENCE, preference);
    const mode = resolveMode(preference, systemScheme);
    set({
      preference,
      mode,
      colors: DISTILL_COLORS[mode],
    });
  },

  setLanguagePreference: (languagePreference, deviceLocale) => {
    getKVStore().set(KV_KEYS.LANGUAGE_PREFERENCE, languagePreference);
    const language = resolveAppLanguage(languagePreference, deviceLocale);
    const isRTL = language === 'ar';
    set({
      languagePreference,
      language,
      isRTL,
      typography: getTypography(isRTL),
    });
  },
}));
