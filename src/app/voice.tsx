import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { useThemeStore } from '@/stores/use-theme-store';
import { SPACING } from '@/theme';

export default function VoicePlanModalScreen() {
  const { colors } = useThemeStore();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg.glass }]}>
      <View style={styles.center}>
        <ThemedText variant="label" colorRole="ai">
          VOICE-TO-PLAN AI
        </ThemedText>
        <ThemedText variant="title">Speak in Arabic or English</ThemedText>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    gap: SPACING.sm,
  },
});
