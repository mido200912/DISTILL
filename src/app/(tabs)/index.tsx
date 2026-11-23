import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Moon, Sun } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import type { Task, TaskRole } from '@/data/db/schema';
import {
  BacklogDrawer,
  buildDailyTimelineSummary,
  First60Banner,
  formatDisplayDate,
  getPlannerCopy,
  HighlightCard,
  SecondarySlots,
  TaskEditorSheet,
  TimelineBufferSection,
  type TaskEditorDraft,
} from '@/features/planner';
import {
  MAX_SECONDARY_TASKS,
  useShieldStore,
  useTaskStore,
  useThemeStore,
  useTimelineStore,
} from '@/stores';
import { getRowDirection, RADIUS, SPACING } from '@/theme';

export default function TodayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { mode, colors, isRTL, language, setThemePreference, setLanguagePreference } =
    useThemeStore();
  const {
    activeDateIso,
    tasks,
    addTask,
    editTask,
    setTaskStatus,
    removeTask,
  } = useTaskStore();
  const {
    blocks,
    wakeTime,
    sleepTime,
    first60Enabled,
    first60UnlockedDate,
    setWakeSleepSchedule,
    unlockFirst60ForDate,
    isFirst60ShieldActive,
  } = useTimelineStore();

  const copy = getPlannerCopy(language);
  const rowDir = getRowDirection(isRTL);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetInitialRole, setSheetInitialRole] = useState<TaskRole>('highlight');
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const highlight = useMemo(
    () => tasks.find((t) => t.role === 'highlight') ?? null,
    [tasks],
  );
  const secondaryTasks = useMemo(
    () => tasks.filter((t) => t.role === 'secondary'),
    [tasks],
  );
  const backlogTasks = useMemo(
    () => tasks.filter((t) => t.role === 'backlog'),
    [tasks],
  );
  const dayWon = Boolean(highlight && highlight.status === 'done');

  const timelineSummary = useMemo(
    () => buildDailyTimelineSummary(tasks, blocks, wakeTime, sleepTime),
    [tasks, blocks, wakeTime, sleepTime],
  );

  // Re-evaluate whenever schedule or unlock state changes
  const first60Active = useMemo(
    () => isFirst60ShieldActive(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [first60Enabled, wakeTime, first60UnlockedDate],
  );

  const dateLabel = useMemo(
    () => formatDisplayDate(new Date(), language),
    [language],
  );

  const openCreateSheet = (role: TaskRole) => {
    setEditingTask(null);
    setSheetInitialRole(role);
    setSheetVisible(true);
  };

  const openEditSheet = (task: Task) => {
    setEditingTask(task);
    setSheetInitialRole(task.role);
    setSheetVisible(true);
  };

  const handleSaveDraft = (draft: TaskEditorDraft) => {
    if (draft.id) {
      // If promoting an edited task to highlight while another highlight exists, demote old highlight
      if (draft.role === 'highlight' && highlight && highlight.id !== draft.id) {
        editTask(highlight.id, { role: 'backlog' });
      }
      editTask(draft.id, {
        title: draft.title,
        role: draft.role,
        block_type: draft.block_type,
        estimated_minutes: draft.estimated_minutes,
        start_time: draft.start_time,
      });
      return;
    }

    addTask({
      title: draft.title,
      role: draft.role,
      block_type: draft.block_type,
      estimated_minutes: draft.estimated_minutes,
      start_time: draft.start_time,
      date_iso: activeDateIso,
      demoteExistingHighlight: draft.role === 'highlight',
    });
  };

  const handleToggleComplete = (task: Task) => {
    const nextStatus = task.status === 'done' ? 'pending' : 'done';
    setTaskStatus(task.id, nextStatus);
  };

  const handleStartFocus = (task: Task) => {
    if (task.role === 'highlight' && first60Active) {
      unlockFirst60ForDate(activeDateIso);
      useShieldStore.getState().syncToNative().catch(() => {});
    }
    router.push({ pathname: '/focus', params: { taskId: task.id } });
  };

  const handleStartFirstStep = () => {
    unlockFirst60ForDate(activeDateIso);
    useShieldStore.getState().syncToNative().catch(() => {});
    if (highlight) {
      router.push({ pathname: '/focus', params: { taskId: highlight.id } });
    } else {
      openCreateSheet('highlight');
    }
  };

  const handlePromoteToHighlight = (task: Task) => {
    if (highlight && highlight.id !== task.id) {
      editTask(highlight.id, { role: 'backlog' });
    }
    editTask(task.id, { role: 'highlight', block_type: 'deep' });
  };

  const handlePromoteToSecondary = (task: Task) => {
    editTask(task.id, { role: 'secondary' });
  };

  const handleUpdateWakeSleep = (nextWake: string, nextSleep: string) => {
    const updated = setWakeSleepSchedule(nextWake, nextSleep);
    if (updated) {
      useShieldStore.getState().syncToNative().catch(() => {});
    }
  };

  const toggleTheme = () => {
    setThemePreference(mode === 'dark' ? 'light' : 'dark');
  };

  const toggleLanguage = () => {
    setLanguagePreference(language === 'ar' ? 'en' : 'ar');
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg.primary }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + SPACING.md,
            paddingBottom: insets.bottom + 112,
          },
        ]}
      >
        {/* Top Bar: Brand Date + Day Won + Theme & Language Toggles */}
        <View style={[styles.header, { flexDirection: rowDir }]}>
          <View style={styles.headerLeft}>
            <View style={[styles.titleLine, { flexDirection: rowDir }]}>
              <ThemedText variant="display">DISTILL</ThemedText>
              {dayWon ? (
                <View
                  testID="day-won-badge"
                  style={[
                    styles.dayWonPill,
                    {
                      backgroundColor: 'rgba(34, 197, 94, 0.14)',
                      borderColor: colors.status.success,
                      flexDirection: rowDir,
                    },
                  ]}
                >
                  <CheckCircle2
                    color={colors.status.success}
                    size={13}
                    strokeWidth={2.2}
                  />
                  <ThemedText variant="caption" colorRole="success">
                    {copy.dayWon}
                  </ThemedText>
                </View>
              ) : null}
            </View>
            <ThemedText
              variant="subhead"
              colorRole="secondary"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {dateLabel}
            </ThemedText>
          </View>

          <View style={[styles.controlsRow, { flexDirection: rowDir }]}>
            <PressableScale
              testID="language-toggle-btn"
              accessibilityLabel="Toggle language"
              haptic="selection"
              onPress={toggleLanguage}
              style={[
                styles.controlChip,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                },
              ]}
            >
              <ThemedText variant="caption" style={styles.tabular}>
                {language === 'ar' ? 'EN' : 'عربي'}
              </ThemedText>
            </PressableScale>

            <PressableScale
              testID="theme-toggle-btn"
              accessibilityLabel="Toggle theme"
              haptic="selection"
              onPress={toggleTheme}
              style={[
                styles.controlIcon,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                },
              ]}
            >
              {mode === 'dark' ? (
                <Sun color={colors.text.primary} size={17} strokeWidth={1.8} />
              ) : (
                <Moon color={colors.text.primary} size={17} strokeWidth={1.8} />
              )}
            </PressableScale>
          </View>
        </View>

        {/* First-60-Minutes Morning Shield */}
        <First60Banner
          wakeTime={wakeTime}
          isActive={first60Active}
          onStartFirstStep={handleStartFirstStep}
        />

        {/* 1 Daily Highlight Hero Card */}
        <HighlightCard
          task={highlight}
          onCreateHighlight={() => openCreateSheet('highlight')}
          onEditHighlight={openEditSheet}
          onToggleComplete={handleToggleComplete}
          onStartFocus={handleStartFocus}
        />

        {/* 2 Secondary Task Slots (Hard Cap = 2) */}
        <SecondarySlots
          tasks={secondaryTasks}
          onAddSecondary={() => openCreateSheet('secondary')}
          onAddToBacklog={() => openCreateSheet('backlog')}
          onEditTask={openEditSheet}
          onToggleComplete={handleToggleComplete}
          onStartFocus={handleStartFocus}
        />

        {/* 3-Block Timeline & Live 20% Buffer Engine */}
        <TimelineBufferSection
          summary={timelineSummary}
          wakeTime={wakeTime}
          sleepTime={sleepTime}
          onUpdateWakeSleep={handleUpdateWakeSleep}
        />

        {/* Collapsible Backlog Drawer */}
        <BacklogDrawer
          tasks={backlogTasks}
          canPromoteToSecondary={secondaryTasks.length < MAX_SECONDARY_TASKS}
          onAddBacklog={() => openCreateSheet('backlog')}
          onPromoteToHighlight={handlePromoteToHighlight}
          onPromoteToSecondary={handlePromoteToSecondary}
          onEditTask={openEditSheet}
          onDeleteTask={(task) => removeTask(task.id)}
        />
      </ScrollView>

      {/* Frosted-Glass Add/Edit Task Sheet */}
      <TaskEditorSheet
        visible={sheetVisible}
        initialRole={sheetInitialRole}
        editingTask={editingTask}
        hasExistingHighlight={Boolean(highlight)}
        secondaryFull={secondaryTasks.length >= MAX_SECONDARY_TASKS}
        onClose={() => setSheetVisible(false)}
        onSave={handleSaveDraft}
        onDelete={(task) => removeTask(task.id)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.base,
    gap: SPACING.lg,
  },
  header: {
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  headerLeft: {
    flex: 1,
    gap: SPACING.xxs,
  },
  titleLine: {
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  dayWonPill: {
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.xxs,
    paddingHorizontal: SPACING.sm,
  },
  controlsRow: {
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  controlChip: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingHorizontal: SPACING.md,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlIcon: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
