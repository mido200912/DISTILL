import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useThemeStore } from '@/stores/use-theme-store';
import { RADIUS } from '@/theme';

const BAR_WEIGHTS = [
  0.28, 0.42, 0.58, 0.72, 0.54, 0.86, 0.96, 0.68, 1.0, 0.78, 0.94, 0.66, 0.84,
  0.52, 0.7, 0.44, 0.34,
] as const;

const WAVE_EASE = Easing.bezier(0.23, 1, 0.32, 1);

interface WaveBarProps {
  level: number;
  weight: number;
  isRecording: boolean;
  color: string;
  idleColor: string;
}

function WaveBar({
  level,
  weight,
  isRecording,
  color,
  idleColor,
}: WaveBarProps) {
  const reducedMotion = useReducedMotion();
  const scaleY = useSharedValue(0.14);

  useEffect(() => {
    const target = isRecording
      ? Math.max(0.14, Math.min(1, level * weight * 1.15))
      : 0.14;

    if (reducedMotion) {
      scaleY.set(target);
    } else {
      scaleY.set(withTiming(target, { duration: 110, easing: WAVE_EASE }));
    }
  }, [level, weight, isRecording, reducedMotion, scaleY]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: scaleY.get() }],
  }));

  return (
    <Animated.View
      style={[
        styles.bar,
        { backgroundColor: isRecording ? color : idleColor },
        barStyle,
      ]}
    />
  );
}

export interface WaveformVisualizerProps {
  level: number;
  isRecording: boolean;
}

export function WaveformVisualizer({
  level,
  isRecording,
}: WaveformVisualizerProps) {
  const { colors } = useThemeStore();

  return (
    <View style={styles.container} accessibilityElementsHidden>
      {BAR_WEIGHTS.map((weight, idx) => (
        <WaveBar
          key={idx}
          level={level}
          weight={weight}
          isRecording={isRecording}
          color={colors.accent.ai}
          idleColor={colors.border.strong}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bar: {
    width: 4,
    height: 56,
    borderRadius: RADIUS.full,
  },
});
