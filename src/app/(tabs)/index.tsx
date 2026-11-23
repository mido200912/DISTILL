import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Target } from 'lucide-react-native';
import { EmptyState } from '@/components/empty-state';
import { ThemedText } from '@/components/themed-text';
import { useThemeStore } from '@/stores/use-theme-store';
import { SPACING } from '@/theme';

export default function TodayScreen() {
  const { colors, isRTL } = useThemeStore();

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg.primary }]}
    >
      <View style={styles.content}>
        <ThemedText variant="display">DISTILL</ThemedText>
        <EmptyState
          icon={<Target color={colors.accent.focus} size={28} strokeWidth={1.75} />}
          label={isRTL ? 'قاعدة 1 + 2' : '1 + 2 RULE'}
          title={
            isRTL ? 'اختر أولويتك الأساسية اليوم' : 'Set Today’s Daily Highlight'
          }
          description={
            isRTL
              ? 'هدف واحد أساسي ومهمتان ثانويتان مع هامش راحة 20%.'
              : 'One non-negotiable highlight, two secondary tasks, and an automatic 20% buffer.'
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: SPACING.base,
    gap: SPACING.xl,
  },
});
