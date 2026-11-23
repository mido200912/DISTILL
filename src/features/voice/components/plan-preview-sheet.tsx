import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import {
  AlertTriangle,
  ArrowDownRight,
  Check,
  Flame,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
} from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { formatDurationLabel } from '@/features/planner/copy';
import { getVoiceCopy } from '@/features/voice/copy';
import type { VoicePlan } from '@/features/voice/schema';
import { useThemeStore } from '@/stores/use-theme-store';
import {
  getDirectionalTextStyle,
  getRowDirection,
  RADIUS,
  SPACING,
} from '@/theme';
import { calculateBufferMetrics } from '@/utils/time';

export interface PlanPreviewSheetProps {
  plan: VoicePlan;
  existingScheduledMinutes: number;
  wakeTime: string;
  sleepTime: string;
  applyLockWindow: boolean;
  applying: boolean;
  onToggleApplyLockWindow: (value: boolean) => void;
  onUpdatePlan: (updater: (current: VoicePlan) => VoicePlan) => void;
  onApply: () => void;
  onBackToTranscript: () => void;
}

export function PlanPreviewSheet({
  plan,
  existingScheduledMinutes,
  wakeTime,
  sleepTime,
  applyLockWindow,
  applying,
  onToggleApplyLockWindow,
  onUpdatePlan,
  onApply,
  onBackToTranscript,
}: PlanPreviewSheetProps) {
  const { colors, mode, isRTL, language } = useThemeStore();
  const copy = getVoiceCopy(language);
  const rowDir = getRowDirection(isRTL);

  const addedMinutes =
    plan.daily_highlight.estimated_minutes +
    plan.secondary_tasks.reduce((sum, t) => sum + t.estimated_minutes, 0);

  const projectedBuffer = calculateBufferMetrics(
    wakeTime,
    sleepTime,
    existingScheduledMinutes + addedMinutes,
  );
  const projectedBufferPct = Math.max(
    0,
    Math.round(projectedBuffer.actualBufferRatio * 100),
  );

  const langBadge =
    plan.detected_language === 'mixed'
      ? copy.languageMixed
      : plan.detected_language === 'ar'
        ? copy.languageArabic
        : copy.languageEnglish;

  const moveSecondaryToBacklog = (index: number) => {
    onUpdatePlan((curr) => {
      const target = curr.secondary_tasks[index];
      if (!target) return curr;
      return {
        ...curr,
        secondary_tasks: curr.secondary_tasks.filter((_, i) => i !== index),
        backlog: [
          {
            title: target.title,
            estimated_minutes: Math.min(240, target.estimated_minutes),
            priority: 'medium',
          },
          ...curr.backlog,
        ],
      };
    });
  };

  return (
    <View
      testID="voice-plan-preview-sheet"
      style={[
        styles.outer,
        { borderColor: colors.border.subtle },
      ]}
    >
      <BlurView intensity={44} tint={mode} style={StyleSheet.absoluteFill} />
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg.glass }]}
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {/* Header Row */}
        <View style={[styles.headerRow, { flexDirection: rowDir }]}>
          <ThemedText variant="title">{copy.previewTitle}</ThemedText>
          <View
            style={[
              styles.langPill,
              { backgroundColor: colors.accent.aiSoft },
            ]}
          >
            <ThemedText variant="caption" colorRole="ai">
              {langBadge}
            </ThemedText>
          </View>
        </View>

        {/* Daily Highlight (Crimson Focus Accent) */}
        <View
          style={[
            styles.highlightCard,
            {
              backgroundColor: colors.bg.surface,
              borderColor: colors.accent.focus,
            },
          ]}
        >
          <View style={[styles.cardTop, { flexDirection: rowDir }]}>
            <View
              style={[
                styles.tagPill,
                {
                  backgroundColor: colors.accent.focusSoft,
                  flexDirection: rowDir,
                },
              ]}
            >
              <Flame color={colors.accent.focus} size={13} strokeWidth={2.2} />
              <ThemedText variant="caption" colorRole="focus">
                {copy.highlightTag}
              </ThemedText>
            </View>
            <ThemedText
              variant="caption"
              colorRole="secondary"
              style={styles.tabular}
            >
              {plan.daily_highlight.suggested_start_time}
            </ThemedText>
          </View>

          <TextInput
            value={plan.daily_highlight.title}
            onChangeText={(text) =>
              onUpdatePlan((curr) => ({
                ...curr,
                daily_highlight: { ...curr.daily_highlight, title: text || curr.daily_highlight.title },
              }))
            }
            style={[
              styles.inlineTitleInput,
              getDirectionalTextStyle(plan.daily_highlight.title, isRTL),
              {
                color: colors.text.primary,
                borderColor: colors.border.subtle,
              },
            ]}
          />

          <View style={[styles.durationRow, { flexDirection: rowDir }]}>
            <PressableScale
              haptic="selection"
              onPress={() =>
                onUpdatePlan((curr) => ({
                  ...curr,
                  daily_highlight: {
                    ...curr.daily_highlight,
                    estimated_minutes: Math.max(
                      15,
                      curr.daily_highlight.estimated_minutes - 15,
                    ),
                  },
                }))
              }
              style={[styles.stepBtn, { backgroundColor: colors.bg.elevated }]}
            >
              <Minus color={colors.text.primary} size={13} />
            </PressableScale>
            <ThemedText variant="subhead" style={styles.tabular}>
              {formatDurationLabel(
                plan.daily_highlight.estimated_minutes,
                language,
              )}
            </ThemedText>
            <PressableScale
              haptic="selection"
              onPress={() =>
                onUpdatePlan((curr) => ({
                  ...curr,
                  daily_highlight: {
                    ...curr.daily_highlight,
                    estimated_minutes: Math.min(
                      480,
                      curr.daily_highlight.estimated_minutes + 15,
                    ),
                  },
                }))
              }
              style={[styles.stepBtn, { backgroundColor: colors.bg.elevated }]}
            >
              <Plus color={colors.text.primary} size={13} />
            </PressableScale>
          </View>
        </View>

        {/* Secondary Tasks (Max 2) */}
        {plan.secondary_tasks.length > 0 ? (
          <View style={styles.section}>
            <ThemedText
              variant="caption"
              colorRole="secondary"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {copy.secondaryTag}
            </ThemedText>
            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                },
              ]}
            >
              {plan.secondary_tasks.map((task, idx) => (
                <View
                  key={`${idx}-${task.suggested_start_time}`}
                  style={[
                    styles.secondaryItem,
                    {
                      borderBottomWidth:
                        idx < plan.secondary_tasks.length - 1
                          ? StyleSheet.hairlineWidth
                          : 0,
                      borderBottomColor: colors.border.subtle,
                    },
                  ]}
                >
                  <TextInput
                    value={task.title}
                    onChangeText={(text) =>
                      onUpdatePlan((curr) => ({
                        ...curr,
                        secondary_tasks: curr.secondary_tasks.map((item, i) =>
                          i === idx
                            ? { ...item, title: text || item.title }
                            : item,
                        ),
                      }))
                    }
                    style={[
                      styles.secondaryTitleInput,
                      getDirectionalTextStyle(task.title, isRTL),
                      { color: colors.text.primary },
                    ]}
                  />
                  <View style={[styles.secondaryMeta, { flexDirection: rowDir }]}>
                    <View style={[styles.durationRow, { flexDirection: rowDir }]}>
                      <PressableScale
                        haptic="selection"
                        onPress={() =>
                          onUpdatePlan((curr) => ({
                            ...curr,
                            secondary_tasks: curr.secondary_tasks.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    estimated_minutes: Math.max(
                                      10,
                                      item.estimated_minutes - 15,
                                    ),
                                  }
                                : item,
                            ),
                          }))
                        }
                        style={[
                          styles.stepBtn,
                          { backgroundColor: colors.bg.elevated },
                        ]}
                      >
                        <Minus color={colors.text.primary} size={12} />
                      </PressableScale>
                      <ThemedText
                        variant="caption"
                        colorRole="secondary"
                        style={styles.tabular}
                      >
                        {formatDurationLabel(task.estimated_minutes, language)} ·{' '}
                        {task.suggested_start_time}
                      </ThemedText>
                      <PressableScale
                        haptic="selection"
                        onPress={() =>
                          onUpdatePlan((curr) => ({
                            ...curr,
                            secondary_tasks: curr.secondary_tasks.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    estimated_minutes: Math.min(
                                      360,
                                      item.estimated_minutes + 15,
                                    ),
                                  }
                                : item,
                            ),
                          }))
                        }
                        style={[
                          styles.stepBtn,
                          { backgroundColor: colors.bg.elevated },
                        ]}
                      >
                        <Plus color={colors.text.primary} size={12} />
                      </PressableScale>
                    </View>

                    <PressableScale
                      haptic="selection"
                      onPress={() => moveSecondaryToBacklog(idx)}
                      style={[
                        styles.demoteChip,
                        {
                          backgroundColor: colors.bg.elevated,
                          flexDirection: rowDir,
                        },
                      ]}
                    >
                      <ArrowDownRight
                        color={colors.text.secondary}
                        size={12}
                        strokeWidth={2}
                      />
                      <ThemedText variant="caption" colorRole="secondary">
                        {copy.moveToBacklog}
                      </ThemedText>
                    </PressableScale>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Backlog Overflow */}
        {plan.backlog.length > 0 ? (
          <View style={styles.section}>
            <ThemedText
              variant="caption"
              colorRole="secondary"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {copy.backlogTag} ({plan.backlog.length})
            </ThemedText>
            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                },
              ]}
            >
              {plan.backlog.map((item, idx) => (
                <View
                  key={`backlog-${idx}`}
                  style={[
                    styles.backlogRow,
                    {
                      flexDirection: rowDir,
                      borderBottomWidth:
                        idx < plan.backlog.length - 1
                          ? StyleSheet.hairlineWidth
                          : 0,
                      borderBottomColor: colors.border.subtle,
                    },
                  ]}
                >
                  <ThemedText
                    variant="subhead"
                    autoDirection
                    style={styles.backlogTitle}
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
              ))}
            </View>
          </View>
        ) : null}

        {/* Recommended Focus Lock Window */}
        <View
          style={[
            styles.lockCard,
            {
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
            },
          ]}
        >
          <View style={[styles.lockTop, { flexDirection: rowDir }]}>
            <View style={[styles.lockTitleGroup, { flexDirection: rowDir }]}>
              <Lock color={colors.accent.focus} size={15} strokeWidth={2} />
              <ThemedText variant="subhead">{copy.lockWindowLabel}</ThemedText>
            </View>
            <ThemedText
              variant="subhead"
              colorRole="focus"
              style={styles.tabular}
            >
              {plan.recommended_lock_window.start} –{' '}
              {plan.recommended_lock_window.end}
            </ThemedText>
          </View>

          <ThemedText
            variant="caption"
            colorRole="secondary"
            autoDirection
          >
            {plan.recommended_lock_window.reason}
          </ThemedText>

          <View style={[styles.toggleRow, { flexDirection: rowDir }]}>
            <ThemedText variant="caption" colorRole="secondary">
              {copy.applyLockToggle}
            </ThemedText>
            <Switch
              value={applyLockWindow}
              onValueChange={onToggleApplyLockWindow}
              trackColor={{
                false: colors.border.subtle,
                true: colors.accent.focus,
              }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Live Projected 20% Buffer Strip */}
        <View
          style={[
            styles.bufferStrip,
            {
              backgroundColor: projectedBuffer.isOverpacked
                ? 'rgba(245, 158, 11, 0.14)'
                : colors.bg.surface,
              borderColor: projectedBuffer.isOverpacked
                ? colors.status.warning
                : colors.border.subtle,
              flexDirection: rowDir,
            },
          ]}
        >
          {projectedBuffer.isOverpacked ? (
            <AlertTriangle color={colors.status.warning} size={15} />
          ) : (
            <ShieldCheck color={colors.status.success} size={15} />
          )}
          <ThemedText
            variant="caption"
            colorRole={projectedBuffer.isOverpacked ? 'warning' : 'secondary'}
            style={styles.flexOne}
          >
            {copy.bufferPreviewLabel}
          </ThemedText>
          <ThemedText
            variant="caption"
            colorRole={projectedBuffer.isOverpacked ? 'warning' : 'success'}
            style={styles.tabular}
          >
            {projectedBufferPct}% (
            {formatDurationLabel(
              projectedBuffer.remainingBufferMinutes,
              language,
            )}
            )
          </ThemedText>
        </View>

        {/* Apply & Back Actions */}
        <View style={styles.actionsBlock}>
          <PressableScale
            testID="voice-apply-plan-btn"
            disabled={applying}
            haptic="medium"
            onPress={onApply}
            style={[
              styles.applyBtn,
              {
                backgroundColor: colors.accent.ai,
                flexDirection: rowDir,
              },
            ]}
          >
            <Check color="#FFFFFF" size={18} strokeWidth={2.4} />
            <ThemedText variant="headline" style={styles.whiteText}>
              {copy.applyPlanCta}
            </ThemedText>
          </PressableScale>

          <PressableScale
            haptic="selection"
            onPress={onBackToTranscript}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.bg.surface,
                borderColor: colors.border.subtle,
              },
            ]}
          >
            <ThemedText variant="subhead" colorRole="secondary">
              {copy.discard}
            </ThemedText>
          </PressableScale>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: RADIUS.xl,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  content: {
    padding: SPACING.base,
    gap: SPACING.base,
  },
  headerRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  langPill: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
  },
  highlightCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    gap: SPACING.sm,
  },
  cardTop: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tagPill: {
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.xxs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.full,
  },
  inlineTitleInput: {
    fontSize: 17,
    paddingVertical: SPACING.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  durationRow: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    gap: SPACING.xs,
  },
  groupCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  secondaryItem: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  secondaryTitleInput: {
    fontSize: 15,
    paddingVertical: 2,
  },
  secondaryMeta: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  demoteChip: {
    alignItems: 'center',
    gap: SPACING.xxs,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
  },
  backlogRow: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  backlogTitle: {
    flex: 1,
  },
  lockCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    gap: SPACING.sm,
  },
  lockTop: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lockTitleGroup: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  toggleRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.xs,
  },
  bufferStrip: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flexOne: {
    flex: 1,
  },
  actionsBlock: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  applyBtn: {
    height: 52,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  secondaryBtn: {
    height: 46,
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
