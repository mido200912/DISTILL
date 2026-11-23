import React from 'react';
import { StyleSheet, View, type ViewStyle, type StyleProp } from 'react-native';
import { useThemeStore } from '@/stores/use-theme-store';
import { RADIUS, SPACING } from '@/theme';
import { ThemedText } from './themed-text';

export interface EmptyStateProps {
  label: string;
  title: string;
  description: string;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({
  label,
  title,
  description,
  icon,
  style,
}: EmptyStateProps) {
  const { colors } = useThemeStore();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.bg.surface,
          borderColor: colors.border.subtle,
        },
        style,
      ]}
    >
      {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
      <ThemedText variant="label" colorRole="muted">
        {label}
      </ThemedText>
      <ThemedText variant="title" style={styles.centerText}>
        {title}
      </ThemedText>
      <ThemedText
        variant="subhead"
        colorRole="secondary"
        style={styles.centerText}
      >
        {description}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconWrap: {
    marginBottom: SPACING.xs,
  },
  centerText: {
    textAlign: 'center',
  },
});
