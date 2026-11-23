import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Shield } from 'lucide-react-native';
import { EmptyState } from '@/components/empty-state';
import { ThemedText } from '@/components/themed-text';
import { useThemeStore } from '@/stores/use-theme-store';
import { SPACING } from '@/theme';

export default function ShieldScreen() {
  const { colors, isRTL } = useThemeStore();

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg.primary }]}
    >
      <View style={styles.content}>
        <ThemedText variant="display">
          {isRTL ? 'الدرع' : 'Shield'}
        </ThemedText>
        <EmptyState
          icon={<Shield color={colors.accent.focus} size={28} strokeWidth={1.75} />}
          label={isRTL ? 'حماية التركيز' : 'ANTI-SCROLLING ENGINE'}
          title={isRTL ? 'لا توجد قواعد مفعلة بعد' : 'No Shield Rules Configured'}
          description={
            isRTL
              ? 'أضف التطبيقات المشتتة لتفعيل التوقف لـ 10 ثوانٍ وحظر الريلز والشورتس.'
              : 'Add distracting apps to enable 10-second friction pauses and surgical Reels/Shorts blocking.'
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
