import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Minus, Plus, Trash2, X } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import type { Task, TaskBlockType, TaskRole } from '@/data/db/schema';
import { formatDurationLabel, getPlannerCopy } from '@/features/planner/copy';
import { useThemeStore } from '@/stores/use-theme-store';
import {
  getDirectionalTextStyle,
  getRowDirection,
  RADIUS,
  SPACING,
} from '@/theme';
import { isValidHHMM } from '@/utils/time';

const DURATION_PRESETS = [25, 45, 60, 90, 120] as const;
const SHEET_EASE = Easing.bezier(0.23, 1, 0.32, 1);

export interface TaskEditorDraft {
  id?: string;
  title: string;
  role: TaskRole;
  block_type: TaskBlockType;
  estimated_minutes: number;
  start_time: string | null;
}

export interface TaskEditorSheetProps {
  visible: boolean;
  initialRole: TaskRole;
  editingTask: Task | null;
  hasExistingHighlight: boolean;
  secondaryFull: boolean;
  onClose: () => void;
  onSave: (draft: TaskEditorDraft) => void;
  onDelete?: (task: Task) => void;
}

export function TaskEditorSheet({
  visible,
  initialRole,
  editingTask,
  hasExistingHighlight,
  secondaryFull,
  onClose,
  onSave,
  onDelete,
}: TaskEditorSheetProps) {
  const insets = useSafeAreaInsets();
  const { colors, mode, isRTL, language } = useThemeStore();
  const copy = getPlannerCopy(language);
  const reducedMotion = useReducedMotion();
  const rowDir = getRowDirection(isRTL);

  const [title, setTitle] = useState('');
  const [role, setRole] = useState<TaskRole>(initialRole);
  const [blockType, setBlockType] = useState<TaskBlockType>('deep');
  const [minutes, setMinutes] = useState(45);
  const [startTime, setStartTime] = useState('');
  const [error, setError] = useState<string | null>(null);

  const sheetY = useSharedValue(28);
  const sheetOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      if (editingTask) {
        setTitle(editingTask.title);
        setRole(editingTask.role);
        setBlockType(editingTask.block_type);
        setMinutes(editingTask.estimated_minutes);
        setStartTime(editingTask.start_time ?? '');
      } else {
        setTitle('');
        setRole(initialRole);
        setBlockType(initialRole === 'highlight' ? 'deep' : 'shallow');
        setMinutes(initialRole === 'highlight' ? 90 : 45);
        setStartTime('');
      }
      setError(null);

      if (reducedMotion) {
        sheetY.set(0);
        sheetOpacity.set(1);
      } else {
        sheetY.set(28);
        sheetOpacity.set(0);
        sheetY.set(withSpring(0, { duration: 300, dampingRatio: 0.88 }));
        sheetOpacity.set(
          withTiming(1, { duration: 200, easing: SHEET_EASE }),
        );
      }
    }
  }, [visible, editingTask, initialRole, reducedMotion, sheetY, sheetOpacity]);

  const sheetAnimStyle = useAnimatedStyle(() => ({
    opacity: sheetOpacity.get(),
    transform: [{ translateY: sheetY.get() }],
  }));

  const willDemoteHighlight =
    role === 'highlight' &&
    hasExistingHighlight &&
    editingTask?.role !== 'highlight';
  const willRouteToBacklog =
    role === 'secondary' && secondaryFull && editingTask?.role !== 'secondary';

  const handleSubmit = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError(copy.taskTitlePlaceholder);
      return;
    }

    const cleanTime = startTime.trim();
    if (cleanTime.length > 0 && !isValidHHMM(cleanTime)) {
      setError('HH:mm (00:00 – 23:59)');
      return;
    }

    onSave({
      id: editingTask?.id,
      title: cleanTitle,
      role: willRouteToBacklog ? 'backlog' : role,
      block_type: blockType,
      estimated_minutes: Math.max(5, minutes),
      start_time: cleanTime.length > 0 ? cleanTime : null,
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.avoidWrap}
        >
          <Animated.View
            style={[
              styles.sheetOuter,
              {
                borderColor: colors.border.subtle,
                paddingBottom: Math.max(insets.bottom, SPACING.base),
              },
              sheetAnimStyle,
            ]}
          >
            <BlurView
              intensity={42}
              tint={mode}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: colors.bg.glass },
              ]}
            />

            <View style={styles.handleWrap}>
              <View
                style={[styles.handle, { backgroundColor: colors.border.strong }]}
              />
            </View>

            <View style={[styles.sheetHeader, { flexDirection: rowDir }]}>
              <ThemedText variant="title">
                {editingTask ? copy.editTask : copy.addTask}
              </ThemedText>
              <PressableScale
                accessibilityLabel={copy.cancel}
                haptic="selection"
                onPress={onClose}
                style={[
                  styles.closeBtn,
                  { backgroundColor: colors.bg.elevated },
                ]}
              >
                <X color={colors.text.secondary} size={18} strokeWidth={2} />
              </PressableScale>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.formBody}
            >
              <TextInput
                testID="task-title-input"
                value={title}
                onChangeText={(val) => {
                  setTitle(val);
                  if (error) setError(null);
                }}
                placeholder={copy.taskTitlePlaceholder}
                placeholderTextColor={colors.text.muted}
                autoFocus={!editingTask}
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
                style={[
                  styles.titleInput,
                  getDirectionalTextStyle(title, isRTL),
                  {
                    backgroundColor: colors.bg.elevated,
                    borderColor: error
                      ? colors.status.danger
                      : colors.border.subtle,
                    color: colors.text.primary,
                  },
                ]}
              />

              {/* Role selector */}
              <View style={styles.fieldGroup}>
                <ThemedText
                  variant="caption"
                  colorRole="secondary"
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                >
                  {copy.roleLabel}
                </ThemedText>
                <View style={[styles.segmented, { flexDirection: rowDir }]}>
                  {(
                    [
                      { key: 'highlight', label: copy.roleHighlight },
                      { key: 'secondary', label: copy.roleSecondary },
                      { key: 'backlog', label: copy.roleBacklog },
                    ] as const
                  ).map((opt) => {
                    const selected = role === opt.key;
                    const activeBg =
                      opt.key === 'highlight'
                        ? colors.accent.focus
                        : colors.text.primary;
                    const activeText =
                      opt.key === 'highlight' ? '#FFFFFF' : colors.bg.primary;
                    return (
                      <PressableScale
                        key={opt.key}
                        haptic="selection"
                        onPress={() => {
                          setRole(opt.key);
                          if (opt.key === 'highlight') {
                            setBlockType('deep');
                          }
                        }}
                        style={[
                          styles.segmentBtn,
                          {
                            backgroundColor: selected
                              ? activeBg
                              : colors.bg.elevated,
                            borderColor: selected
                              ? activeBg
                              : colors.border.subtle,
                          },
                        ]}
                      >
                        <ThemedText
                          variant="caption"
                          style={{
                            color: selected ? activeText : colors.text.secondary,
                          }}
                        >
                          {opt.label}
                        </ThemedText>
                      </PressableScale>
                    );
                  })}
                </View>

                {willDemoteHighlight ? (
                  <ThemedText
                    variant="caption"
                    colorRole="focus"
                    style={{ textAlign: isRTL ? 'right' : 'left' }}
                  >
                    {copy.slotLimitDemoteHint}
                  </ThemedText>
                ) : null}
                {willRouteToBacklog ? (
                  <ThemedText
                    variant="caption"
                    colorRole="warning"
                    style={{ textAlign: isRTL ? 'right' : 'left' }}
                  >
                    {copy.slotLimitBacklogHint}
                  </ThemedText>
                ) : null}
              </View>

              {/* Block Type selector */}
              <View style={styles.fieldGroup}>
                <ThemedText
                  variant="caption"
                  colorRole="secondary"
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                >
                  {copy.blockTypeLabel}
                </ThemedText>
                <View style={[styles.segmented, { flexDirection: rowDir }]}>
                  {(
                    [
                      { key: 'deep', label: copy.deepWork },
                      { key: 'shallow', label: copy.shallowWork },
                    ] as const
                  ).map((opt) => {
                    const selected = blockType === opt.key;
                    return (
                      <PressableScale
                        key={opt.key}
                        haptic="selection"
                        onPress={() => setBlockType(opt.key)}
                        style={[
                          styles.segmentBtn,
                          {
                            backgroundColor: selected
                              ? colors.text.primary
                              : colors.bg.elevated,
                            borderColor: selected
                              ? colors.text.primary
                              : colors.border.subtle,
                          },
                        ]}
                      >
                        <ThemedText
                          variant="caption"
                          style={{
                            color: selected
                              ? colors.bg.primary
                              : colors.text.secondary,
                          }}
                        >
                          {opt.label}
                        </ThemedText>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>

              {/* Duration presets + fine stepper */}
              <View style={styles.fieldGroup}>
                <View style={[styles.labelRow, { flexDirection: rowDir }]}>
                  <ThemedText variant="caption" colorRole="secondary">
                    {copy.durationLabel}
                  </ThemedText>
                  <View style={[styles.stepper, { flexDirection: rowDir }]}>
                    <PressableScale
                      haptic="selection"
                      onPress={() => setMinutes((m) => Math.max(5, m - 15))}
                      style={[
                        styles.stepBtn,
                        { backgroundColor: colors.bg.elevated },
                      ]}
                    >
                      <Minus color={colors.text.primary} size={14} />
                    </PressableScale>
                    <ThemedText variant="subhead" style={styles.tabular}>
                      {formatDurationLabel(minutes, language)}
                    </ThemedText>
                    <PressableScale
                      haptic="selection"
                      onPress={() => setMinutes((m) => Math.min(360, m + 15))}
                      style={[
                        styles.stepBtn,
                        { backgroundColor: colors.bg.elevated },
                      ]}
                    >
                      <Plus color={colors.text.primary} size={14} />
                    </PressableScale>
                  </View>
                </View>

                <View style={[styles.presetsRow, { flexDirection: rowDir }]}>
                  {DURATION_PRESETS.map((preset) => {
                    const selected = minutes === preset;
                    return (
                      <PressableScale
                        key={preset}
                        haptic="selection"
                        onPress={() => setMinutes(preset)}
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: selected
                              ? colors.text.primary
                              : colors.bg.elevated,
                            borderColor: selected
                              ? colors.text.primary
                              : colors.border.subtle,
                          },
                        ]}
                      >
                        <ThemedText
                          variant="caption"
                          style={[
                            styles.tabular,
                            {
                              color: selected
                                ? colors.bg.primary
                                : colors.text.secondary,
                            },
                          ]}
                        >
                          {formatDurationLabel(preset, language)}
                        </ThemedText>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>

              {/* Optional Start Time */}
              <View style={styles.fieldGroup}>
                <ThemedText
                  variant="caption"
                  colorRole="secondary"
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                >
                  {copy.startTimeLabel}
                </ThemedText>
                <TextInput
                  value={startTime}
                  onChangeText={(val) => {
                    setStartTime(val);
                    if (error) setError(null);
                  }}
                  placeholder={copy.startTimePlaceholder}
                  placeholderTextColor={colors.text.muted}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  style={[
                    styles.timeField,
                    {
                      backgroundColor: colors.bg.elevated,
                      borderColor: colors.border.subtle,
                      color: colors.text.primary,
                      textAlign: isRTL ? 'right' : 'left',
                    },
                  ]}
                />
              </View>

              {error ? (
                <ThemedText variant="caption" colorRole="danger">
                  {error}
                </ThemedText>
              ) : null}

              <View style={[styles.footerActions, { flexDirection: rowDir }]}>
                {editingTask && onDelete ? (
                  <PressableScale
                    haptic="medium"
                    accessibilityLabel={copy.deleteTask}
                    onPress={() => {
                      onDelete(editingTask);
                      onClose();
                    }}
                    style={[
                      styles.deleteBtn,
                      {
                        backgroundColor: colors.bg.elevated,
                        borderColor: colors.border.subtle,
                      },
                    ]}
                  >
                    <Trash2 color={colors.status.danger} size={18} />
                  </PressableScale>
                ) : null}

                <PressableScale
                  testID="task-sheet-save-btn"
                  haptic="light"
                  onPress={handleSubmit}
                  style={[
                    styles.saveBtn,
                    {
                      backgroundColor:
                        role === 'highlight'
                          ? colors.accent.focus
                          : colors.text.primary,
                    },
                  ]}
                >
                  <ThemedText
                    variant="headline"
                    style={{
                      color:
                        role === 'highlight' ? '#FFFFFF' : colors.bg.primary,
                    }}
                  >
                    {editingTask ? copy.saveTask : copy.addTask}
                  </ThemedText>
                </PressableScale>
              </View>
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    justifyContent: 'flex-end',
  },
  avoidWrap: {
    justifyContent: 'flex-end',
  },
  sheetOuter: {
    overflow: 'hidden',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderCurve: 'continuous',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    maxHeight: '88%',
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: RADIUS.full,
  },
  sheetHeader: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formBody: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: SPACING.base,
  },
  titleInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.base,
    fontSize: 16,
    minHeight: 50,
  },
  fieldGroup: {
    gap: SPACING.sm,
  },
  labelRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  segmented: {
    gap: SPACING.sm,
  },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
  },
  stepper: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsRow: {
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    minHeight: 34,
    justifyContent: 'center',
  },
  timeField: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.base,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    minHeight: 44,
  },
  footerActions: {
    marginTop: SPACING.xs,
    gap: SPACING.sm,
  },
  deleteBtn: {
    width: 50,
    height: 50,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flex: 1,
    height: 50,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
