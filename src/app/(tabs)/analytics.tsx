import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarChart3 } from 'lucide-react-native';
import { EmptyState } from '@/components/empty-state';
import { ThemedText } from '@/components/themed-text';
import { useThemeStore } from '@/stores/use-theme-store';
import { SPACING } from '@/theme';

export default function AnalyticsScreen() {
  const { colors, isRTL } = useThemeStore();

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg.primary }]}
    >
      <View style={styles.content}>
        <ThemedText variant="display">
          {isRTL ? 'الإحصاءات' : 'Insights'}
        </ThemedText>
        <EmptyState
          icon={<BarChart3 color={colors.text.secondary} size={28} strokeWidth={1.75} />}
          label={isRTL ? 'الاستخدام والتركيز' : 'USAGE & FOCUS TELEMETRY'}
          title={isRTL ? 'لا توجد بيانات اليوم بعد' : 'Clean Slate Today'}
          description={
            isRTL
              ? 'ستظهر هنا إحصاءات الريلز المحظورة وجلسات التركيز والتوقفات الناجحة.'
              : 'Reels blocked, friction pauses won, and deep focus sessions will appear here.'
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
