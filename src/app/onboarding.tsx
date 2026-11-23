import React, { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  KeyRound,
  Layers,
  Lock,
  Shield,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import {
  getNativeInstalledApps,
  openNativeSettings,
  type InstalledLaunchableApp,
} from '@/data/sync/native-shield-bridge';
import { setOnboardingCompleted } from '@/features/onboarding';
import { POPULAR_SOCIAL_PRESETS } from '@/features/shield/copy';
import { AISettingsSheet } from '@/features/voice/components/ai-settings-sheet';
import { useShieldStore, useThemeStore, useTimelineStore } from '@/stores';
import { getRowDirection, RADIUS, SPACING } from '@/theme';
import { isValidHHMM } from '@/utils/time';

const TOTAL_STEPS = 4;

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { colors, isRTL, language, setLanguagePreference } = useThemeStore();
  const { wakeTime, sleepTime, setWakeSleepSchedule } = useTimelineStore();
  const {
    permissions,
    rules,
    refreshPermissions,
    upsertRule,
    syncToNative,
  } = useShieldStore();

  const rowDir = getRowDirection(isRTL);
  const NextArrow = isRTL ? ArrowLeft : ArrowRight;

  const [step, setStep] = useState(0);
  const [wakeDraft, setWakeDraft] = useState(wakeTime);
  const [sleepDraft, setSleepDraft] = useState(sleepTime);
  const [scheduleErr, setScheduleErr] = useState<string | null>(null);
  const [showOemTips, setShowOemTips] = useState(false);
  const [notifGranted, setNotifGranted] = useState(Platform.OS !== 'android');
  const [installedApps, setInstalledApps] = useState<InstalledLaunchableApp[]>(
    [],
  );
  const [selectedPackages, setSelectedPackages] = useState<Set<string>>(
    () => new Set(rules.map((r) => r.package_name)),
  );
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);

  // Auto-refresh Android permissions every time user returns from Android Settings
  useEffect(() => {
    refreshPermissions().catch(() => {});
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        refreshPermissions().catch(() => {});
      }
    });
    return () => sub.remove();
  }, [refreshPermissions]);

  useEffect(() => {
    if (step === 3) {
      getNativeInstalledApps()
        .then((apps) => setInstalledApps(apps))
        .catch(() => setInstalledApps([]));
    }
  }, [step]);

  const starterApps = useMemo(() => {
    if (installedApps.length === 0) {
      return POPULAR_SOCIAL_PRESETS.map((p) => ({
        packageName: p.packageName,
        appLabel: p.appLabel,
      }));
    }
    const presetSet = new Set<string>(
      POPULAR_SOCIAL_PRESETS.map((p) => p.packageName),
    );
    const matched = installedApps.filter((a) => presetSet.has(a.packageName));
    return matched.length > 0 ? matched : installedApps.slice(0, 6);
  }, [installedApps]);

  const requestAndroidNotifications = async () => {
    if (Platform.OS !== 'android') {
      setNotifGranted(true);
      return;
    }
    try {
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      setNotifGranted(result === PermissionsAndroid.RESULTS.GRANTED);
    } catch {
      setNotifGranted(false);
    }
  };

  const handleNext = async () => {
    if (step === 1) {
      if (!isValidHHMM(wakeDraft.trim()) || !isValidHHMM(sleepDraft.trim())) {
        setScheduleErr('HH:mm (00:00 – 23:59)');
        return;
      }
      setScheduleErr(null);
      setWakeSleepSchedule(wakeDraft.trim(), sleepDraft.trim());
      syncToNative().catch(() => {});
    }

    if (step < TOTAL_STEPS - 1) {
      Haptics.selectionAsync().catch(() => {});
      setStep((s) => s + 1);
      return;
    }

    // Finalize starter shield rules & complete onboarding
    for (const app of starterApps) {
      if (selectedPackages.has(app.packageName)) {
        await upsertRule({
          package_name: app.packageName,
          app_label: app.appLabel,
          block_reels_only: true,
          daily_open_limit: 5,
          session_minutes_limit: 7,
          allowed_window_start: null,
          allowed_window_end: null,
          is_enabled: true,
        });
      }
    }

    setOnboardingCompleted(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    router.replace('/(tabs)');
  };

  const handleFinishLater = () => {
    setOnboardingCompleted(true);
    router.replace('/(tabs)');
  };

  const toggleStarterPackage = (pkg: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedPackages((prev) => {
      const next = new Set(prev);
      if (next.has(pkg)) next.delete(pkg);
      else next.add(pkg);
      return next;
    });
  };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.bg.primary,
          paddingTop: insets.top + SPACING.md,
          paddingBottom: Math.max(insets.bottom, SPACING.lg),
        },
      ]}
    >
      {/* Top Progress & Skip */}
      <View style={[styles.topBar, { flexDirection: rowDir }]}>
        <View style={[styles.progressRow, { flexDirection: rowDir }]}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={[
                styles.progressBar,
                {
                  backgroundColor:
                    i <= step ? colors.accent.focus : colors.border.subtle,
                },
              ]}
            />
          ))}
        </View>

        <PressableScale
          testID="onboarding-finish-later-btn"
          haptic="selection"
          onPress={handleFinishLater}
        >
          <ThemedText variant="caption" colorRole="secondary">
            {isRTL ? 'لاحقاً' : 'Finish later'}
          </ThemedText>
        </PressableScale>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollBody}
      >
        {step === 0 ? (
          <View style={styles.stepContent}>
            <View style={styles.logoWrap}>
              <Image
                source={require('@/assets/images/distill-logo.png')}
                style={styles.logo}
                contentFit="contain"
              />
            </View>

            <ThemedText variant="display" style={styles.centerText}>
              DISTILL
            </ThemedText>
            <ThemedText
              variant="subhead"
              colorRole="secondary"
              style={styles.centerText}
            >
              {isRTL
                ? 'نظام هادئ لإدارة الطاقة، حظر التصفح العشوائي، والتخطيط بالصوت.'
                : 'Minimalist energy-based planning, surgical Reels blocking, and multilingual Voice-to-Plan.'}
            </ThemedText>

            {/* Language Switcher right on Step 1 */}
            <View style={[styles.langRow, { flexDirection: rowDir }]}>
              {(
                [
                  { key: 'en', label: 'English' },
                  { key: 'ar', label: 'العربية' },
                ] as const
              ).map((opt) => {
                const selected = language === opt.key;
                return (
                  <PressableScale
                    key={opt.key}
                    haptic="selection"
                    onPress={() => setLanguagePreference(opt.key)}
                    style={[
                      styles.langBtn,
                      {
                        backgroundColor: selected
                          ? colors.text.primary
                          : colors.bg.surface,
                        borderColor: selected
                          ? colors.text.primary
                          : colors.border.subtle,
                      },
                    ]}
                  >
                    <ThemedText
                      variant="subhead"
                      style={{
                        color: selected
                          ? colors.bg.primary
                          : colors.text.primary,
                      }}
                    >
                      {opt.label}
                    </ThemedText>
                  </PressableScale>
                );
              })}
            </View>

            {/* 3 Core Pillars */}
            <View style={styles.pillarsList}>
              {[
                {
                  icon: <Layers color={colors.accent.focus} size={18} />,
                  title: isRTL ? 'قاعدة 1 + 2 وهامش 20%' : '1+2 Rule & 20% Buffer',
                  body: isRTL
                    ? 'أولوية واحدة أساسية ومهمتان ثانويتان، مع 20% من يومك محمي للراحة.'
                    : 'One daily highlight, two secondary tasks, and 20% waking buffer reserved automatically.',
                },
                {
                  icon: <Shield color={colors.accent.focus} size={18} />,
                  title: isRTL
                    ? 'درع جراحي ضد الريلز والتصفح'
                    : 'Surgical Reels & Friction Shield',
                  body: isRTL
                    ? 'توقف تنفس 10 ثوانٍ وحظر الريلز/الشورتس دون إغلاق الرسائل أو البحث.'
                    : '10-second breathing pauses and Reels/Shorts blocking while keeping DMs & search usable.',
                },
                {
                  icon: <Sparkles color={colors.accent.ai} size={18} />,
                  title: isRTL ? 'التخطيط بالصوت الذكي' : 'Multilingual Voice-to-Plan',
                  body: isRTL
                    ? 'تحدث بالعربية أو العامية المصرية أو الإنجليزية لتوليد خطة يومك بلمسة واحدة.'
                    : 'Speak in Arabic, Egyptian dialect, English, or mixed to generate your daily plan.',
                },
              ].map((item, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.pillarCard,
                    {
                      backgroundColor: colors.bg.surface,
                      borderColor: colors.border.subtle,
                      flexDirection: rowDir,
                    },
                  ]}
                >
                  {item.icon}
                  <View style={styles.flexOne}>
                    <ThemedText
                      variant="subhead"
                      style={{ textAlign: isRTL ? 'right' : 'left' }}
                    >
                      {item.title}
                    </ThemedText>
                    <ThemedText
                      variant="caption"
                      colorRole="secondary"
                      style={{ textAlign: isRTL ? 'right' : 'left' }}
                    >
                      {item.body}
                    </ThemedText>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : step === 1 ? (
          <View style={styles.stepContent}>
            <ThemedText
              variant="title"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {isRTL ? 'إيقاع يومك' : 'Your Daily Rhythm'}
            </ThemedText>
            <ThemedText
              variant="subhead"
              colorRole="secondary"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {isRTL
                ? 'نستخدم ساعات الاستيقاظ والنوم لحساب هامش 20% وتفعيل درع أول 60 دقيقة صباحاً.'
                : 'Wake and sleep times power your 20% Buffer Engine and First-60-Minutes Morning Shield.'}
            </ThemedText>

            <View style={styles.rhythmCardWrap}>
              <View
                style={[
                  styles.rhythmCard,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.subtle,
                  },
                ]}
              >
                <ThemedText variant="caption" colorRole="secondary">
                  {isRTL ? 'وقت الاستيقاظ' : 'Wake-Up Time'}
                </ThemedText>
                <TextInput
                  testID="onboarding-wake-input"
                  value={wakeDraft}
                  onChangeText={setWakeDraft}
                  placeholder="07:00"
                  placeholderTextColor={colors.text.muted}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  style={[
                    styles.bigTimeInput,
                    {
                      backgroundColor: colors.bg.elevated,
                      borderColor: colors.border.subtle,
                      color: colors.text.primary,
                    },
                  ]}
                />

                <ThemedText variant="caption" colorRole="secondary">
                  {isRTL ? 'وقت النوم' : 'Sleep Time'}
                </ThemedText>
                <TextInput
                  testID="onboarding-sleep-input"
                  value={sleepDraft}
                  onChangeText={setSleepDraft}
                  placeholder="23:00"
                  placeholderTextColor={colors.text.muted}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  style={[
                    styles.bigTimeInput,
                    {
                      backgroundColor: colors.bg.elevated,
                      borderColor: colors.border.subtle,
                      color: colors.text.primary,
                    },
                  ]}
                />

                {scheduleErr ? (
                  <ThemedText variant="caption" colorRole="danger">
                    {scheduleErr}
                  </ThemedText>
                ) : null}
              </View>
            </View>
          </View>
        ) : step === 2 ? (
          <View style={styles.stepContent}>
            <ThemedText
              variant="title"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {isRTL ? 'أذونات درع أندرويد' : 'Android Shield Permissions'}
            </ThemedText>
            <ThemedText
              variant="subhead"
              colorRole="secondary"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {isRTL
                ? 'تتحدث الحالة تلقائياً فور عودتك من الإعدادات. يمكنك أيضاً تخطي هذه الخطوة مؤقتاً.'
                : 'Statuses update automatically when you return from Android Settings. You can also finish later.'}
            </ThemedText>

            {/* Honest Accessibility Privacy Card */}
            <View
              style={[
                styles.privacyBox,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.strong,
                  flexDirection: rowDir,
                },
              ]}
            >
              <Lock color={colors.status.success} size={18} />
              <ThemedText
                variant="caption"
                colorRole="secondary"
                style={styles.flexOne}
              >
                {isRTL
                  ? 'لا يقرأ DISTILL رسائلك أو كلمات المرور أو ما تكتبه أبداً — يفحص فقط معرّفات تبويبات الريلز/الشورتس محلياً على جهازك.'
                  : 'DISTILL never reads your messages, passwords, or typed text — it only checks Reels/Shorts tab IDs locally on your device.'}
              </ThemedText>
            </View>

            {/* 5 Permission Rows */}
            <View
              style={[
                styles.permGroup,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                },
              ]}
            >
              {[
                {
                  key: 'usage',
                  icon: <Eye color={colors.text.secondary} size={17} />,
                  title: isRTL ? 'إحصاءات الاستخدام' : 'Usage Access',
                  granted: permissions.usageAccess,
                  onPress: () => openNativeSettings('usageAccess'),
                },
                {
                  key: 'overlay',
                  icon: <Layers color={colors.text.secondary} size={17} />,
                  title: isRTL ? 'الظهور فوق التطبيقات' : 'Display Over Other Apps',
                  granted: permissions.overlay,
                  onPress: () => openNativeSettings('overlay'),
                },
                {
                  key: 'a11y',
                  icon: <ShieldCheck color={colors.text.secondary} size={17} />,
                  title: isRTL ? 'خدمة إمكانية الوصول' : 'Accessibility Service',
                  granted: permissions.accessibility,
                  onPress: () => openNativeSettings('accessibility'),
                },
                {
                  key: 'battery',
                  icon: <BatteryCharging color={colors.text.secondary} size={17} />,
                  title: isRTL
                    ? 'استثناء تحسين البطارية'
                    : 'Battery Optimization Exemption',
                  granted: permissions.batteryOptimizationExempt,
                  onPress: () => openNativeSettings('battery'),
                },
                {
                  key: 'notif',
                  icon: <Bell color={colors.text.secondary} size={17} />,
                  title: isRTL ? 'الإشعارات (أندرويد 13+)' : 'Notifications (Android 13+)',
                  granted: notifGranted,
                  onPress: requestAndroidNotifications,
                },
              ].map((item, idx, arr) => (
                <View
                  key={item.key}
                  style={[
                    styles.permRow,
                    {
                      flexDirection: rowDir,
                      borderBottomWidth:
                        idx < arr.length - 1 ? StyleSheet.hairlineWidth : 0,
                      borderBottomColor: colors.border.subtle,
                    },
                  ]}
                >
                  {item.icon}
                  <ThemedText variant="subhead" style={styles.flexOne}>
                    {item.title}
                  </ThemedText>
                  <PressableScale
                    haptic="selection"
                    onPress={() => {
                      item.onPress().catch?.(() => {});
                    }}
                    style={[
                      styles.permStatusBtn,
                      {
                        backgroundColor: item.granted
                          ? 'rgba(34, 197, 94, 0.14)'
                          : colors.accent.focusSoft,
                        borderColor: item.granted
                          ? colors.status.success
                          : colors.accent.focus,
                        flexDirection: rowDir,
                      },
                    ]}
                  >
                    {item.granted ? (
                      <CheckCircle2 color={colors.status.success} size={13} />
                    ) : null}
                    <ThemedText
                      variant="caption"
                      colorRole={item.granted ? 'success' : 'focus'}
                    >
                      {item.granted
                        ? isRTL
                          ? 'مفعّل'
                          : 'Granted'
                        : isRTL
                          ? 'مطلوب'
                          : 'Required'}
                    </ThemedText>
                  </PressableScale>
                </View>
              ))}
            </View>

            {/* Expandable OEM Battery Killer Tip */}
            <PressableScale
              onPress={() => setShowOemTips((v) => !v)}
              style={[
                styles.oemBox,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                },
              ]}
            >
              <View style={[styles.oemHeader, { flexDirection: rowDir }]}>
                <ThemedText variant="caption" colorRole="secondary" style={styles.flexOne}>
                  {isRTL
                    ? 'نصيحة لأجهزة Samsung و Xiaomi و Infinix و Oppo'
                    : 'Battery tips for Samsung, Xiaomi, Infinix & Oppo'}
                </ThemedText>
                <ChevronDown color={colors.text.muted} size={15} />
              </View>
              {showOemTips ? (
                <ThemedText
                  variant="caption"
                  colorRole="muted"
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                >
                  {isRTL
                    ? '• Samsung: البطارية ← قيود الاستخدام في الخلفية ← أضف DISTILL إلى "لا توضع في وضع السكون".\n• Xiaomi / MIUI: فعّل التشغيل التلقائي (Autostart) واضبط البطارية على "بلا قيود".\n• Infinix / Transsion / Oppo: فعّل التشغيل في الخلفية واقفل DISTILL في قائمة التطبيقات الأخيرة.'
                    : '• Samsung: Battery → Background usage limits → add DISTILL to Never sleeping apps.\n• Xiaomi/MIUI: Enable Autostart and set Battery saver to No restrictions.\n• Infinix/Transsion/Oppo: Enable Background Autostart and lock DISTILL in Recents.'}
                </ThemedText>
              ) : null}
            </PressableScale>
          </View>
        ) : (
          <View style={styles.stepContent}>
            <ThemedText
              variant="title"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {isRTL ? 'قواعد البداية والذكاء الصوتي' : 'Starter Shield & Optional AI'}
            </ThemedText>
            <ThemedText
              variant="subhead"
              colorRole="secondary"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {isRTL
                ? 'اختر التطبيقات التي تريد حمايتها فوراً (حظر الريلز + 5 فتحات يومياً).'
                : 'Tap apps to protect immediately with Surgical Reels Blocking + 5 opens/day.'}
            </ThemedText>

            <View style={[styles.starterGrid, { flexDirection: rowDir }]}>
              {starterApps.map((app) => {
                const selected = selectedPackages.has(app.packageName);
                return (
                  <PressableScale
                    key={app.packageName}
                    onPress={() => toggleStarterPackage(app.packageName)}
                    style={[
                      styles.starterChip,
                      {
                        backgroundColor: selected
                          ? colors.accent.focus
                          : colors.bg.surface,
                        borderColor: selected
                          ? colors.accent.focus
                          : colors.border.subtle,
                        flexDirection: rowDir,
                      },
                    ]}
                  >
                    {selected ? <Check color="#FFFFFF" size={14} /> : null}
                    <ThemedText
                      variant="subhead"
                      style={{
                        color: selected ? '#FFFFFF' : colors.text.primary,
                      }}
                    >
                      {app.appLabel}
                    </ThemedText>
                  </PressableScale>
                );
              })}
            </View>

            <PressableScale
              haptic="selection"
              onPress={() => setAiSettingsOpen(true)}
              style={[
                styles.aiKeysCard,
                {
                  backgroundColor: colors.accent.aiSoft,
                  borderColor: colors.accent.ai,
                  flexDirection: rowDir,
                },
              ]}
            >
              <KeyRound color={colors.accent.ai} size={18} />
              <View style={styles.flexOne}>
                <ThemedText variant="subhead" colorRole="ai">
                  {isRTL
                    ? 'إعداد مفاتيح Groq و OpenRouter (اختياري)'
                    : 'Configure Groq & OpenRouter Keys (Optional)'}
                </ThemedText>
                <ThemedText variant="caption" colorRole="secondary">
                  {isRTL
                    ? 'يمكنك إضافتها الآن أو لاحقاً من شاشة الصوت.'
                    : 'Set up now or anytime from the Voice screen.'}
                </ThemedText>
              </View>
            </PressableScale>
          </View>
        )}
      </ScrollView>

      {/* Bottom Navigation */}
      <View style={[styles.footer, { flexDirection: rowDir }]}>
        {step > 0 ? (
          <PressableScale
            haptic="selection"
            onPress={() => setStep((s) => Math.max(0, s - 1))}
            style={[
              styles.backBtn,
              {
                backgroundColor: colors.bg.surface,
                borderColor: colors.border.subtle,
              },
            ]}
          >
            <ThemedText variant="subhead" colorRole="secondary">
              {isRTL ? 'السابق' : 'Back'}
            </ThemedText>
          </PressableScale>
        ) : null}

        <PressableScale
          testID="onboarding-next-btn"
          haptic="medium"
          onPress={handleNext}
          style={[
            styles.nextBtn,
            {
              backgroundColor: colors.accent.focus,
              flexDirection: rowDir,
            },
          ]}
        >
          <ThemedText variant="headline" style={styles.whiteText}>
            {step === TOTAL_STEPS - 1
              ? isRTL
                ? 'ابدأ مع DISTILL'
                : 'Enter DISTILL'
              : isRTL
                ? 'التالي'
                : 'Continue'}
          </ThemedText>
          <NextArrow color="#FFFFFF" size={17} strokeWidth={2.2} />
        </PressableScale>
      </View>

      <AISettingsSheet
        visible={aiSettingsOpen}
        onClose={() => setAiSettingsOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: SPACING.base,
    gap: SPACING.base,
  },
  topBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  progressRow: {
    flex: 1,
    gap: SPACING.xs,
  },
  progressBar: {
    flex: 1,
    height: 3,
    borderRadius: RADIUS.full,
  },
  scrollBody: {
    flexGrow: 1,
    paddingVertical: SPACING.sm,
  },
  stepContent: {
    gap: SPACING.base,
  },
  logoWrap: {
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: RADIUS.xl,
  },
  centerText: { textAlign: 'center' },
  langRow: {
    gap: SPACING.sm,
  },
  langBtn: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillarsList: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  pillarCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.md,
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  rhythmCardWrap: {
    marginTop: SPACING.sm,
  },
  rhythmCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  bigTimeInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.md,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  privacyBox: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  permGroup: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  permRow: {
    padding: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 54,
  },
  permStatusBtn: {
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  oemBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  oemHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  starterGrid: {
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  starterChip: {
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.base,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  aiKeysCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  footer: {
    gap: SPACING.sm,
  },
  backBtn: {
    height: 52,
    paddingHorizontal: SPACING.lg,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtn: {
    flex: 1,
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
