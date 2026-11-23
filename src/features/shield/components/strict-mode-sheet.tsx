import React, { useEffect, useState } from 'react';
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
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, KeyRound, Lock, Unlock, X } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import {
  clearStrictModePin,
  isValidStrictPin,
  saveStrictModePin,
  verifyStrictModePin,
} from '@/features/shield/pin-crypto';
import { useShieldStore, useThemeStore, useTimelineStore } from '@/stores';
import { getRowDirection, RADIUS, SPACING } from '@/theme';
import { parseHHMMToMinutes } from '@/utils/time';

export interface StrictModeSheetProps {
  visible: boolean;
  onClose: () => void;
}

const DURATION_PRESETS = [
  { key: '1h', labelEn: '1 hour', labelAr: 'ساعة', minutes: 60 },
  { key: '2h', labelEn: '2 hours', labelAr: 'ساعتان', minutes: 120 },
  { key: '4h', labelEn: '4 hours', labelAr: '4 ساعات', minutes: 240 },
  { key: 'bedtime', labelEn: 'Until bedtime', labelAr: 'حتى النوم', minutes: -1 },
] as const;

export function StrictModeSheet({ visible, onClose }: StrictModeSheetProps) {
  const insets = useSafeAreaInsets();
  const { colors, mode, isRTL, language } = useThemeStore();
  const { sleepTime } = useTimelineStore();
  const {
    strictModeEnabled,
    strictModeUntilTs,
    blockDateTimeTamper,
    hasPinConfigured,
    setStrictMode,
    setBlockDateTimeTamper,
    setHasPinConfigured,
  } = useShieldStore();

  const rowDir = getRowDirection(isRTL);
  const isActive =
    strictModeEnabled &&
    (strictModeUntilTs === null || strictModeUntilTs > Date.now());

  const [selectedPreset, setSelectedPreset] = useState<string>('2h');
  const [pinDraft, setPinDraft] = useState('');
  const [unlockPinDraft, setUnlockPinDraft] = useState('');
  const [pinFeedback, setPinFeedback] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPinDraft('');
    setUnlockPinDraft('');
    setPinFeedback(null);
    setPinError(null);
  }, [visible]);

  const computeTargetUntilTs = (): number => {
    const preset = DURATION_PRESETS.find((p) => p.key === selectedPreset);
    if (preset && preset.minutes > 0) {
      return Date.now() + preset.minutes * 60_000;
    }
    const sleepMin = parseHHMMToMinutes(sleepTime);
    const target = new Date();
    target.setHours(Math.floor(sleepMin / 60), sleepMin % 60, 0, 0);
    if (target.getTime() <= Date.now()) {
      target.setDate(target.getDate() + 1);
    }
    return target.getTime();
  };

  const handleActivateStrictMode = async () => {
    const untilTs = computeTargetUntilTs();
    await setStrictMode(true, untilTs);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    onClose();
  };

  const handleSavePin = async () => {
    if (!isValidStrictPin(pinDraft)) {
      setPinError(
        isRTL
          ? 'أدخل 4 إلى 6 أرقام فقط.'
          : 'Enter a 4 to 6 digit numeric PIN.',
      );
      return;
    }
    setBusy(true);
    setPinError(null);
    try {
      await saveStrictModePin(pinDraft);
      await setHasPinConfigured(true);
      setPinDraft('');
      setPinFeedback(
        isRTL ? 'تم حفظ رمز PIN مشفراً بأمان.' : 'PIN hashed & saved securely.',
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
    } finally {
      setBusy(false);
    }
  };

  const handleClearPin = async () => {
    await clearStrictModePin();
    await setHasPinConfigured(false);
    setPinFeedback(isRTL ? 'تمت إزالة رمز PIN.' : 'PIN removed.');
  };

  const handleVerifyUnlock = async () => {
    setBusy(true);
    setPinError(null);
    try {
      const res = await verifyStrictModePin(unlockPinDraft);
      if (res.ok) {
        await setStrictMode(false, null);
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
        onClose();
      } else {
        setUnlockPinDraft('');
        if (res.lockedUntilMs) {
          const secs = Math.max(
            1,
            Math.ceil((res.lockedUntilMs - Date.now()) / 1000),
          );
          setPinError(
            isRTL
              ? `محاولات خاطئة كثيرة. انتظر ${secs} ثانية.`
              : `Too many failed attempts. Try again in ${secs}s.`,
          );
        } else {
          setPinError(isRTL ? 'رمز PIN غير صحيح.' : 'Incorrect PIN.');
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
          () => {},
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const remainingMins =
    strictModeUntilTs && strictModeUntilTs > Date.now()
      ? Math.max(1, Math.ceil((strictModeUntilTs - Date.now()) / 60_000))
      : 0;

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
              <View style={[styles.titleGroup, { flexDirection: rowDir }]}>
                <Lock color={colors.accent.focus} size={18} strokeWidth={2.2} />
                <ThemedText variant="title">
                  {isRTL ? 'الوضع الصارم' : 'Strict Mode'}
                </ThemedText>
              </View>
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
              contentContainerStyle={styles.body}
            >
              {isActive ? (
                <View
                  style={[
                    styles.activeCard,
                    {
                      backgroundColor: colors.accent.focusSoft,
                      borderColor: colors.accent.focus,
                    },
                  ]}
                >
                  <ThemedText variant="headline" colorRole="focus">
                    {isRTL
                      ? `القفل نشط · متبقي ~${remainingMins} دقيقة`
                      : `Strict Lock Active · ~${remainingMins}m remaining`}
                  </ThemedText>
                  <ThemedText
                    variant="caption"
                    colorRole="secondary"
                    style={{ textAlign: isRTL ? 'right' : 'left' }}
                  >
                    {isRTL
                      ? 'الإعدادات العامة متاحة دائماً، بينما تعطيل DISTILL أو إزالته محمي حتى ينتهي المؤقت.'
                      : 'General phone Settings stay usable. Disabling or uninstalling DISTILL is blocked until the timer ends.'}
                  </ThemedText>

                  {hasPinConfigured ? (
                    <View style={styles.pinUnlockBox}>
                      <TextInput
                        testID="strict-pin-unlock-input"
                        value={unlockPinDraft}
                        onChangeText={setUnlockPinDraft}
                        placeholder={
                          isRTL ? 'أدخل رمز PIN للفتح' : 'Enter 4–6 digit PIN'
                        }
                        placeholderTextColor={colors.text.muted}
                        keyboardType="number-pad"
                        secureTextEntry
                        maxLength={6}
                        style={[
                          styles.pinInput,
                          {
                            backgroundColor: colors.bg.elevated,
                            borderColor: colors.border.subtle,
                            color: colors.text.primary,
                          },
                        ]}
                      />
                      <PressableScale
                        testID="strict-pin-unlock-btn"
                        disabled={busy || unlockPinDraft.length < 4}
                        onPress={handleVerifyUnlock}
                        style={[
                          styles.unlockBtn,
                          {
                            backgroundColor: colors.text.primary,
                            flexDirection: rowDir,
                          },
                        ]}
                      >
                        <Unlock color={colors.bg.primary} size={16} />
                        <ThemedText
                          variant="subhead"
                          style={{ color: colors.bg.primary }}
                        >
                          {isRTL ? 'فتح برمز PIN' : 'Unlock with PIN'}
                        </ThemedText>
                      </PressableScale>
                    </View>
                  ) : null}
                </View>
              ) : (
                <>
                  {/* Lock Duration Selector */}
                  <View style={styles.field}>
                    <ThemedText
                      variant="caption"
                      colorRole="secondary"
                      style={{ textAlign: isRTL ? 'right' : 'left' }}
                    >
                      {isRTL ? 'مدة القفل الصارم' : 'Lock duration'}
                    </ThemedText>
                    <View style={[styles.presetGrid, { flexDirection: rowDir }]}>
                      {DURATION_PRESETS.map((p) => {
                        const selected = selectedPreset === p.key;
                        return (
                          <PressableScale
                            key={p.key}
                            haptic="selection"
                            onPress={() => setSelectedPreset(p.key)}
                            style={[
                              styles.presetBtn,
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
                              {isRTL ? p.labelAr : p.labelEn}
                            </ThemedText>
                          </PressableScale>
                        );
                      })}
                    </View>
                  </View>

                  {/* Optional Date & Time Anti-Bypass Toggle */}
                  <View
                    style={[
                      styles.toggleRow,
                      {
                        backgroundColor: colors.bg.surface,
                        borderColor: colors.border.subtle,
                        flexDirection: rowDir,
                      },
                    ]}
                  >
                    <View style={styles.flexOne}>
                      <ThemedText
                        variant="subhead"
                        style={{ textAlign: isRTL ? 'right' : 'left' }}
                      >
                        {isRTL
                          ? 'حماية إعدادات التاريخ والوقت'
                          : 'Guard Date & Time settings'}
                      </ThemedText>
                      <ThemedText
                        variant="caption"
                        colorRole="muted"
                        style={{ textAlign: isRTL ? 'right' : 'left' }}
                      >
                        {isRTL
                          ? 'يمنع تقديم الساعة يدوياً لتجاوز المؤقت.'
                          : 'Prevents clock-forward bypasses during lock.'}
                      </ThemedText>
                    </View>
                    <Switch
                      value={blockDateTimeTamper}
                      onValueChange={(v) => {
                        setBlockDateTimeTamper(v).catch(() => {});
                      }}
                      trackColor={{
                        false: colors.border.subtle,
                        true: colors.accent.focus,
                      }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  {/* Optional PIN / Accountability Partner Setup */}
                  <View
                    style={[
                      styles.pinSetupCard,
                      {
                        backgroundColor: colors.bg.surface,
                        borderColor: colors.border.subtle,
                      },
                    ]}
                  >
                    <View style={[styles.pinHeader, { flexDirection: rowDir }]}>
                      <KeyRound color={colors.text.secondary} size={15} />
                      <ThemedText variant="subhead" style={styles.flexOne}>
                        {isRTL
                          ? 'رمز PIN اختياري (أو شريك مساءلة)'
                          : 'Optional PIN / Partner Lock'}
                      </ThemedText>
                      {hasPinConfigured ? (
                        <PressableScale onPress={handleClearPin}>
                          <ThemedText variant="caption" colorRole="danger">
                            {isRTL ? 'إزالة' : 'Remove'}
                          </ThemedText>
                        </PressableScale>
                      ) : null}
                    </View>

                    <View style={[styles.pinRow, { flexDirection: rowDir }]}>
                      <TextInput
                        value={pinDraft}
                        onChangeText={setPinDraft}
                        placeholder={
                          hasPinConfigured
                            ? '••••••'
                            : isRTL
                              ? '4 إلى 6 أرقام'
                              : '4–6 digits'
                        }
                        placeholderTextColor={colors.text.muted}
                        keyboardType="number-pad"
                        secureTextEntry
                        maxLength={6}
                        style={[
                          styles.pinInput,
                          styles.flexOne,
                          {
                            backgroundColor: colors.bg.elevated,
                            borderColor: colors.border.subtle,
                            color: colors.text.primary,
                          },
                        ]}
                      />
                      <PressableScale
                        disabled={busy || pinDraft.length < 4}
                        onPress={handleSavePin}
                        style={[
                          styles.savePinBtn,
                          { backgroundColor: colors.bg.elevated },
                        ]}
                      >
                        <ThemedText variant="caption">
                          {isRTL ? 'حفظ' : 'Set PIN'}
                        </ThemedText>
                      </PressableScale>
                    </View>
                  </View>

                  {/* Explicit Warning before Activation */}
                  <View
                    style={[
                      styles.warningBox,
                      {
                        backgroundColor: 'rgba(245, 158, 11, 0.12)',
                        borderColor: colors.status.warning,
                        flexDirection: rowDir,
                      },
                    ]}
                  >
                    <AlertTriangle color={colors.status.warning} size={16} />
                    <ThemedText
                      variant="caption"
                      colorRole="warning"
                      style={styles.flexOne}
                    >
                      {isRTL
                        ? 'لن تتمكن من تعطيل الدرع أو تعديل المؤقتات حتى ينتهي القفل (إلا برمز PIN إن تم تفعيله).'
                        : "You won't be able to disable shields or edit timers until the lock ends (unless unlocked via PIN)."}
                    </ThemedText>
                  </View>

                  <PressableScale
                    testID="activate-strict-mode-btn"
                    haptic="medium"
                    onPress={handleActivateStrictMode}
                    style={[
                      styles.activateBtn,
                      {
                        backgroundColor: colors.accent.focus,
                        flexDirection: rowDir,
                      },
                    ]}
                  >
                    <Lock color="#FFFFFF" size={17} strokeWidth={2.2} />
                    <ThemedText variant="headline" style={styles.whiteText}>
                      {isRTL ? 'تفعيل الوضع الصارم الآن' : 'Activate Strict Mode'}
                    </ThemedText>
                  </PressableScale>
                </>
              )}

              {pinFeedback ? (
                <ThemedText variant="caption" colorRole="success">
                  {pinFeedback}
                </ThemedText>
              ) : null}
              {pinError ? (
                <ThemedText variant="caption" colorRole="danger">
                  {pinError}
                </ThemedText>
              ) : null}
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
  avoidWrap: { justifyContent: 'flex-end' },
  sheet: {
    overflow: 'hidden',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderCurve: 'continuous',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    maxHeight: '88%',
  },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleGroup: {
    alignItems: 'center',
    gap: SPACING.sm,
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
    gap: SPACING.md,
  },
  activeCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    gap: SPACING.sm,
  },
  pinUnlockBox: {
    marginTop: SPACING.xs,
    gap: SPACING.sm,
  },
  field: { gap: SPACING.xs },
  presetGrid: {
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  presetBtn: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    minHeight: 38,
    justifyContent: 'center',
  },
  toggleRow: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.md,
    alignItems: 'center',
    gap: SPACING.md,
  },
  pinSetupCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  pinHeader: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  pinRow: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  pinInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    fontSize: 16,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    minHeight: 44,
  },
  savePinBtn: {
    height: 44,
    paddingHorizontal: SPACING.base,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockBtn: {
    height: 46,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  warningBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    padding: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  activateBtn: {
    height: 52,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  whiteText: { color: '#FFFFFF' },
  flexOne: { flex: 1 },
});
