import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Lock,
  Plus,
  Scissors,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Timer,
} from 'lucide-react-native';
import { EmptyState } from '@/components/empty-state';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import type { ShieldRule } from '@/data/db/schema';
import { openNativeSettings } from '@/data/sync/native-shield-bridge';
import {
  getShieldCopy,
  isStrictModeCurrentlyActive,
  RuleEditorSheet,
  StrictModeSheet,
} from '@/features/shield';
import { useShieldStore, useThemeStore } from '@/stores';
import { getRowDirection, RADIUS, SPACING } from '@/theme';

export default function ShieldScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isRTL, language } = useThemeStore();
  const {
    rules,
    permissions,
    strictModeEnabled,
    strictModeUntilTs,
    blockDateTimeTamper,
    focusLockUntilTs,
    grayscaleInDeepWork,
    refreshPermissions,
    upsertRule,
    toggleRule,
    removeRule,
    setGrayscaleInDeepWork,
  } = useShieldStore();

  const copy = getShieldCopy(language);
  const rowDir = getRowDirection(isRTL);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [strictSheetVisible, setStrictSheetVisible] = useState(false);
  const [editingRule, setEditingRule] = useState<ShieldRule | null>(null);

  const strictActive = isStrictModeCurrentlyActive({
    strictModeEnabled,
    strictModeUntilTs,
    focusLockUntilTs,
    blockDateTimeTamper,
  });

  const hasEnabledRules = rules.some((r) => r.is_enabled);
  const missingCriticalPermission =
    hasEnabledRules && (!permissions.accessibility || !permissions.overlay);

  const strictRemainingMins =
    strictModeUntilTs && strictModeUntilTs > Date.now()
      ? Math.max(1, Math.ceil((strictModeUntilTs - Date.now()) / 60_000))
      : 0;

  useEffect(() => {
    refreshPermissions().catch(() => {});
  }, [refreshPermissions]);

  const permissionItems = [
    {
      key: 'accessibility' as const,
      label: copy.permAccessibility,
      granted: permissions.accessibility,
    },
    {
      key: 'overlay' as const,
      label: copy.permOverlay,
      granted: permissions.overlay,
    },
    {
      key: 'usageAccess' as const,
      label: copy.permUsage,
      granted: permissions.usageAccess,
    },
  ];

  const handleOpenAdd = () => {
    setEditingRule(null);
    setSheetVisible(true);
  };

  const handleOpenEdit = (rule: ShieldRule) => {
    setEditingRule(rule);
    setSheetVisible(true);
  };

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
        <View style={[styles.headerRow, { flexDirection: rowDir }]}>
          <View style={styles.headerText}>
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

          <View style={[styles.headerActions, { flexDirection: rowDir }]}>
            <PressableScale
              testID="shield-wizard-btn"
              accessibilityLabel="Setup wizard"
              haptic="selection"
              onPress={() => router.push('/onboarding')}
              style={[
                styles.wizardBtn,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                },
              ]}
            >
              <SlidersHorizontal
                color={colors.text.secondary}
                size={16}
                strokeWidth={1.8}
              />
            </PressableScale>

            <PressableScale
              testID="shield-add-app-btn"
              haptic="light"
              onPress={handleOpenAdd}
              style={[
                styles.addBtn,
                {
                  backgroundColor: colors.accent.focus,
                  flexDirection: rowDir,
                },
              ]}
            >
              <Plus color="#FFFFFF" size={16} strokeWidth={2.4} />
              <ThemedText variant="subhead" style={styles.whiteText}>
                {copy.addAppRule}
              </ThemedText>
            </PressableScale>
          </View>
        </View>

        {/* Permission Revocation Recovery Banner */}
        {missingCriticalPermission ? (
          <View
            testID="permission-revocation-banner"
            style={[
              styles.revokedBanner,
              {
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                borderColor: colors.status.warning,
                flexDirection: rowDir,
              },
            ]}
          >
            <AlertTriangle color={colors.status.warning} size={17} />
            <ThemedText
              variant="caption"
              colorRole="warning"
              style={styles.flexOne}
            >
              {isRTL
                ? 'أوقف أندرويد أحد أذونات الدرع. أعد التفعيل لاستمرار الحماية.'
                : 'Android paused a required Shield permission. Restore it to keep blocking active.'}
            </ThemedText>
            <PressableScale
              haptic="light"
              onPress={() => {
                openNativeSettings(
                  !permissions.accessibility ? 'accessibility' : 'overlay',
                ).catch(() => {});
              }}
              style={[
                styles.restorePill,
                { backgroundColor: colors.status.warning },
              ]}
            >
              <ThemedText variant="caption" style={{ color: '#0A0A0A' }}>
                {isRTL ? 'استعادة' : 'Restore'}
              </ThemedText>
            </PressableScale>
          </View>
        ) : null}

        {/* Strict Mode Control Card */}
        <PressableScale
          testID="strict-mode-card"
          haptic="selection"
          onPress={() => setStrictSheetVisible(true)}
          style={[
            styles.strictCard,
            {
              backgroundColor: strictActive
                ? colors.accent.focusSoft
                : colors.bg.surface,
              borderColor: strictActive
                ? colors.accent.focus
                : colors.border.subtle,
              flexDirection: rowDir,
            },
          ]}
        >
          <View
            style={[
              styles.strictIconWrap,
              {
                backgroundColor: strictActive
                  ? colors.accent.focus
                  : colors.bg.elevated,
              },
            ]}
          >
            <Lock
              color={strictActive ? '#FFFFFF' : colors.accent.focus}
              size={18}
              strokeWidth={2}
            />
          </View>
          <View style={styles.flexOne}>
            <ThemedText
              variant="headline"
              colorRole={strictActive ? 'focus' : 'primary'}
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {isRTL ? 'الوضع الصارم' : 'Strict Mode'}
            </ThemedText>
            <ThemedText
              variant="caption"
              colorRole="secondary"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {strictActive
                ? isRTL
                  ? `قفل الحماية نشط · متبقي ~${strictRemainingMins} دقيقة`
                  : `Tamper protection active · ~${strictRemainingMins}m remaining`
                : isRTL
                  ? 'امنع تعطيل الدرع أو إزالة التطبيق أثناء ساعات التركيز.'
                  : 'Block disabling shields or uninstalling DISTILL during focus windows.'}
            </ThemedText>
          </View>
        </PressableScale>

        {/* Compact Android Engine Permission Status Strip */}
        <View
          style={[
            styles.permCard,
            {
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
            },
          ]}
        >
          <ThemedText
            variant="caption"
            colorRole="secondary"
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          >
            {copy.permissionsTitle}
          </ThemedText>
          <View style={[styles.permRow, { flexDirection: rowDir }]}>
            {permissionItems.map((perm) => (
              <PressableScale
                key={perm.key}
                haptic="selection"
                onPress={() => {
                  openNativeSettings(perm.key).catch(() => {});
                }}
                style={[
                  styles.permPill,
                  {
                    backgroundColor: perm.granted
                      ? 'rgba(34, 197, 94, 0.12)'
                      : colors.accent.focusSoft,
                    borderColor: perm.granted
                      ? colors.status.success
                      : colors.accent.focus,
                    flexDirection: rowDir,
                  },
                ]}
              >
                {perm.granted ? (
                  <CheckCircle2
                    color={colors.status.success}
                    size={13}
                    strokeWidth={2.2}
                  />
                ) : (
                  <ShieldAlert
                    color={colors.accent.focus}
                    size={13}
                    strokeWidth={2.2}
                  />
                )}
                <ThemedText
                  variant="caption"
                  colorRole={perm.granted ? 'success' : 'focus'}
                >
                  {perm.label}
                </ThemedText>
              </PressableScale>
            ))}
          </View>
        </View>

        {/* Protected App Rules */}
        <View style={styles.section}>
          <View style={[styles.sectionHeader, { flexDirection: rowDir }]}>
            <ThemedText variant="headline">{copy.rulesSection}</ThemedText>
            <ThemedText
              variant="caption"
              colorRole="muted"
              style={styles.tabular}
            >
              {rules.filter((r) => r.is_enabled).length} / {rules.length}
            </ThemedText>
          </View>

          {rules.length === 0 ? (
            <EmptyState
              icon={
                <Shield
                  color={colors.accent.focus}
                  size={28}
                  strokeWidth={1.75}
                />
              }
              label={copy.rulesSection}
              title={copy.emptyTitle}
              description={copy.emptyBody}
            />
          ) : (
            <View
              style={[
                styles.rulesGroup,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                },
              ]}
            >
              {rules.map((rule, idx) => (
                <Pressable
                  key={rule.package_name}
                  onPress={() => handleOpenEdit(rule)}
                  style={({ pressed }) => [
                    styles.ruleRow,
                    {
                      flexDirection: rowDir,
                      backgroundColor: pressed
                        ? colors.bg.elevated
                        : 'transparent',
                      borderBottomWidth:
                        idx < rules.length - 1 ? StyleSheet.hairlineWidth : 0,
                      borderBottomColor: colors.border.subtle,
                    },
                  ]}
                >
                  <View style={styles.ruleBody}>
                    <View
                      style={[styles.ruleTitleLine, { flexDirection: rowDir }]}
                    >
                      <ThemedText variant="headline">
                        {rule.app_label}
                      </ThemedText>
                      {rule.block_reels_only ? (
                        <View
                          style={[
                            styles.badge,
                            {
                              backgroundColor: colors.accent.focusSoft,
                              flexDirection: rowDir,
                            },
                          ]}
                        >
                          <Scissors
                            color={colors.accent.focus}
                            size={11}
                            strokeWidth={2}
                          />
                          <ThemedText variant="caption" colorRole="focus">
                            {copy.reelsOnlyBadge}
                          </ThemedText>
                        </View>
                      ) : null}
                    </View>

                    <View
                      style={[styles.ruleMetaLine, { flexDirection: rowDir }]}
                    >
                      <Timer color={colors.text.muted} size={12} />
                      <ThemedText
                        variant="caption"
                        colorRole="secondary"
                        style={styles.tabular}
                      >
                        {rule.daily_open_limit} {copy.opensPerDay} ·{' '}
                        {rule.session_minutes_limit} {copy.sessionMinutes}
                        {rule.allowed_window_start && rule.allowed_window_end
                          ? ` · ${copy.windowLabel} ${rule.allowed_window_start}–${rule.allowed_window_end}`
                          : ''}
                      </ThemedText>
                    </View>
                  </View>

                  <Switch
                    disabled={strictActive}
                    value={rule.is_enabled}
                    onValueChange={(next) => {
                      if (strictActive) return;
                      Haptics.selectionAsync().catch(() => {});
                      toggleRule(rule.package_name, next).catch(() => {});
                    }}
                    trackColor={{
                      false: colors.border.subtle,
                      true: colors.accent.focus,
                    }}
                    thumbColor="#FFFFFF"
                  />
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* Grayscale Helper Card */}
        <View
          style={[
            styles.grayscaleCard,
            {
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
            },
          ]}
        >
          <View style={[styles.grayTop, { flexDirection: rowDir }]}>
            <EyeOff color={colors.text.secondary} size={18} strokeWidth={1.8} />
            <ThemedText variant="headline" style={styles.flexOne}>
              {copy.grayscaleTitle}
            </ThemedText>
          </View>
          <ThemedText
            variant="caption"
            colorRole="secondary"
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          >
            {copy.grayscaleBody}
          </ThemedText>

          <View style={[styles.grayToggleRow, { flexDirection: rowDir }]}>
            <ThemedText variant="subhead" colorRole="secondary">
              {copy.grayscaleDeepWorkToggle}
            </ThemedText>
            <Switch
              value={grayscaleInDeepWork}
              onValueChange={(val) => {
                setGrayscaleInDeepWork(val).catch(() => {});
              }}
              trackColor={{
                false: colors.border.subtle,
                true: colors.accent.focus,
              }}
              thumbColor="#FFFFFF"
            />
          </View>

          <PressableScale
            haptic="light"
            onPress={() => {
              openNativeSettings('grayscale').catch(() => {});
            }}
            style={[
              styles.grayBtn,
              {
                backgroundColor: colors.bg.elevated,
                borderColor: colors.border.strong,
              },
            ]}
          >
            <ThemedText variant="subhead">{copy.grayscaleAction}</ThemedText>
          </PressableScale>
        </View>
      </ScrollView>

      <RuleEditorSheet
        visible={sheetVisible}
        editingRule={editingRule}
        existingPackages={rules.map((r) => r.package_name)}
        onClose={() => setSheetVisible(false)}
        onSave={(rule) => {
          upsertRule(rule).catch(() => {});
        }}
        onDelete={
          strictActive
            ? undefined
            : (pkg) => {
                removeRule(pkg).catch(() => {});
              }
        }
      />

      <StrictModeSheet
        visible={strictSheetVisible}
        onClose={() => setStrictSheetVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    paddingHorizontal: SPACING.base,
    gap: SPACING.lg,
  },
  headerRow: {
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  headerText: {
    flex: 1,
    gap: SPACING.xxs,
  },
  headerActions: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  wizardBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  revokedBanner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    padding: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  restorePill: {
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  strictCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    alignItems: 'center',
    gap: SPACING.md,
  },
  strictIconWrap: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    minHeight: 40,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  permCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  permRow: {
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  permPill: {
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rulesGroup: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  ruleRow: {
    padding: SPACING.base,
    alignItems: 'center',
    gap: SPACING.md,
  },
  ruleBody: {
    flex: 1,
    gap: SPACING.xs,
  },
  ruleTitleLine: {
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  badge: {
    alignItems: 'center',
    gap: SPACING.xxs,
    paddingVertical: 2,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.full,
  },
  ruleMetaLine: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  grayscaleCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    gap: SPACING.sm,
  },
  grayTop: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  grayToggleRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.xs,
  },
  grayBtn: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
  },
  whiteText: { color: '#FFFFFF' },
  flexOne: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
});
