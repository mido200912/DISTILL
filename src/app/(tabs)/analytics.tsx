import React, { useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3,
  CheckCircle2,
  Flame,
  Scissors,
  ShieldCheck,
} from 'lucide-react-native';
import { EmptyState } from '@/components/empty-state';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { openNativeSettings } from '@/data/sync/native-shield-bridge';
import { getAnalyticsCopy } from '@/features/analytics';
import {
  buildDailyTimelineSummary,
  formatDurationLabel,
} from '@/features/planner';
import {
  useShieldStore,
  useTaskStore,
  useThemeStore,
  useTimelineStore,
} from '@/stores';
import { getRowDirection, RADIUS, SPACING } from '@/theme';

export default function AnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const { colors, isRTL, language } = useThemeStore();
  const {
    summary,
    dailyUsageStats,
    permissions,
    refreshDailyUsageStats,
    drainNativeEvents,
  } = useShieldStore();
  const { tasks } = useTaskStore();
  const { blocks, wakeTime, sleepTime } = useTimelineStore();

  const copy = getAnalyticsCopy(language);
  const rowDir = getRowDirection(isRTL);

  useEffect(() => {
    drainNativeEvents().catch(() => {});
    refreshDailyUsageStats().catch(() => {});
  }, [drainNativeEvents, refreshDailyUsageStats]);

  const highlight = useMemo(
    () => tasks.find((t) => t.role === 'highlight') ?? null,
    [tasks],
  );
  const dayWon = Boolean(highlight && highlight.status === 'done');

  const timeline = useMemo(
    () => buildDailyTimelineSummary(tasks, blocks, wakeTime, sleepTime),
    [tasks, blocks, wakeTime, sleepTime],
  );

  const maxUsageSec = useMemo(
    () =>
      dailyUsageStats.reduce((max, item) => Math.max(max, item.durationSec), 1),
    [dailyUsageStats],
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.bg.primary }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + SPACING.md,
            paddingBottom: insets.bottom + 112,
          },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <ThemedText
            variant="display"
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          >
            {copy.title}
          </ThemedText>
          <ThemedText
            variant="subhead"
            colorRole="secondary"
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          >
            {copy.subtitle}
          </ThemedText>
        </View>

        {/* Primary Anti-Scrolling Metrics */}
        <View style={[styles.kpiGrid, { flexDirection: rowDir }]}>
          <View
            style={[
              styles.kpiCard,
              {
                backgroundColor: colors.bg.surface,
                borderColor: colors.accent.focus,
              },
            ]}
          >
            <View style={[styles.kpiTop, { flexDirection: rowDir }]}>
              <Scissors color={colors.accent.focus} size={16} strokeWidth={2} />
              <ThemedText variant="caption" colorRole="focus">
                {copy.reelsBlocked}
              </ThemedText>
            </View>
            <ThemedText
              variant="display"
              colorRole="focus"
              style={styles.tabular}
            >
              {summary.reelsBlocked}
            </ThemedText>
          </View>

          <View
            style={[
              styles.kpiCard,
              {
                backgroundColor: colors.bg.surface,
                borderColor: colors.border.subtle,
              },
            ]}
          >
            <View style={[styles.kpiTop, { flexDirection: rowDir }]}>
              <ShieldCheck
                color={colors.status.success}
                size={16}
                strokeWidth={2}
              />
              <ThemedText variant="caption" colorRole="secondary">
                {copy.frictionWins}
              </ThemedText>
            </View>
            <ThemedText variant="display" style={styles.tabular}>
              {summary.frictionCancels}
            </ThemedText>
          </View>
        </View>

        {/* Focus Consistency */}
        <View
          style={[
            styles.focusCard,
            {
              backgroundColor: colors.bg.surface,
              borderColor: dayWon
                ? colors.status.success
                : colors.border.subtle,
            },
          ]}
        >
          <View style={[styles.focusTop, { flexDirection: rowDir }]}>
            <View style={[styles.focusTitleRow, { flexDirection: rowDir }]}>
              {dayWon ? (
                <CheckCircle2 color={colors.status.success} size={18} />
              ) : (
                <Flame color={colors.accent.focus} size={18} />
              )}
              <ThemedText variant="headline">{copy.focusSection}</ThemedText>
            </View>
            <ThemedText
              variant="caption"
              colorRole={dayWon ? 'success' : 'secondary'}
            >
              {dayWon ? copy.highlightWon : copy.highlightPending}
            </ThemedText>
          </View>

          <View style={[styles.focusMetaRow, { flexDirection: rowDir }]}>
            <View style={styles.focusMetric}>
              <ThemedText variant="caption" colorRole="muted">
                {copy.deepWorkLogged}
              </ThemedText>
              <ThemedText variant="title" style={styles.tabular}>
                {formatDurationLabel(timeline.deepMinutes, language)}
              </ThemedText>
            </View>

            <View style={styles.focusMetric}>
              <ThemedText variant="caption" colorRole="muted">
                {copy.sessionsExpired}
              </ThemedText>
              <ThemedText variant="title" style={styles.tabular}>
                {summary.sessionsExpired}
              </ThemedText>
            </View>
          </View>
        </View>

        {/* Tracked Screen Time Per App */}
        <View style={styles.section}>
          <ThemedText
            variant="headline"
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          >
            {copy.screenTimeSection}
          </ThemedText>

          {dailyUsageStats.length === 0 ? (
            <View style={styles.emptyWrap}>
              <EmptyState
                icon={
                  <BarChart3
                    color={colors.text.secondary}
                    size={26}
                    strokeWidth={1.75}
                  />
                }
                label={copy.screenTimeSection}
                title={copy.emptyUsageTitle}
                description={copy.emptyUsageBody}
              />
              {!permissions.usageAccess ? (
                <PressableScale
                  haptic="light"
                  onPress={() => {
                    openNativeSettings('usageAccess').catch(() => {});
                  }}
                  style={[
                    styles.grantBtn,
                    { backgroundColor: colors.accent.focus },
                  ]}
                >
                  <ThemedText variant="subhead" style={styles.whiteText}>
                    {copy.grantUsageBtn}
                  </ThemedText>
                </PressableScale>
              ) : null}
            </View>
          ) : (
            <View
              style={[
                styles.usageGroup,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                },
              ]}
            >
              {dailyUsageStats.slice(0, 8).map((item, idx) => {
                const ratio = Math.max(
                  0.04,
                  Math.min(1, item.durationSec / maxUsageSec),
                );
                const mins = Math.max(1, Math.round(item.durationSec / 60));
                return (
                  <View
                    key={item.packageName}
                    style={[
                      styles.usageRow,
                      {
                        borderBottomWidth:
                          idx < Math.min(dailyUsageStats.length, 8) - 1
                            ? StyleSheet.hairlineWidth
                            : 0,
                        borderBottomColor: colors.border.subtle,
                      },
                    ]}
                  >
                    <View
                      style={[styles.usageTopLine, { flexDirection: rowDir }]}
                    >
                      <ThemedText variant="subhead">{item.appLabel}</ThemedText>
                      <ThemedText
                        variant="caption"
                        colorRole="secondary"
                        style={styles.tabular}
                      >
                        {formatDurationLabel(mins, language)} · {item.openCount}{' '}
                        {copy.opensLabel}
                      </ThemedText>
                    </View>
                    <View
                      style={[
                        styles.barTrack,
                        { backgroundColor: colors.bg.elevated },
                      ]}
                    >
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${Math.round(ratio * 100)}%`,
                            backgroundColor: colors.text.primary,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    paddingHorizontal: SPACING.base,
    gap: SPACING.lg,
  },
  header: {
    gap: SPACING.xxs,
  },
  kpiGrid: {
    gap: SPACING.sm,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    gap: SPACING.sm,
  },
  kpiTop: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  focusCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    gap: SPACING.md,
  },
  focusTop: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  focusTitleRow: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  focusMetaRow: {
    gap: SPACING.lg,
  },
  focusMetric: {
    flex: 1,
    gap: SPACING.xxs,
  },
  section: {
    gap: SPACING.sm,
  },
  emptyWrap: {
    gap: SPACING.sm,
  },
  grantBtn: {
    height: 46,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  usageGroup: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  usageRow: {
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  usageTopLine: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  barTrack: {
    height: 6,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
  whiteText: { color: '#FFFFFF' },
  tabular: { fontVariant: ['tabular-nums'] },
});
