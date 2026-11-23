import { describe, expect, it, beforeEach } from 'vitest';
import { createMemoryKVStore, setKVStoreAdapter } from '@/data/storage/kv-store';
import {
  DISTILL_COLORS,
  detectTextDirection,
  getDirectionalTextStyle,
  resolveAppLanguage,
} from '@/theme';
import { useThemeStore } from '@/stores/use-theme-store';

describe('DISTILL Brand Tokens & RTL / Bilingual Support', () => {
  beforeEach(() => {
    setKVStoreAdapter(createMemoryKVStore());
  });

  it('matches exact DISTILL Dark & Light brand hex tokens', () => {
    expect(DISTILL_COLORS.dark.bg.primary).toBe('#0A0A0A');
    expect(DISTILL_COLORS.dark.bg.surface).toBe('#141414');
    expect(DISTILL_COLORS.dark.bg.elevated).toBe('#1C1C1E');
    expect(DISTILL_COLORS.dark.bg.glass).toBe('rgba(20, 20, 20, 0.78)');
    expect(DISTILL_COLORS.dark.accent.focus).toBe('#C41E3A');
    expect(DISTILL_COLORS.dark.accent.ai).toBe('#A855F7');
    expect(DISTILL_COLORS.dark.overlay.friction).toBe('#000000');

    expect(DISTILL_COLORS.light.bg.primary).toBe('#FFFFFF');
    expect(DISTILL_COLORS.light.bg.surface).toBe('#F5F5F7');
    expect(DISTILL_COLORS.light.accent.focus).toBe('#B91C32');
    expect(DISTILL_COLORS.light.accent.ai).toBe('#9333EA');
    expect(DISTILL_COLORS.light.overlay.friction).toBe('#000000');
  });

  it('detects Arabic, Egyptian code-switching, English, and punctuation-only strings', () => {
    expect(detectTextDirection('مذاكرة React Native hooks')).toBe('rtl');
    expect(detectTextDirection('Ship Kotlin Shield module اليوم')).toBe('ltr');
    expect(detectTextDirection('1234 — !!!', 'rtl')).toBe('rtl');
    expect(detectTextDirection('', 'ltr')).toBe('ltr');

    expect(getDirectionalTextStyle('تجهيز العرض التقديمي', false)).toEqual({
      writingDirection: 'rtl',
      textAlign: 'right',
    });
  });

  it('hydrates Dark Mode by default and toggles Arabic RTL cleanly', () => {
    useThemeStore.getState().hydrate('light', 'en-US');
    expect(useThemeStore.getState().mode).toBe('dark');
    expect(useThemeStore.getState().isRTL).toBe(false);

    useThemeStore.getState().setLanguagePreference('ar');
    expect(useThemeStore.getState().isRTL).toBe(true);
    expect(useThemeStore.getState().typography.body.fontFamily).toBe(
      'Cairo_400Regular',
    );

    expect(resolveAppLanguage('system', 'ar-EG')).toBe('ar');
    expect(resolveAppLanguage('system', 'en-US')).toBe('en');
  });
});
