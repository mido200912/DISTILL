import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Check, Pause, Play, Square, X } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import {
  createFocusTimerState,
  finishFocusTimer,
  formatClockSeconds,
  formatDurationLabel,
  getPlannerCopy,
  getTimerProgress,
  pauseFocusTimer,
  POMODORO_PRESETS,
  selectPomodoroPreset,
  startOrResumeFocusTimer,
  switchFocusMode,
  tickFocusTimer,
  type FocusMode,
  type FocusTimerState,
  type PomodoroPresetKey,
} from '@/features/planner';
import {
  useShieldStore,
  useTaskStore,
  useThemeStore,
  useTimelineStore,
} from '@/stores';
import { DISTILL_COLORS, getRowDirection, RADIUS, SPACING } from '@/theme';
import { formatMinutesToHHMM } from '@/utils/time';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const RING_EASE = Easing.bezier(0.23, 1, 0.32, 1);

// Focus screen is strictly pure OLED black to eliminate visual noise
const OLED = DISTILL_COLORS.dark;

export default function FocusModalScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();

  const { isRTL, language } = useThemeStore();
  const { tasks, activeDateIso, setTaskStatus } = useTaskStore();
  const { startFocusSession, stopFocusSession, addTimeBlock } =
    useTimelineStore();
  const { setFocusLock } = useShieldStore();
  const reducedMotion = useReducedMotion();

  const copy = getPlannerCopy(language);
  const rowDir = getRowDirection(isRTL);

  const activeTask = useMemo(() => {
    if (taskId) {
      return tasks.find((t) => t.id === taskId) ?? null;
    }
    return tasks.find((t) => t.role === 'highlight') ?? null;
  }, [taskId, tasks]);

  const [timer, setTimer] = useState<FocusTimerState>(() =>
    createFocusTimerState('pomodoro', '25_5'),
  );
  const [sessionStartMs, setSessionStartMs] = useState<number | null>(null);

  const ringSize = Math.min(width - SPACING.xxl * 2, 276);
  const strokeWidth = 8;
  const center = ringSize / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;

  const progressSv = useSharedValue(0);

  // Sync SVG progress ring on UI thread using compiler-safe .get() / .set()
  useEffect(() => {
    const targetProgress = getTimerProgress(timer);
    if (reducedMotion) {
      progressSv.set(targetProgress);
    } else {
      progressSv.set(
        withTiming(targetProgress, { duration: 280, easing: RING_EASE }),
      );
    }
  }, [timer, reducedMotion, progressSv]);

  const animatedCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progressSv.get()),
  }));

  // 1-second interval while running
  useEffect(() => {
    if (timer.status !== 'running') {
      return;
    }
    const id = setInterval(() => {
      setTimer((prev) => {
        const res = tickFocusTimer(prev, 1);
        if (res.phaseChanged) {
          Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success,
          ).catch(() => {});
        }
        return res.next;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [timer.status]);

  const handleStartOrResume = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const now = Date.now();
    if (!sessionStartMs) {
      setSessionStartMs(now);
    }
    if (activeTask) {
      if (activeTask.status === 'pending') {
        setTaskStatus(activeTask.id, 'in_progress');
      }
      startFocusSession(activeTask.id);
    }
    if (timer.mode === 'pomodoro') {
      setFocusLock(now + timer.remainingSeconds * 1000).catch(() => {});
    }
    setTimer((prev) => startOrResumeFocusTimer(prev));
  };

  const handlePause = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFocusLock(null).catch(() => {});
    setTimer((prev) => pauseFocusTimer(prev));
  };

  const handleFinish = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    setFocusLock(null).catch(() => {});
    setTimer((prev) => finishFocusTimer(prev));
  };

  const handleSwitchMode = (mode: FocusMode) => {
    if (timer.status === 'running') {
      setFocusLock(null).catch(() => {});
    }
    setTimer((prev) => switchFocusMode(prev, mode));
  };

  const handleSelectPreset = (preset: PomodoroPresetKey) => {
    if (timer.status === 'running') {
      setFocusLock(null).catch(() => {});
    }
    setTimer((prev) => selectPomodoroPreset(prev, preset));
  };

  const persistSessionBlockIfMeaningful = () => {
    if (timer.totalFocusedSeconds < 60 || !sessionStartMs) {
      return;
    }
    const startDate = new Date(sessionStartMs);
    const endDate = new Date();
    const startHHMM = formatMinutesToHHMM(
      startDate.getHours() * 60 + startDate.getMinutes(),
    );
    const endHHMM = formatMinutesToHHMM(
      endDate.getHours() * 60 + endDate.getMinutes(),
    );
    if (startHHMM !== endHHMM) {
      addTimeBlock({
        type: activeTask?.block_type ?? 'deep',
        start_time: startHHMM,
        end_time: endHHMM,
        linked_task_id: activeTask?.id ?? null,
        date_iso: activeDateIso,
      });
    }
  };

  const handleCompleteOutcome = (outcome: 'done' | 'in_progress') => {
    if (outcome === 'done') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
    } else {
      Haptics.selectionAsync().catch(() => {});
    }

    persistSessionBlockIfMeaningful();
    if (activeTask) {
      setTaskStatus(activeTask.id, outcome);
    }
    setFocusLock(null).catch(() => {});
    stopFocusSession();
    router.back();
  };

  const handleClose = () => {
    setFocusLock(null).catch(() => {});
    stopFocusSession();
    router.back();
  };

  const clockDisplay =
    timer.mode === 'pomodoro'
      ? formatClockSeconds(timer.remainingSeconds)
      : formatClockSeconds(timer.elapsedSeconds);

  const ringStrokeColor =
    timer.phase === 'break' ? OLED.status.success : OLED.accent.focus;

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: OLED.bg.primary,
          paddingTop: insets.top + SPACING.md,
          paddingBottom: Math.max(insets.bottom, SPACING.lg),
        },
      ]}
    >
      <StatusBar style="light" />

      {/* Header */}
      <View style={[styles.topBar, { flexDirection: rowDir }]}>
        <View
          style={[
            styles.phasePill,
            {
              backgroundColor:
                timer.phase === 'break'
                  ? 'rgba(34, 197, 94, 0.14)'
                  : OLED.accent.focusSoft,
            },
          ]}
        >
          <ThemedText
            variant="caption"
            style={{
              color:
                timer.phase === 'break'
                  ? OLED.status.success
                  : OLED.accent.focus,
            }}
          >
            {timer.phase === 'break'
              ? copy.focusBreakPhase
              : copy.focusWorkPhase}
          </ThemedText>
        </View>

        <PressableScale
          testID="focus-close-btn"
          accessibilityLabel={copy.cancel}
          haptic="selection"
          onPress={handleClose}
          style={[styles.closeBtn, { backgroundColor: OLED.bg.surface }]}
        >
          <X color={OLED.text.secondary} size={20} strokeWidth={2} />
        </PressableScale>
      </View>

      {/* Active Task Title */}
      <View style={styles.taskHeader}>
        <ThemedText
          variant="title"
          autoDirection
          numberOfLines={2}
          style={[styles.taskTitle, { color: OLED.text.primary }]}
        >
          {activeTask ? activeTask.title : copy.focusNoTask}
        </ThemedText>
        {activeTask ? (
          <ThemedText
            variant="caption"
            style={[styles.tabular, { color: OLED.text.secondary }]}
          >
            {formatDurationLabel(activeTask.estimated_minutes, language)}
          </ThemedText>
        ) : null}
      </View>

      {/* Mode & Preset Switcher (visible when idle/paused) */}
      {timer.status !== 'completed' ? (
        <View style={styles.switcherBlock}>
          <View
            style={[
              styles.modeRow,
              {
                backgroundColor: OLED.bg.surface,
                borderColor: OLED.border.subtle,
                flexDirection: rowDir,
              },
            ]}
          >
            {(
              [
                { key: 'pomodoro', label: copy.focusModePomodoro },
                { key: 'stopwatch', label: copy.focusModeStopwatch },
              ] as const
            ).map((opt) => {
              const selected = timer.mode === opt.key;
              return (
                <PressableScale
                  key={opt.key}
                  testID={`focus-mode-${opt.key}`}
                  haptic="selection"
                  onPress={() => handleSwitchMode(opt.key)}
                  style={[
                    styles.modeTab,
                    {
                      backgroundColor: selected
                        ? OLED.bg.elevated
                        : 'transparent',
                    },
                  ]}
                >
                  <ThemedText
                    variant="caption"
                    style={{
                      color: selected ? OLED.text.primary : OLED.text.muted,
                    }}
                  >
                    {opt.label}
                  </ThemedText>
                </PressableScale>
              );
            })}
          </View>

          {timer.mode === 'pomodoro' ? (
            <View style={[styles.presetRow, { flexDirection: rowDir }]}>
              {(['25_5', '50_10'] as const).map((key) => {
                const selected = timer.preset === key;
                return (
                  <PressableScale
                    key={key}
                    testID={`focus-preset-${key}`}
                    haptic="selection"
                    onPress={() => handleSelectPreset(key)}
                    style={[
                      styles.presetPill,
                      {
                        backgroundColor: selected
                          ? OLED.accent.focusSoft
                          : OLED.bg.surface,
                        borderColor: selected
                          ? OLED.accent.focus
                          : OLED.border.subtle,
                      },
                    ]}
                  >
                    <ThemedText
                      variant="caption"
                      style={[
                        styles.tabular,
                        {
                          color: selected
                            ? OLED.accent.focus
                            : OLED.text.secondary,
                        },
                      ]}
                    >
                      {POMODORO_PRESETS[key].label}
                    </ThemedText>
                  </PressableScale>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Reanimated SVG Progress Ring + Tabular Clock */}
      <View style={styles.ringSection}>
        <View style={[styles.ringContainer, { width: ringSize, height: ringSize }]}>
          <Svg width={ringSize} height={ringSize}>
            <Circle
              cx={center}
              cy={center}
              r={radius}
              stroke={OLED.border.subtle}
              strokeWidth={strokeWidth}
              fill="transparent"
            />
            <AnimatedCircle
              cx={center}
              cy={center}
              r={radius}
              stroke={ringStrokeColor}
              strokeWidth={strokeWidth}
              fill="transparent"
              strokeDasharray={circumference}
              animatedProps={animatedCircleProps}
              strokeLinecap="round"
              rotation="-90"
              origin={`${center}, ${center}`}
            />
          </Svg>

          <View style={styles.clockOverlay}>
            <ThemedText
              testID="focus-clock-text"
              selectable
              style={[styles.clockText, { color: OLED.text.primary }]}
            >
              {clockDisplay}
            </ThemedText>
            {timer.totalFocusedSeconds > 0 ? (
              <ThemedText
                variant="caption"
                style={[styles.tabular, { color: OLED.text.muted }]}
              >
                {formatClockSeconds(timer.totalFocusedSeconds)}
              </ThemedText>
            ) : null}
          </View>
        </View>
      </View>

      {/* Bottom Controls / Session Wrap-Up */}
      {timer.status === 'completed' ? (
        <View style={styles.completeActions}>
          <ThemedText
            variant="headline"
            style={[styles.completeHeading, { color: OLED.text.primary }]}
          >
            {copy.focusCompleteTitle}
          </ThemedText>

          <PressableScale
            testID="focus-mark-done-btn"
            haptic="medium"
            onPress={() => handleCompleteOutcome('done')}
            style={[
              styles.primaryAction,
              {
                backgroundColor: OLED.status.success,
                flexDirection: rowDir,
              },
            ]}
          >
            <Check color="#FFFFFF" size={18} strokeWidth={2.4} />
            <ThemedText variant="headline" style={styles.whiteText}>
              {copy.focusMarkDone}
            </ThemedText>
          </PressableScale>

          <PressableScale
            testID="focus-keep-progress-btn"
            haptic="selection"
            onPress={() => handleCompleteOutcome('in_progress')}
            style={[
              styles.secondaryAction,
              {
                backgroundColor: OLED.bg.surface,
                borderColor: OLED.border.strong,
              },
            ]}
          >
            <ThemedText variant="subhead" style={{ color: OLED.text.primary }}>
              {copy.focusKeepInProgress}
            </ThemedText>
          </PressableScale>
        </View>
      ) : (
        <View style={[styles.controlsFooter, { flexDirection: rowDir }]}>
          {timer.status === 'running' ? (
            <PressableScale
              testID="focus-pause-btn"
              onPress={handlePause}
              style={[
                styles.primaryAction,
                {
                  backgroundColor: OLED.bg.elevated,
                  borderWidth: 1,
                  borderColor: OLED.border.strong,
                  flexDirection: rowDir,
                },
              ]}
            >
              <Pause color={OLED.text.primary} size={18} strokeWidth={2.2} />
              <ThemedText
                variant="headline"
                style={{ color: OLED.text.primary }}
              >
                {copy.focusPause}
              </ThemedText>
            </PressableScale>
          ) : (
            <PressableScale
              testID="focus-start-btn"
              onPress={handleStartOrResume}
              style={[
                styles.primaryAction,
                {
                  backgroundColor: OLED.accent.focus,
                  flexDirection: rowDir,
                },
              ]}
            >
              <Play color="#FFFFFF" size={18} fill="#FFFFFF" strokeWidth={2} />
              <ThemedText variant="headline" style={styles.whiteText}>
                {timer.status === 'paused' ? copy.focusResume : copy.focusStart}
              </ThemedText>
            </PressableScale>
          )}

          {timer.status === 'running' || timer.status === 'paused' ? (
            <PressableScale
              testID="focus-finish-btn"
              onPress={handleFinish}
              style={[
                styles.finishBtn,
                {
                  backgroundColor: OLED.bg.surface,
                  borderColor: OLED.border.subtle,
                  flexDirection: rowDir,
                },
              ]}
            >
              <Square color={OLED.text.secondary} size={15} strokeWidth={2} />
              <ThemedText
                variant="subhead"
                style={{ color: OLED.text.secondary }}
              >
                {copy.focusFinish}
              </ThemedText>
            </PressableScale>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
    justifyContent: 'space-between',
  },
  topBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  phasePill: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskHeader: {
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.base,
  },
  taskTitle: {
    textAlign: 'center',
  },
  switcherBlock: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  modeRow: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    padding: 3,
    width: 240,
  },
  modeTab: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
  },
  presetRow: {
    gap: SPACING.sm,
  },
  presetPill: {
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.base,
  },
  ringSection: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockOverlay: {
    position: 'absolute',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  clockText: {
    fontSize: 54,
    lineHeight: 62,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.5,
  },
  controlsFooter: {
    gap: SPACING.sm,
  },
  primaryAction: {
    flex: 1,
    height: 54,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  finishBtn: {
    height: 54,
    paddingHorizontal: SPACING.lg,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  completeActions: {
    gap: SPACING.sm,
  },
  completeHeading: {
    textAlign: 'center',
    marginBottom: SPACING.xs,
  },
  secondaryAction: {
    height: 50,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteText: {
    color: '#FFFFFF',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
