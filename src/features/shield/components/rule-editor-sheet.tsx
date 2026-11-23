import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Minus, Plus, Trash2, X } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import type { ShieldRule } from '@/data/db/schema';
import {
  getNativeInstalledApps,
  type InstalledLaunchableApp,
} from '@/data/sync/native-shield-bridge';
import { getShieldCopy, POPULAR_SOCIAL_PRESETS } from '@/features/shield/copy';
import { useThemeStore } from '@/stores/use-theme-store';
import { getRowDirection, RADIUS, SPACING } from '@/theme';
import { isValidHHMM } from '@/utils/time';

export interface RuleEditorSheetProps {
  visible: boolean;
  editingRule: ShieldRule | null;
  existingPackages: string[];
  onClose: () => void;
  onSave: (rule: ShieldRule) => void;
  onDelete?: (packageName: string) => void;
}

export function RuleEditorSheet({
  visible,
  editingRule,
  existingPackages,
  onClose,
  onSave,
  onDelete,
}: RuleEditorSheetProps) {
  const insets = useSafeAreaInsets();
  const { colors, mode, isRTL, language } = useThemeStore();
  const copy = getShieldCopy(language);
  const rowDir = getRowDirection(isRTL);

  const [installedApps, setInstalledApps] = useState<InstalledLaunchableApp[]>(
    [],
  );
  const [search, setSearch] = useState('');
  const [packageName, setPackageName] = useState('');
  const [appLabel, setAppLabel] = useState('');
  const [blockReelsOnly, setBlockReelsOnly] = useState(true);
  const [dailyOpenLimit, setDailyOpenLimit] = useState(5);
  const [sessionMinutesLimit, setSessionMinutesLimit] = useState(7);
  const [windowStart, setWindowStart] = useState('');
  const [windowEnd, setWindowEnd] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (editingRule) {
      setPackageName(editingRule.package_name);
      setAppLabel(editingRule.app_label);
      setBlockReelsOnly(editingRule.block_reels_only);
      setDailyOpenLimit(editingRule.daily_open_limit);
      setSessionMinutesLimit(editingRule.session_minutes_limit);
      setWindowStart(editingRule.allowed_window_start ?? '');
      setWindowEnd(editingRule.allowed_window_end ?? '');
    } else {
      setPackageName('');
      setAppLabel('');
      setBlockReelsOnly(true);
      setDailyOpenLimit(5);
      setSessionMinutesLimit(7);
      setWindowStart('');
      setWindowEnd('');
      setSearch('');
      getNativeInstalledApps()
        .then((apps) => setInstalledApps(apps))
        .catch(() => setInstalledApps([]));
    }
    setError(null);
  }, [visible, editingRule]);

  const pickerCandidates = useMemo(() => {
    const source: InstalledLaunchableApp[] =
      installedApps.length > 0
        ? installedApps
        : POPULAR_SOCIAL_PRESETS.map((p) => ({
            packageName: p.packageName,
            appLabel: p.appLabel,
          }));

    const existingSet = new Set(existingPackages);
    const q = search.trim().toLowerCase();
    return source
      .filter((app) => !existingSet.has(app.packageName))
      .filter(
        (app) =>
          q.length === 0 ||
          app.appLabel.toLowerCase().includes(q) ||
          app.packageName.toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [installedApps, existingPackages, search]);

  const handleSave = () => {
    const cleanPkg = packageName.trim();
    const cleanLabel = appLabel.trim() || cleanPkg;
    if (!cleanPkg || !cleanPkg.includes('.')) {
      setError('Enter a valid Android package (e.g. com.instagram.android)');
      return;
    }

    const cleanStart = windowStart.trim();
    const cleanEnd = windowEnd.trim();
    if ((cleanStart || cleanEnd) && (!isValidHHMM(cleanStart) || !isValidHHMM(cleanEnd))) {
      setError('Window requires both Start and End in HH:mm (00:00–23:59)');
      return;
    }

    onSave({
      package_name: cleanPkg,
      app_label: cleanLabel,
      block_reels_only: blockReelsOnly,
      daily_open_limit: dailyOpenLimit,
      session_minutes_limit: sessionMinutesLimit,
      allowed_window_start: cleanStart && cleanEnd ? cleanStart : null,
      allowed_window_end: cleanStart && cleanEnd ? cleanEnd : null,
      is_enabled: editingRule ? editingRule.is_enabled : true,
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.avoidWrap}
        >
          <View
            style={[
              styles.sheet,
              {
                borderColor: colors.border.subtle,
                paddingBottom: Math.max(insets.bottom, SPACING.base),
              },
            ]}
          >
            <BlurView
              intensity={44}
              tint={mode}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: colors.bg.glass },
              ]}
            />

            <View style={[styles.header, { flexDirection: rowDir }]}>
              <ThemedText variant="title">
                {editingRule ? copy.sheetEditTitle : copy.sheetAddTitle}
              </ThemedText>
              <PressableScale
                haptic="selection"
                onPress={onClose}
                style={[styles.closeBtn, { backgroundColor: colors.bg.elevated }]}
              >
                <X color={colors.text.secondary} size={18} />
              </PressableScale>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.body}
            >
              {!editingRule ? (
                <View style={styles.field}>
                  <ThemedText
                    variant="caption"
                    colorRole="secondary"
                    style={{ textAlign: isRTL ? 'right' : 'left' }}
                  >
                    {copy.pickAppLabel}
                  </ThemedText>
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder={copy.searchAppsPlaceholder}
                    placeholderTextColor={colors.text.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.bg.elevated,
                        borderColor: colors.border.subtle,
                        color: colors.text.primary,
                      },
                    ]}
                  />
                  <View style={[styles.chipsRow, { flexDirection: rowDir }]}>
                    {pickerCandidates.map((app) => {
                      const selected = packageName === app.packageName;
                      return (
                        <PressableScale
                          key={app.packageName}
                          haptic="selection"
                          onPress={() => {
                            setPackageName(app.packageName);
                            setAppLabel(app.appLabel);
                            setError(null);
                          }}
                          style={[
                            styles.appChip,
                            {
                              backgroundColor: selected
                                ? colors.accent.focus
                                : colors.bg.surface,
                              borderColor: selected
                                ? colors.accent.focus
                                : colors.border.subtle,
                            },
                          ]}
                        >
                          <ThemedText
                            variant="caption"
                            style={{
                              color: selected
                                ? '#FFFFFF'
                                : colors.text.primary,
                            }}
                          >
                            {app.appLabel}
                          </ThemedText>
                        </PressableScale>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Package & Label inputs */}
              <View style={styles.field}>
                <ThemedText
                  variant="caption"
                  colorRole="secondary"
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                >
                  {copy.customPackageLabel}
                </ThemedText>
                <TextInput
                  value={appLabel}
                  onChangeText={setAppLabel}
                  placeholder={copy.appLabelPlaceholder}
                  placeholderTextColor={colors.text.muted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg.elevated,
                      borderColor: colors.border.subtle,
                      color: colors.text.primary,
                    },
                  ]}
                />
                <TextInput
                  value={packageName}
                  onChangeText={setPackageName}
                  editable={!editingRule}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder={copy.packagePlaceholder}
                  placeholderTextColor={colors.text.muted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg.elevated,
                      borderColor: colors.border.subtle,
                      color: editingRule
                        ? colors.text.muted
                        : colors.text.primary,
                    },
                  ]}
                />
              </View>

              {/* Surgical Reels / Shorts Toggle */}
              <View
                style={[
                  styles.toggleCard,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.subtle,
                    flexDirection: rowDir,
                  },
                ]}
              >
                <View style={styles.toggleText}>
                  <ThemedText
                    variant="subhead"
                    style={{ textAlign: isRTL ? 'right' : 'left' }}
                  >
                    {copy.surgicalReelsLabel}
                  </ThemedText>
                  <ThemedText
                    variant="caption"
                    colorRole="secondary"
                    style={{ textAlign: isRTL ? 'right' : 'left' }}
                  >
                    {copy.surgicalReelsHint}
                  </ThemedText>
                </View>
                <Switch
                  value={blockReelsOnly}
                  onValueChange={setBlockReelsOnly}
                  trackColor={{
                    false: colors.border.subtle,
                    true: colors.accent.focus,
                  }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {/* Daily Open Limit */}
              <View style={[styles.stepperRow, { flexDirection: rowDir }]}>
                <View style={styles.flexOne}>
                  <ThemedText
                    variant="subhead"
                    style={{ textAlign: isRTL ? 'right' : 'left' }}
                  >
                    {copy.dailyOpenLimitLabel}
                  </ThemedText>
                  <ThemedText
                    variant="caption"
                    colorRole="muted"
                    style={{ textAlign: isRTL ? 'right' : 'left' }}
                  >
                    {copy.dailyOpenUnlimitedHint}
                  </ThemedText>
                </View>
                <View style={[styles.stepperControls, { flexDirection: rowDir }]}>
                  <PressableScale
                    haptic="selection"
                    onPress={() => setDailyOpenLimit((n) => Math.max(0, n - 1))}
                    style={[styles.stepBtn, { backgroundColor: colors.bg.elevated }]}
                  >
                    <Minus color={colors.text.primary} size={14} />
                  </PressableScale>
                  <ThemedText variant="headline" style={styles.tabular}>
                    {dailyOpenLimit}
                  </ThemedText>
                  <PressableScale
                    haptic="selection"
                    onPress={() => setDailyOpenLimit((n) => Math.min(30, n + 1))}
                    style={[styles.stepBtn, { backgroundColor: colors.bg.elevated }]}
                  >
                    <Plus color={colors.text.primary} size={14} />
                  </PressableScale>
                </View>
              </View>

              {/* Session Minutes Limit */}
              <View style={[styles.stepperRow, { flexDirection: rowDir }]}>
                <ThemedText variant="subhead" style={styles.flexOne}>
                  {copy.sessionLimitLabel}
                </ThemedText>
                <View style={[styles.stepperControls, { flexDirection: rowDir }]}>
                  <PressableScale
                    haptic="selection"
                    onPress={() =>
                      setSessionMinutesLimit((n) => Math.max(1, n - 1))
                    }
                    style={[styles.stepBtn, { backgroundColor: colors.bg.elevated }]}
                  >
                    <Minus color={colors.text.primary} size={14} />
                  </PressableScale>
                  <ThemedText variant="headline" style={styles.tabular}>
                    {sessionMinutesLimit}m
                  </ThemedText>
                  <PressableScale
                    haptic="selection"
                    onPress={() =>
                      setSessionMinutesLimit((n) => Math.min(60, n + 1))
                    }
                    style={[styles.stepBtn, { backgroundColor: colors.bg.elevated }]}
                  >
                    <Plus color={colors.text.primary} size={14} />
                  </PressableScale>
                </View>
              </View>

              {/* Allowed Scrolling Window */}
              <View style={styles.field}>
                <ThemedText
                  variant="caption"
                  colorRole="secondary"
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                >
                  {copy.allowedWindowLabel}
                </ThemedText>
                <View style={[styles.windowRow, { flexDirection: rowDir }]}>
                  <TextInput
                    value={windowStart}
                    onChangeText={setWindowStart}
                    placeholder={copy.windowStartPlaceholder}
                    placeholderTextColor={colors.text.muted}
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    style={[
                      styles.windowInput,
                      {
                        backgroundColor: colors.bg.elevated,
                        borderColor: colors.border.subtle,
                        color: colors.text.primary,
                      },
                    ]}
                  />
                  <ThemedText variant="subhead" colorRole="muted">
                    –
                  </ThemedText>
                  <TextInput
                    value={windowEnd}
                    onChangeText={setWindowEnd}
                    placeholder={copy.windowEndPlaceholder}
                    placeholderTextColor={colors.text.muted}
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    style={[
                      styles.windowInput,
                      {
                        backgroundColor: colors.bg.elevated,
                        borderColor: colors.border.subtle,
                        color: colors.text.primary,
                      },
                    ]}
                  />
                </View>
              </View>

              {error ? (
                <ThemedText variant="caption" colorRole="danger">
                  {error}
                </ThemedText>
              ) : null}

              <View style={[styles.footerRow, { flexDirection: rowDir }]}>
                {editingRule && onDelete ? (
                  <PressableScale
                    haptic="medium"
                    accessibilityLabel={copy.deleteRule}
                    onPress={() => {
                      onDelete(editingRule.package_name);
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
                  haptic="light"
                  onPress={handleSave}
                  style={[
                    styles.saveBtn,
                    { backgroundColor: colors.accent.focus },
                  ]}
                >
                  <ThemedText variant="headline" style={styles.whiteText}>
                    {copy.saveRule}
                  </ThemedText>
                </PressableScale>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    justifyContent: 'flex-end',
  },
  avoidWrap: {
    justifyContent: 'flex-end',
  },
  sheet: {
    overflow: 'hidden',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderCurve: 'continuous',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    maxHeight: '90%',
  },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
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
  body: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: SPACING.base,
  },
  field: {
    gap: SPACING.xs,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    fontSize: 15,
    minHeight: 44,
  },
  chipsRow: {
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  appChip: {
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  toggleCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.md,
    alignItems: 'center',
    gap: SPACING.md,
  },
  toggleText: {
    flex: 1,
    gap: SPACING.xxs,
  },
  stepperRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  stepperControls: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  windowRow: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  windowInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    textAlign: 'center',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    minHeight: 44,
  },
  footerRow: {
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
  whiteText: {
    color: '#FFFFFF',
  },
  flexOne: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
