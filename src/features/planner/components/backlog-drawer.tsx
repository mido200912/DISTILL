import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  ArrowUpRight,
  ChevronDown,
  Flame,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import type { Task } from '@/data/db/schema';
import { formatDurationLabel, getPlannerCopy } from '@/features/planner/copy';
import { useThemeStore } from '@/stores/use-theme-store';
import { getRowDirection, RADIUS, SPACING } from '@/theme';

const CHEVRON_EASE = Easing.bezier(0.23, 1, 0.32, 1);

export interface BacklogDrawerProps {
  tasks: Task[];
  canPromoteToSecondary: boolean;
  onAddBacklog: () => void;
  onPromoteToHighlight: (task: Task) => void;
  onPromoteToSecondary: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
}

export function BacklogDrawer({
  tasks,
  canPromoteToSecondary,
  onAddBacklog,
  onPromoteToHighlight,
  onPromoteToSecondary,
  onEditTask,
  onDeleteTask,
}: BacklogDrawerProps) {
  const [expanded, setExpanded] = useState(false);
  const { colors, isRTL, language } = useThemeStore();
  const copy = getPlannerCopy(language);
  const reducedMotion = useReducedMotion();
  const rowDir = getRowDirection(isRTL);

  const rotation = useSharedValue(0);

  useEffect(() => {
    const target = expanded ? 180 : 0;
    if (reducedMotion) {
      rotation.set(target);
    } else {
      rotation.set(withTiming(target, { duration: 180, easing: CHEVRON_EASE }));
    }
  }, [expanded, reducedMotion, rotation]);

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.get()}deg` }],
  }));

  return (
    <Animated.View
      layout={LinearTransition.duration(220).reduceMotion(ReduceMotion.System)}
      style={[
        styles.container,
        {
          backgroundColor: colors.bg.surface,
          borderColor: colors.border.subtle,
        },
      ]}
    >
      <Pressable
        testID="backlog-drawer-toggle"
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((prev) => !prev)}
        style={({ pressed }) => [
          styles.header,
          {
            flexDirection: rowDir,
            backgroundColor: pressed ? colors.bg.elevated : 'transparent',
          },
        ]}
      >
        <View style={[styles.headerLeft, { flexDirection: rowDir }]}>
          <ThemedText variant="headline">{copy.backlogSection}</ThemedText>
          <View
            style={[
              styles.countBadge,
              { backgroundColor: colors.bg.elevated },
            ]}
          >
            <ThemedText
              variant="caption"
              colorRole="secondary"
              style={styles.tabular}
            >
              {tasks.length}
            </ThemedText>
          </View>
        </View>

        <View style={[styles.headerRight, { flexDirection: rowDir }]}>
          <PressableScale
            testID="backlog-add-btn"
            accessibilityLabel={copy.addToBacklog}
            haptic="selection"
            onPress={() => {
              setExpanded(true);
              onAddBacklog();
            }}
            style={[
              styles.addIconBtn,
              { backgroundColor: colors.bg.elevated },
            ]}
          >
            <Plus color={colors.text.primary} size={15} strokeWidth={2} />
          </PressableScale>
          <Animated.View style={chevronStyle}>
            <ChevronDown
              color={colors.text.secondary}
              size={18}
              strokeWidth={1.8}
            />
          </Animated.View>
        </View>
      </Pressable>

      {expanded ? (
        <Animated.View
          entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(140).reduceMotion(ReduceMotion.System)}
          style={[styles.body, { borderTopColor: colors.border.subtle }]}
        >
          {tasks.length === 0 ? (
            <View style={styles.emptyWrap}>
              <ThemedText variant="subhead" colorRole="muted">
                {copy.backlogEmpty}
              </ThemedText>
            </View>
          ) : (
            tasks.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.itemRow,
                  {
                    borderBottomWidth:
                      idx < tasks.length - 1 ? StyleSheet.hairlineWidth : 0,
                    borderBottomColor: colors.border.subtle,
                  },
                ]}
              >
                <View style={[styles.itemTop, { flexDirection: rowDir }]}>
                  <ThemedText
                    variant="body"
                    autoDirection
                    style={styles.itemTitle}
                  >
                    {item.title}
                  </ThemedText>
                  <ThemedText
                    variant="caption"
                    colorRole="muted"
                    style={styles.tabular}
                  >
                    {formatDurationLabel(item.estimated_minutes, language)}
                  </ThemedText>
                </View>

                <View style={[styles.itemActions, { flexDirection: rowDir }]}>
                  <PressableScale
                    haptic="light"
                    onPress={() => onPromoteToHighlight(item)}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: colors.accent.focusSoft,
                        flexDirection: rowDir,
                      },
                    ]}
                  >
                    <Flame
                      color={colors.accent.focus}
                      size={12}
                      strokeWidth={2}
                    />
                    <ThemedText variant="caption" colorRole="focus">
                      {copy.promoteHighlight}
                    </ThemedText>
                  </PressableScale>

                  {canPromoteToSecondary ? (
                    <PressableScale
                      haptic="selection"
                      onPress={() => onPromoteToSecondary(item)}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: colors.bg.elevated,
                          flexDirection: rowDir,
                        },
                      ]}
                    >
                      <ArrowUpRight
                        color={colors.text.primary}
                        size={12}
                        strokeWidth={2}
                      />
                      <ThemedText variant="caption">
                        {copy.promoteSecondary}
                      </ThemedText>
                    </PressableScale>
                  ) : null}

                  <View style={styles.spacer} />

                  <PressableScale
                    accessibilityLabel={copy.editTask}
                    haptic="selection"
                    onPress={() => onEditTask(item)}
                    style={[
                      styles.miniBtn,
                      { backgroundColor: colors.bg.elevated },
                    ]}
                  >
                    <Pencil
                      color={colors.text.secondary}
                      size={13}
                      strokeWidth={1.8}
                    />
                  </PressableScale>

                  <PressableScale
                    accessibilityLabel={copy.deleteTask}
                    haptic="medium"
                    onPress={() => onDeleteTask(item)}
                    style={[
                      styles.miniBtn,
                      { backgroundColor: colors.bg.elevated },
                    ]}
                  >
                    <Trash2
                      color={colors.status.danger}
                      size={13}
                      strokeWidth={1.8}
                    />
                  </PressableScale>
                </View>
              </View>
            ))
          )}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  header: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.base,
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
  },
  headerLeft: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerRight: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  countBadge: {
    paddingVertical: SPACING.xxs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.full,
  },
  addIconBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  emptyWrap: {
    padding: SPACING.base,
    alignItems: 'center',
  },
  itemRow: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.base,
    gap: SPACING.sm,
  },
  itemTop: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  itemTitle: {
    flex: 1,
  },
  itemActions: {
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chipBtn: {
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    minHeight: 28,
  },
  spacer: {
    flex: 1,
  },
  miniBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
