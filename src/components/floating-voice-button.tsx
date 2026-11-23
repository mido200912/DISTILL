import React from 'react';
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mic } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { getPlannerCopy } from '@/features/planner/copy';
import { useThemeStore } from '@/stores/use-theme-store';
import { RADIUS, SHADOWS, SPACING } from '@/theme';

const TAB_BAR_OFFSET = 72;

export function FloatingVoiceButton() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isRTL, language } = useThemeStore();
  const copy = getPlannerCopy(language);

  return (
    <PressableScale
      testID="floating-voice-mic-button"
      accessibilityLabel={copy.voiceA11yLabel}
      haptic="light"
      scaleTo={0.94}
      onPress={() => router.push('/voice')}
      style={[
        styles.button,
        {
          backgroundColor: colors.accent.ai,
          bottom: insets.bottom + TAB_BAR_OFFSET,
          right: isRTL ? undefined : SPACING.lg,
          left: isRTL ? SPACING.lg : undefined,
          boxShadow: SHADOWS.floating,
        },
      ]}
    >
      <Mic color="#FFFFFF" size={24} strokeWidth={2} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 40,
  },
});
