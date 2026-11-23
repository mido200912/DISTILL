import React from 'react';
import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Check,
  Clock,
  Flame,
  Pencil,
  Play,
  Plus,
} from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import type { Task } from '@/data/db/schema';
import { formatDurationLabel, getPlannerCopy } from '@/features/planner/copy';
import { useThemeStore } from '@/stores/use-theme-store';
import { getRowDirection, RADIUS, SPACING } from '@/theme';

export interface HighlightCardProps {
  task: Task | null;
  onCreateHighlight: () => void;
  onEditHighlight: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
  onStartFocus: (task: Task) => void;
}

export function HighlightCard({
  task,
  onCreateHighlight,
  onEditHighlight,
  onToggleComplete,
  onStartFocus,
}: HighlightCardProps) {
  const { colors, isRTL, language } = useThemeStore();
  const copy = getPlannerCopy(language);
  const rowDir = getRowDirection(isRTL);

  if (!task) {
    return (
      <View
        testID="highlight-empty-card"
        style={[
          styles.card,
          {
            backgroundColor: colors.bg.surface,
            borderColor: colors.border.subtle,
          },
        ]}
      >
        <View style={[styles.topRow, { flexDirection: rowDir }]}>
          <View
            style={[
              styles.pill,
              {
                backgroundColor: colors.accent.focusSoft,
                flexDirection: rowDir,
              },
            ]}
          >
            <Flame color={colors.accent.focus} size={13} strokeWidth={2.2} />
            <ThemedText variant="caption" colorRole="focus">
              {copy.highlightSection}
            </ThemedText>
          </View>
        </View>

        <View style={styles.emptyBody}>
          <ThemedText
            variant="title"
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          >
            {copy.highlightEmptyTitle}
          </ThemedText>
          <ThemedText
            variant="subhead"
            colorRole="secondary"
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          >
            {copy.highlightEmptyBody}
          </ThemedText>
        </View>

        <PressableScale
          testID="set-highlight-btn"
          haptic="light"
          onPress={onCreateHighlight}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: colors.accent.focus,
              flexDirection: rowDir,
            },
          ]}
        >
          <Plus color="#FFFFFF" size={18} strokeWidth={2.2} />
          <ThemedText variant="headline" style={styles.whiteText}>
            {copy.setHighlight}
          </ThemedText>
        </PressableScale>
      </View>
    );
  }

  const isDone = task.status === 'done';

  const handleToggle = () => {
    if (!isDone) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
    } else {
      Haptics.selectionAsync().catch(() => {});
    }
    onToggleComplete(task);
  };

  return (
    <View
      testID="highlight-hero-card"
      style={[
        styles.card,
        {
          backgroundColor: colors.bg.surface,
          borderColor: isDone ? colors.status.success : colors.accent.focus,
        },
      ]}
    >
      <View
        style={[
          styles.accentEdge,
          {
            backgroundColor: isDone ? colors.status.success : colors.accent.focus,
            left: isRTL ? undefined : 0,
            right: isRTL ? 0 : undefined,
          },
        ]}
      />

      <View style={[styles.topRow, { flexDirection: rowDir }]}>
        <View
          style={[
            styles.pill,
            {
              backgroundColor: isDone
                ? 'rgba(34, 197, 94, 0.14)'
                : colors.accent.focusSoft,
              flexDirection: rowDir,
            },
          ]}
        >
          <Flame
            color={isDone ? colors.status.success : colors.accent.focus}
            size={13}
            strokeWidth={2.2}
          />
          <ThemedText
            variant="caption"
            colorRole={isDone ? 'success' : 'focus'}
          >
            {isDone ? copy.completed : copy.highlightSection}
          </ThemedText>
        </View>

        <View style={[styles.actionsRow, { flexDirection: rowDir }]}>
          <PressableScale
            accessibilityLabel={copy.editTask}
            haptic="selection"
            onPress={() => onEditHighlight(task)}
            style={[
              styles.iconBtn,
              {
                backgroundColor: colors.bg.elevated,
                borderColor: colors.border.subtle,
              },
            ]}
          >
            <Pencil color={colors.text.secondary} size={15} strokeWidth={1.8} />
          </PressableScale>

          <PressableScale
            testID="highlight-complete-toggle"
            accessibilityLabel={isDone ? copy.completed : copy.focusMarkDone}
            accessibilityState={{ checked: isDone }}
            onPress={handleToggle}
            style={[
              styles.checkBtn,
              {
                backgroundColor: isDone
                  ? colors.status.success
                  : colors.bg.elevated,
                borderColor: isDone
                  ? colors.status.success
                  : colors.border.strong,
              },
            ]}
          >
            {isDone ? (
              <Check color="#FFFFFF" size={16} strokeWidth={2.5} />
            ) : null}
          </PressableScale>
        </View>
      </View>

      <ThemedText
        variant="title"
        autoDirection
        style={[
          styles.taskTitle,
          isDone
            ? { textDecorationLine: 'line-through', opacity: 0.65 }
            : undefined,
        ]}
      >
        {task.title}
      </ThemedText>

      <View style={[styles.metaRow, { flexDirection: rowDir }]}>
        <View
          style={[
            styles.metaChip,
            {
              backgroundColor: colors.bg.elevated,
              flexDirection: rowDir,
            },
          ]}
        >
          <Clock color={colors.text.secondary} size={13} strokeWidth={1.8} />
          <ThemedText
            variant="caption"
            colorRole="secondary"
            style={styles.tabular}
          >
            {formatDurationLabel(task.estimated_minutes, language)}
            {task.start_time ? `  ${task.start_time}` : ''}
          </ThemedText>
        </View>

        <View
          style={[
            styles.metaChip,
            { backgroundColor: colors.bg.elevated },
          ]}
        >
          <ThemedText variant="caption" colorRole="secondary">
            {task.block_type === 'deep' ? copy.deepWork : copy.shallowWork}
          </ThemedText>
        </View>
      </View>

      {!isDone ? (
        <PressableScale
          testID="highlight-start-focus-btn"
          haptic="medium"
          onPress={() => onStartFocus(task)}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: colors.accent.focus,
              flexDirection: rowDir,
            },
          ]}
        >
          <Play color="#FFFFFF" size={16} fill="#FFFFFF" strokeWidth={2} />
          <ThemedText variant="headline" style={styles.whiteText}>
            {copy.startFocus}
          </ThemedText>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: RADIUS.xl,
    borderCurve: 'continuous',
    padding: SPACING.lg,
    gap: SPACING.base,
  },
  accentEdge: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 3,
  },
  topRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  pill: {
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
  },
  actionsRow: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBody: {
    gap: SPACING.xs,
  },
  taskTitle: {
    paddingVertical: SPACING.xxs,
  },
  metaRow: {
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  metaChip: {
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  primaryBtn: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.base,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  whiteText: {
    color: '#FFFFFF',
  },
});
