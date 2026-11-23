import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, Pencil, Play, Plus } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import type { Task } from '@/data/db/schema';
import { formatDurationLabel, getPlannerCopy } from '@/features/planner/copy';
import { MAX_SECONDARY_TASKS } from '@/stores/use-task-store';
import { useThemeStore } from '@/stores/use-theme-store';
import { getRowDirection, RADIUS, SPACING } from '@/theme';

export interface SecondarySlotsProps {
  tasks: Task[];
  onAddSecondary: () => void;
  onAddToBacklog: () => void;
  onEditTask: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
  onStartFocus: (task: Task) => void;
}

export function SecondarySlots({
  tasks,
  onAddSecondary,
  onAddToBacklog,
  onEditTask,
  onToggleComplete,
  onStartFocus,
}: SecondarySlotsProps) {
  const { colors, isRTL, language } = useThemeStore();
  const copy = getPlannerCopy(language);
  const rowDir = getRowDirection(isRTL);
  const isFull = tasks.length >= MAX_SECONDARY_TASKS;
  const slots: Array<Task | null> = [tasks[0] ?? null, tasks[1] ?? null];

  return (
    <View style={styles.section}>
      <View style={[styles.sectionHeader, { flexDirection: rowDir }]}>
        <ThemedText variant="headline">{copy.secondarySection}</ThemedText>
        <ThemedText
          variant="caption"
          colorRole="muted"
          style={styles.tabular}
        >
          {tasks.length} / {MAX_SECONDARY_TASKS}
        </ThemedText>
      </View>

      <View
        style={[
          styles.group,
          {
            backgroundColor: colors.bg.surface,
            borderColor: colors.border.subtle,
          },
        ]}
      >
        {slots.map((slotTask, index) => {
          const hasDivider = index === 0;
          if (!slotTask) {
            return (
              <Pressable
                key={`empty-slot-${index}`}
                testID={`secondary-empty-slot-${index}`}
                accessibilityRole="button"
                accessibilityLabel={copy.secondarySlotEmpty}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  onAddSecondary();
                }}
                style={({ pressed }) => [
                  styles.emptySlot,
                  {
                    flexDirection: rowDir,
                    backgroundColor: pressed
                      ? colors.bg.elevated
                      : 'transparent',
                    borderBottomWidth: hasDivider ? StyleSheet.hairlineWidth : 0,
                    borderBottomColor: colors.border.subtle,
                  },
                ]}
              >
                <View
                  style={[
                    styles.slotIndex,
                    { borderColor: colors.border.strong },
                  ]}
                >
                  <Plus color={colors.text.muted} size={14} strokeWidth={2} />
                </View>
                <ThemedText variant="subhead" colorRole="muted">
                  {copy.secondarySlotEmpty}
                </ThemedText>
              </Pressable>
            );
          }

          const isDone = slotTask.status === 'done';

          return (
            <Pressable
              key={slotTask.id}
              testID={`secondary-task-${index}`}
              onPress={() => onEditTask(slotTask)}
              style={({ pressed }) => [
                styles.taskRow,
                {
                  flexDirection: rowDir,
                  backgroundColor: pressed ? colors.bg.elevated : 'transparent',
                  borderBottomWidth: hasDivider ? StyleSheet.hairlineWidth : 0,
                  borderBottomColor: colors.border.subtle,
                },
              ]}
            >
              <PressableScale
                accessibilityLabel={
                  isDone ? copy.completed : copy.focusMarkDone
                }
                accessibilityState={{ checked: isDone }}
                onPress={() => {
                  if (!isDone) {
                    Haptics.impactAsync(
                      Haptics.ImpactFeedbackStyle.Light,
                    ).catch(() => {});
                  } else {
                    Haptics.selectionAsync().catch(() => {});
                  }
                  onToggleComplete(slotTask);
                }}
                style={[
                  styles.checkbox,
                  {
                    backgroundColor: isDone
                      ? colors.status.success
                      : 'transparent',
                    borderColor: isDone
                      ? colors.status.success
                      : colors.border.strong,
                  },
                ]}
              >
                {isDone ? (
                  <Check color="#FFFFFF" size={14} strokeWidth={2.5} />
                ) : null}
              </PressableScale>

              <View style={styles.taskBody}>
                <ThemedText
                  variant="body"
                  autoDirection
                  numberOfLines={2}
                  style={
                    isDone
                      ? { textDecorationLine: 'line-through', opacity: 0.55 }
                      : undefined
                  }
                >
                  {slotTask.title}
                </ThemedText>
                <View style={[styles.metaInline, { flexDirection: rowDir }]}>
                  <ThemedText
                    variant="caption"
                    colorRole="muted"
                    style={styles.tabular}
                  >
                    {formatDurationLabel(slotTask.estimated_minutes, language)}
                    {slotTask.start_time ? `  ${slotTask.start_time}` : ''}
                  </ThemedText>
                  <ThemedText variant="caption" colorRole="secondary">
                    {slotTask.block_type === 'deep'
                      ? copy.deepWork
                      : copy.shallowWork}
                  </ThemedText>
                </View>
              </View>

              <View style={[styles.rowActions, { flexDirection: rowDir }]}>
                {!isDone ? (
                  <PressableScale
                    accessibilityLabel={copy.startFocus}
                    haptic="light"
                    onPress={() => onStartFocus(slotTask)}
                    style={[
                      styles.smallAction,
                      { backgroundColor: colors.bg.elevated },
                    ]}
                  >
                    <Play
                      color={colors.text.primary}
                      size={13}
                      strokeWidth={2}
                    />
                  </PressableScale>
                ) : null}
                <PressableScale
                  accessibilityLabel={copy.editTask}
                  haptic="selection"
                  onPress={() => onEditTask(slotTask)}
                  style={[
                    styles.smallAction,
                    { backgroundColor: colors.bg.elevated },
                  ]}
                >
                  <Pencil
                    color={colors.text.secondary}
                    size={13}
                    strokeWidth={1.8}
                  />
                </PressableScale>
              </View>
            </Pressable>
          );
        })}
      </View>

      {isFull ? (
        <View
          style={[
            styles.capacityNotice,
            {
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
              flexDirection: rowDir,
            },
          ]}
        >
          <View style={styles.capacityText}>
            <ThemedText
              variant="caption"
              colorRole="secondary"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {copy.secondaryFullBody}
            </ThemedText>
          </View>
          <PressableScale
            testID="secondary-full-backlog-btn"
            haptic="selection"
            onPress={onAddToBacklog}
            style={[
              styles.backlogPill,
              {
                backgroundColor: colors.bg.elevated,
                borderColor: colors.border.strong,
              },
            ]}
          >
            <ThemedText variant="caption">{copy.addToBacklog}</ThemedText>
          </PressableScale>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm,
  },
  sectionHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  group: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  emptySlot: {
    paddingVertical: SPACING.base,
    paddingHorizontal: SPACING.base,
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 56,
  },
  slotIndex: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskRow: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.base,
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 64,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.xs,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskBody: {
    flex: 1,
    gap: SPACING.xxs,
  },
  metaInline: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  rowActions: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  smallAction: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  capacityNotice: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  capacityText: {
    flex: 1,
  },
  backlogPill: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    minHeight: 32,
    justifyContent: 'center',
  },
});
