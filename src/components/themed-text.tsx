import React from 'react';
import { Text, type TextProps } from 'react-native';
import { useThemeStore } from '@/stores/use-theme-store';
import { getDirectionalTextStyle, type TypographyVariant } from '@/theme';

export type TextColorRole = 'primary' | 'secondary' | 'muted' | 'focus' | 'ai' | 'success' | 'warning' | 'danger';

export interface ThemedTextProps extends TextProps {
  variant?: TypographyVariant;
  colorRole?: TextColorRole;
  autoDirection?: boolean;
}

export function ThemedText({
  variant = 'body',
  colorRole = 'primary',
  autoDirection = false,
  style,
  children,
  ...rest
}: ThemedTextProps) {
  const { colors, typography, isRTL } = useThemeStore();

  const resolvedColor = (() => {
    switch (colorRole) {
      case 'primary':
        return colors.text.primary;
      case 'secondary':
        return colors.text.secondary;
      case 'muted':
        return colors.text.muted;
      case 'focus':
        return colors.accent.focus;
      case 'ai':
        return colors.accent.ai;
      case 'success':
        return colors.status.success;
      case 'warning':
        return colors.status.warning;
      case 'danger':
        return colors.status.danger;
    }
  })();

  const directionalStyle =
    autoDirection && typeof children === 'string'
      ? getDirectionalTextStyle(children, isRTL)
      : undefined;

  return (
    <Text
      style={[typography[variant], { color: resolvedColor }, directionalStyle, style]}
      {...rest}
    >
      {children}
    </Text>
  );
}
