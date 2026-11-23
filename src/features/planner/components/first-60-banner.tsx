import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ShieldAlert, ArrowRight, ArrowLeft } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { getPlannerCopy } from '@/features/planner/copy';
import { useThemeStore } from '@/stores/use-theme-store';
import { getRowDirection, RADIUS, SPACING } from '@/theme';

export interface First60BannerProps {
  wakeTime: string;
  isActive: boolean;
  onStartFirstStep: () => void;
}

export function First60Banner({
  wakeTime,
  isActive,
  onStartFirstStep,
}: First60BannerProps) {
  const { colors, isRTL, language } = useThemeStore();
  const copy = getPlannerCopy(language);

  if (!isActive) {
    return null;
  }

  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  return (
    <View
      testID="first-60-shield-banner"
      style={[
        styles.container,
        {
          backgroundColor: colors.accent.focusSoft,
          borderColor: colors.accent.focus,
        },
      ]}
    >
      <View style={[styles.headerRow, { flexDirection: getRowDirection(isRTL) }]}>
        <View style={[styles.titleGroup, { flexDirection: getRowDirection(isRTL) }]}>
          <ShieldAlert color={colors.accent.focus} size={18} strokeWidth={2} />
          <ThemedText variant="subhead" colorRole="focus">
            {copy.first60Title}
          </ThemedText>
        </View>
        <ThemedText variant="caption" colorRole="secondary" style={styles.tabular}>
          {copy.wakeLabel} {wakeTime}
        </ThemedText>
      </View>

      <ThemedText
        variant="caption"
        colorRole="secondary"
        style={{ textAlign: isRTL ? 'right' : 'left' }}
      >
        {copy.first60Body}
      </ThemedText>

      <PressableScale
        testID="first-60-start-step-btn"
        haptic="medium"
        onPress={onStartFirstStep}
        style={[
          styles.cta,
          {
            backgroundColor: colors.accent.focus,
            flexDirection: getRowDirection(isRTL),
          },
        ]}
      >
        <ThemedText variant="subhead" style={styles.ctaText}>
          {copy.first60Cta}
        </ThemedText>
        <ArrowIcon color="#FFFFFF" size={16} strokeWidth={2.2} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    gap: SPACING.sm,
  },
  headerRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  titleGroup: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  cta: {
    marginTop: SPACING.xs,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.base,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    minHeight: 44,
  },
  ctaText: {
    color: '#FFFFFF',
  },
});
