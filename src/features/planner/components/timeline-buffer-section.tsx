import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import {
  AlertTriangle,
  Clock,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { formatDurationLabel, getPlannerCopy } from '@/features/planner/copy';
import type { DailyTimelineSummary } from '@/features/planner/planner-logic';
import { useThemeStore } from '@/stores/use-theme-store';
import { getRowDirection, RADIUS, SPACING } from '@/theme';
import { isValidHHMM } from '@/utils/time';

export interface TimelineBufferSectionProps {
  summary: DailyTimelineSummary;
  wakeTime: string;
  sleepTime: string;
  onUpdateWakeSleep: (wakeTime: string, sleepTime: string) => void;
}

export function TimelineBufferSection({
  summary,
  wakeTime,
  sleepTime,
  onUpdateWakeSleep,
}: TimelineBufferSectionProps) {
  const { colors, isRTL, language } = useThemeStore();
  const copy = getPlannerCopy(language);
  const rowDir = getRowDirection(isRTL);

  const [editingWindow, setEditingWindow] = useState(false);
  const [wakeDraft, setWakeDraft] = useState(wakeTime);
  const [sleepDraft, setSleepDraft] = useState(sleepTime);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const { bufferMetrics } = summary;
  const scheduledPct = Math.round(summary.scheduledRatio * 100);
  const bufferPct = Math.max(0, Math.round(bufferMetrics.actualBufferRatio * 100));
  const overpackMinutes = Math.max(
    0,
    bufferMetrics.scheduledMinutes - bufferMetrics.maxSchedulableMinutes,
  );

  const handleOpenEditor = () => {
    setWakeDraft(wakeTime);
    setSleepDraft(sleepTime);
    setScheduleError(null);
    setEditingWindow((prev) => !prev);
  };

  const handleSaveSchedule = () => {
    const cleanWake = wakeDraft.trim();
    const cleanSleep = sleepDraft.trim();
    if (!isValidHHMM(cleanWake) || !isValidHHMM(cleanSleep)) {
      setScheduleError('HH:mm (00:00 – 23:59)');
      return;
    }
    onUpdateWakeSleep(cleanWake, cleanSleep);
    setScheduleError(null);
    setEditingWindow(false);
  };

  return (
    <View style={styles.section}>
      <View style={[styles.sectionHeader, { flexDirection: rowDir }]}>
        <View style={[styles.headerTitleGroup, { flexDirection: rowDir }]}>
          <Layers color={colors.text.secondary} size={16} strokeWidth={1.8} />
          <ThemedText variant="headline">{copy.timelineSection}</ThemedText>
        </View>

        <PressableScale
          testID="wake-sleep-edit-toggle"
          haptic="selection"
          onPress={handleOpenEditor}
          style={[
            styles.windowPill,
            {
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
              flexDirection: rowDir,
            },
          ]}
        >
          <SlidersHorizontal
            color={colors.text.secondary}
            size={12}
            strokeWidth={1.8}
          />
          <ThemedText
            variant="caption"
            colorRole="secondary"
            style={styles.tabular}
          >
            {wakeTime} – {sleepTime}
          </ThemedText>
        </PressableScale>
      </View>

      {editingWindow ? (
        <View
          testID="wake-sleep-editor"
          style={[
            styles.editorCard,
            {
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.strong,
            },
          ]}
        >
          <View style={[styles.inputsRow, { flexDirection: rowDir }]}>
            <View style={styles.inputCol}>
              <ThemedText variant="caption" colorRole="secondary">
                {copy.wakeLabel}
              </ThemedText>
              <TextInput
                value={wakeDraft}
                onChangeText={setWakeDraft}
                placeholder="07:00"
                placeholderTextColor={colors.text.muted}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                style={[
                  styles.timeInput,
                  {
                    backgroundColor: colors.bg.elevated,
                    borderColor: colors.border.subtle,
                    color: colors.text.primary,
                  },
                ]}
              />
            </View>

            <View style={styles.inputCol}>
              <ThemedText variant="caption" colorRole="secondary">
                {copy.sleepLabel}
              </ThemedText>
              <TextInput
                value={sleepDraft}
                onChangeText={setSleepDraft}
                placeholder="23:00"
                placeholderTextColor={colors.text.muted}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                style={[
                  styles.timeInput,
                  {
                    backgroundColor: colors.bg.elevated,
                    borderColor: colors.border.subtle,
                    color: colors.text.primary,
                  },
                ]}
              />
            </View>
          </View>

          {scheduleError ? (
            <ThemedText variant="caption" colorRole="danger">
              {scheduleError}
            </ThemedText>
          ) : null}

          <View style={[styles.editorButtons, { flexDirection: rowDir }]}>
            <PressableScale
              haptic="selection"
              onPress={() => setEditingWindow(false)}
              style={[
                styles.editorBtn,
                { backgroundColor: colors.bg.elevated },
              ]}
            >
              <ThemedText variant="caption" colorRole="secondary">
                {copy.cancel}
              </ThemedText>
            </PressableScale>
            <PressableScale
              testID="save-wake-sleep-btn"
              haptic="light"
              onPress={handleSaveSchedule}
              style={[
                styles.editorBtn,
                { backgroundColor: colors.text.primary },
              ]}
            >
              <ThemedText
                variant="caption"
                style={{ color: colors.bg.primary }}
              >
                {copy.saveSchedule}
              </ThemedText>
            </PressableScale>
          </View>
        </View>
      ) : null}

      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.bg.surface,
            borderColor: bufferMetrics.isOverpacked
              ? colors.status.warning
              : colors.border.subtle,
          },
        ]}
      >
        {/* 3-Block Segmented Energy Bar with 80% Buffer Threshold Line */}
        <View style={styles.barWrap}>
          <View
            style={[
              styles.barTrack,
              {
                backgroundColor: colors.bg.elevated,
                flexDirection: rowDir,
              },
            ]}
          >
            {summary.deepRatio > 0 ? (
              <View
                style={[
                  styles.barSegment,
                  {
                    width: `${Math.round(summary.deepRatio * 100)}%`,
                    backgroundColor: colors.accent.focus,
                  },
                ]}
              />
            ) : null}
            {summary.shallowRatio > 0 ? (
              <View
                style={[
                  styles.barSegment,
                  {
                    width: `${Math.round(summary.shallowRatio * 100)}%`,
                    backgroundColor: colors.text.secondary,
                  },
                ]}
              />
            ) : null}
          </View>
          {/* 80% waking ceiling tick (20% buffer start) */}
          <View
            style={[
              styles.thresholdMarker,
              {
                backgroundColor: colors.text.primary,
                left: isRTL ? '20%' : '80%',
              },
            ]}
          />
        </View>

        {/* Live 3-Block Breakdown */}
        <View style={[styles.blocksGrid, { flexDirection: rowDir }]}>
          <View style={styles.blockCell}>
            <View style={[styles.dotRow, { flexDirection: rowDir }]}>
              <View
                style={[styles.dot, { backgroundColor: colors.accent.focus }]}
              />
              <ThemedText variant="caption" colorRole="secondary">
                {copy.deepWork}
              </ThemedText>
            </View>
            <ThemedText variant="headline" style={styles.tabular}>
              {formatDurationLabel(summary.deepMinutes, language)}
            </ThemedText>
          </View>

          <View style={styles.blockCell}>
            <View style={[styles.dotRow, { flexDirection: rowDir }]}>
              <View
                style={[styles.dot, { backgroundColor: colors.text.secondary }]}
              />
              <ThemedText variant="caption" colorRole="secondary">
                {copy.shallowWork}
              </ThemedText>
            </View>
            <ThemedText variant="headline" style={styles.tabular}>
              {formatDurationLabel(summary.shallowMinutes, language)}
            </ThemedText>
          </View>

          <View style={styles.blockCell}>
            <View style={[styles.dotRow, { flexDirection: rowDir }]}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: bufferMetrics.isOverpacked
                      ? colors.status.warning
                      : colors.status.success,
                  },
                ]}
              />
              <ThemedText variant="caption" colorRole="secondary">
                {copy.bufferBlock}
              </ThemedText>
            </View>
            <ThemedText
              variant="headline"
              colorRole={bufferMetrics.isOverpacked ? 'warning' : 'primary'}
              style={styles.tabular}
            >
              {formatDurationLabel(
                bufferMetrics.remainingBufferMinutes,
                language,
              )}
            </ThemedText>
          </View>
        </View>

        {/* Live Buffer Status Footer */}
        <View
          testID={
            bufferMetrics.isOverpacked
              ? 'buffer-overpack-warning'
              : 'buffer-healthy-status'
          }
          style={[
            styles.statusStrip,
            {
              backgroundColor: bufferMetrics.isOverpacked
                ? 'rgba(245, 158, 11, 0.12)'
                : colors.bg.elevated,
              flexDirection: rowDir,
            },
          ]}
        >
          {bufferMetrics.isOverpacked ? (
            <AlertTriangle
              color={colors.status.warning}
              size={15}
              strokeWidth={2}
            />
          ) : (
            <ShieldCheck
              color={colors.status.success}
              size={15}
              strokeWidth={2}
            />
          )}

          <View style={styles.statusTextWrap}>
            <ThemedText
              variant="caption"
              colorRole={bufferMetrics.isOverpacked ? 'warning' : 'secondary'}
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {bufferMetrics.isOverpacked
                ? `${copy.bufferOverpacked} (+${formatDurationLabel(overpackMinutes, language)})`
                : copy.bufferHealthy}
            </ThemedText>
          </View>

          <View style={[styles.pctGroup, { flexDirection: rowDir }]}>
            <Clock color={colors.text.muted} size={12} strokeWidth={1.8} />
            <ThemedText
              variant="caption"
              colorRole={bufferMetrics.isOverpacked ? 'warning' : 'muted'}
              style={styles.tabular}
            >
              {scheduledPct}% / {bufferPct}%
            </ThemedText>
          </View>
        </View>
      </View>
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
    gap: SPACING.sm,
  },
  headerTitleGroup: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  windowPill: {
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    minHeight: 32,
  },
  editorCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    gap: SPACING.md,
  },
  inputsRow: {
    gap: SPACING.md,
  },
  inputCol: {
    flex: 1,
    gap: SPACING.xs,
  },
  timeInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    minHeight: 44,
  },
  editorButtons: {
    justifyContent: 'flex-end',
    gap: SPACING.sm,
  },
  editorBtn: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.base,
    minHeight: 38,
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    gap: SPACING.base,
  },
  barWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  barTrack: {
    height: 10,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  barSegment: {
    height: '100%',
  },
  thresholdMarker: {
    position: 'absolute',
    top: -3,
    bottom: -3,
    width: 2,
    borderRadius: 1,
    opacity: 0.7,
  },
  blocksGrid: {
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  blockCell: {
    flex: 1,
    gap: SPACING.xs,
  },
  dotRow: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: RADIUS.full,
  },
  statusStrip: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusTextWrap: {
    flex: 1,
  },
  pctGroup: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
