import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import {
  AlertCircle,
  Keyboard,
  Mic,
  RotateCcw,
  Settings,
  Sparkles,
  Square,
  X,
} from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import {
  buildDailyTimelineSummary,
  formatClockSeconds,
} from '@/features/planner/planner-logic';
import {
  configureRecordingAudioMode,
  deleteTemporaryAudioFile,
  ensureMicrophonePermission,
  MAX_RECORDING_SECONDS,
  normalizeMeteringDb,
  VOICE_RECORDING_OPTIONS,
} from '@/features/voice/audio-recorder';
import { AISettingsSheet } from '@/features/voice/components/ai-settings-sheet';
import { PlanPreviewSheet } from '@/features/voice/components/plan-preview-sheet';
import { WaveformVisualizer } from '@/features/voice/components/waveform-visualizer';
import { getVoiceCopy } from '@/features/voice/copy';
import { VoicePipelineError } from '@/features/voice/errors';
import { transcribeAudioWithGroq } from '@/features/voice/groq-stt';
import { getPoolReadiness } from '@/features/voice/key-pool';
import {
  listOfflineVoiceDrafts,
  removeOfflineVoiceDraft,
  saveOfflineVoiceDraft,
  type OfflineVoiceDraft,
} from '@/features/voice/offline-drafts';
import { generateStructuredVoicePlan } from '@/features/voice/planner-gateway';
import {
  useTaskStore,
  useThemeStore,
  useTimelineStore,
  useVoicePlanStore,
} from '@/stores';
import {
  getDirectionalTextStyle,
  getRowDirection,
  RADIUS,
  SHADOWS,
  SPACING,
} from '@/theme';

type VoiceStep = 'capture' | 'transcript' | 'preview';

export default function VoicePlanModalScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { colors, isRTL, language } = useThemeStore();
  const { activeDateIso, tasks } = useTaskStore();
  const { blocks, wakeTime, sleepTime } = useTimelineStore();
  const {
    status,
    editableTranscript,
    detectedLanguage,
    draftPlan,
    errorMessage,
    setStatus,
    setTranscript,
    setEditableTranscript,
    setDraftPlan,
    updateDraftPlan,
    applyDraftPlan,
    resetDraft,
  } = useVoicePlanStore();

  const copy = getVoiceCopy(language);
  const rowDir = getRowDirection(isRTL);

  const recorder = useAudioRecorder(VOICE_RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 100);

  const [step, setStep] = useState<VoiceStep>('capture');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [applyLockWindow, setApplyLockWindow] = useState(true);
  const [needsApiKey, setNeedsApiKey] = useState(false);
  const [poolCounts, setPoolCounts] = useState({ groqReady: 0, openRouterReady: 0 });
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineVoiceDraft[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [draftSavedNotice, setDraftSavedNotice] = useState(false);
  const activeTempUriRef = useRef<string | null>(null);

  const refreshPoolBadge = () => {
    setOfflineDrafts(listOfflineVoiceDrafts());
    Promise.all([getPoolReadiness('groq'), getPoolReadiness('openrouter')])
      .then(([g, o]) => {
        setPoolCounts({ groqReady: g.readyCount, openRouterReady: o.readyCount });
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshPoolBadge();
  }, []);

  const existingSummary = useMemo(
    () => buildDailyTimelineSummary(tasks, blocks, wakeTime, sleepTime),
    [tasks, blocks, wakeTime, sleepTime],
  );

  // Guaranteed temp audio file cleanup if modal unmounts/cancels mid-flow
  useEffect(() => {
    return () => {
      if (recorder.isRecording) {
        recorder.stop().catch(() => {});
      }
      configureRecordingAudioMode(false).catch(() => {});
      deleteTemporaryAudioFile(activeTempUriRef.current);
      activeTempUriRef.current = null;
    };
  }, [recorder]);

  const elapsedSeconds = Math.floor((recorderState.durationMillis ?? 0) / 1000);
  const waveLevel = normalizeMeteringDb(recorderState.metering);

  // Enforce hard 3-minute max recording cap automatically
  useEffect(() => {
    if (recorderState.isRecording && elapsedSeconds >= MAX_RECORDING_SECONDS) {
      handleStopAndTranscribe().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorderState.isRecording, elapsedSeconds]);

  const handleClose = async () => {
    if (recorder.isRecording) {
      await recorder.stop().catch(() => {});
    }
    await configureRecordingAudioMode(false).catch(() => {});
    deleteTemporaryAudioFile(activeTempUriRef.current ?? recorder.uri);
    activeTempUriRef.current = null;
    resetDraft();
    router.back();
  };

  const handleStartRecording = async () => {
    setNeedsApiKey(false);
    setStatus('idle', null);

    const perm = await ensureMicrophonePermission();
    if (!perm.granted) {
      setPermissionDenied(true);
      setStatus('error', copy.permissionBody);
      return;
    }

    setPermissionDenied(false);
    try {
      await configureRecordingAudioMode(true);
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_RECORDING_SECONDS });
      activeTempUriRef.current = recorder.uri;
      setStatus('recording', null);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch {
      setStatus('error', 'Unable to start microphone recording.');
    }
  };

  const handleStopAndTranscribe = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    let audioUri: string | null = null;
    try {
      await recorder.stop();
      audioUri = recorder.uri ?? activeTempUriRef.current;
      activeTempUriRef.current = audioUri;
      await configureRecordingAudioMode(false);
    } catch {
      deleteTemporaryAudioFile(activeTempUriRef.current);
      activeTempUriRef.current = null;
      setStatus('error', 'Failed to finalize recording.');
      return;
    }

    if (!audioUri) {
      setStatus('error', 'No audio file captured. Try recording again.');
      return;
    }

    setStatus('transcribing', null);
    try {
      const result = await transcribeAudioWithGroq({
        audioUri,
        deleteAfter: true,
      });
      activeTempUriRef.current = null;
      setTranscript(result.transcript, result.detectedLanguage);
      setStep('transcript');
      setStatus('idle', null);
      refreshPoolBadge();
    } catch (err) {
      activeTempUriRef.current = null;
      refreshPoolBadge();
      if (
        err instanceof VoicePipelineError &&
        (err.code === 'MISSING_API_KEY' ||
          err.code === 'INVALID_API_KEY' ||
          err.code === 'ALL_KEYS_EXHAUSTED')
      ) {
        setNeedsApiKey(true);
      }
      setStatus(
        'error',
        err instanceof Error ? err.message : 'Transcription failed.',
      );
    }
  };

  const handleDistillPlan = async () => {
    const clean = editableTranscript.trim();
    if (!clean) {
      setStatus('error', copy.transcriptPlaceholder);
      return;
    }

    setNeedsApiKey(false);
    setStatus('planning', null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    try {
      const result = await generateStructuredVoicePlan({
        contextInput: {
          transcript: clean,
          detectedLanguage,
          dateIso: activeDateIso,
          wakeTime,
          sleepTime,
          existingTasks: tasks,
          existingBlocks: blocks,
        },
      });
      const res = setDraftPlan(result.plan);
      if (activeDraftId) {
        removeOfflineVoiceDraft(activeDraftId);
        setActiveDraftId(null);
      }
      refreshPoolBadge();
      if (res.ok) {
        setStep('preview');
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
      }
    } catch (err) {
      refreshPoolBadge();
      if (
        err instanceof VoicePipelineError &&
        (err.code === 'MISSING_API_KEY' ||
          err.code === 'INVALID_API_KEY' ||
          err.code === 'ALL_KEYS_EXHAUSTED')
      ) {
        setNeedsApiKey(true);
      }
      setStatus(
        'error',
        err instanceof Error ? err.message : 'Unable to generate plan.',
      );
    }
  };

  const handleApplyPlan = async () => {
    const applied = await applyDraftPlan(activeDateIso, { applyLockWindow });
    if (applied) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
      router.back();
    }
  };

  const isBusy =
    status === 'transcribing' || status === 'planning' || status === 'applying';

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
      {/* Top Bar */}
      <View style={[styles.header, { flexDirection: rowDir }]}>
        <View style={[styles.titleWrap, { flexDirection: rowDir }]}>
          <View
            style={[styles.aiDot, { backgroundColor: colors.accent.aiSoft }]}
          >
            <Sparkles color={colors.accent.ai} size={16} strokeWidth={2} />
          </View>
          <ThemedText variant="title">{copy.title}</ThemedText>
        </View>

        <View style={[styles.headerBtns, { flexDirection: rowDir }]}>
          <PressableScale
            testID="voice-ai-settings-btn"
            accessibilityLabel={copy.openSettings}
            haptic="selection"
            onPress={() => setSettingsVisible(true)}
            style={[
              styles.iconBtn,
              {
                backgroundColor: colors.bg.surface,
                borderColor: colors.border.subtle,
              },
            ]}
          >
            <Settings color={colors.text.secondary} size={18} strokeWidth={1.8} />
          </PressableScale>

          <PressableScale
            testID="voice-close-btn"
            accessibilityLabel={copy.cancel}
            haptic="selection"
            onPress={handleClose}
            style={[
              styles.iconBtn,
              {
                backgroundColor: colors.bg.surface,
                borderColor: colors.border.subtle,
              },
            ]}
          >
            <X color={colors.text.secondary} size={18} strokeWidth={2} />
          </PressableScale>
        </View>
      </View>

      {/* Subtle Key Pool Readiness Indicator */}
      <PressableScale
        testID="voice-pool-readiness-badge"
        haptic="selection"
        onPress={() => setSettingsVisible(true)}
        style={[
          styles.poolStatusBar,
          {
            backgroundColor: colors.bg.surface,
            borderColor: colors.border.subtle,
            flexDirection: rowDir,
          },
        ]}
      >
        <View
          style={[
            styles.poolDot,
            {
              backgroundColor:
                poolCounts.groqReady > 0 && poolCounts.openRouterReady > 0
                  ? colors.status.success
                  : colors.status.warning,
            },
          ]}
        />
        <ThemedText
          variant="caption"
          colorRole="secondary"
          style={styles.tabular}
        >
          Groq {poolCounts.groqReady}/5 · OpenRouter {poolCounts.openRouterReady}/5
        </ThemedText>
      </PressableScale>

      {/* Error Recovery Banner */}
      {errorMessage ? (
        <View
          testID="voice-error-banner"
          style={[
            styles.errorBanner,
            {
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              borderColor: colors.status.danger,
            },
          ]}
        >
          <View style={[styles.errorTop, { flexDirection: rowDir }]}>
            <AlertCircle color={colors.status.danger} size={16} />
            <ThemedText
              variant="caption"
              colorRole="danger"
              style={styles.flexOne}
            >
              {errorMessage}
            </ThemedText>
          </View>
          <View style={[styles.errorActions, { flexDirection: rowDir }]}>
            {needsApiKey ? (
              <PressableScale
                haptic="selection"
                onPress={() => setSettingsVisible(true)}
                style={[
                  styles.smallPill,
                  { backgroundColor: colors.accent.ai },
                ]}
              >
                <ThemedText variant="caption" style={styles.whiteText}>
                  {copy.openSettings}
                </ThemedText>
              </PressableScale>
            ) : null}
            {permissionDenied ? (
              <PressableScale
                haptic="selection"
                onPress={handleStartRecording}
                style={[
                  styles.smallPill,
                  { backgroundColor: colors.accent.ai },
                ]}
              >
                <ThemedText variant="caption" style={styles.whiteText}>
                  {copy.grantPermission}
                </ThemedText>
              </PressableScale>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Main Step Body */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flexOne}
      >
        {isBusy ? (
          <View style={styles.busyCenter}>
            <ActivityIndicator size="large" color={colors.accent.ai} />
            <ThemedText variant="headline">
              {status === 'transcribing' ? copy.transcribing : copy.planning}
            </ThemedText>
          </View>
        ) : step === 'preview' && draftPlan ? (
          <PlanPreviewSheet
            plan={draftPlan}
            existingScheduledMinutes={
              existingSummary.bufferMetrics.scheduledMinutes
            }
            wakeTime={wakeTime}
            sleepTime={sleepTime}
            applyLockWindow={applyLockWindow}
            applying={false}
            onToggleApplyLockWindow={setApplyLockWindow}
            onUpdatePlan={updateDraftPlan}
            onApply={handleApplyPlan}
            onBackToTranscript={() => setStep('transcript')}
          />
        ) : step === 'transcript' ? (
          <View style={styles.transcriptContainer}>
            <ThemedText
              variant="caption"
              colorRole="secondary"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            >
              {copy.transcriptLabel}
            </ThemedText>

            <TextInput
              testID="voice-transcript-input"
              value={editableTranscript}
              onChangeText={(text) => {
                setEditableTranscript(text);
                if (errorMessage) setStatus('idle', null);
              }}
              placeholder={copy.transcriptPlaceholder}
              placeholderTextColor={colors.text.muted}
              multiline
              textAlignVertical="top"
              style={[
                styles.transcriptInput,
                getDirectionalTextStyle(editableTranscript, isRTL),
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                  color: colors.text.primary,
                },
              ]}
            />

            <View style={[styles.transcriptActions, { flexDirection: rowDir }]}>
              <PressableScale
                haptic="selection"
                onPress={() => {
                  const saved = saveOfflineVoiceDraft(editableTranscript);
                  if (saved) {
                    setDraftSavedNotice(true);
                    setOfflineDrafts(listOfflineVoiceDrafts());
                  }
                }}
                style={[
                  styles.recordAgainBtn,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.subtle,
                  },
                ]}
              >
                <ThemedText variant="caption" colorRole="secondary">
                  {draftSavedNotice
                    ? isRTL
                      ? 'تم الحفظ أوفلاين'
                      : 'Saved offline'
                    : isRTL
                      ? 'حفظ أوفلاين'
                      : 'Save offline'}
                </ThemedText>
              </PressableScale>

              <PressableScale
                haptic="selection"
                onPress={() => {
                  setStatus('idle', null);
                  setDraftSavedNotice(false);
                  setStep('capture');
                }}
                style={[
                  styles.recordAgainBtn,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.subtle,
                    flexDirection: rowDir,
                  },
                ]}
              >
                <RotateCcw color={colors.text.secondary} size={15} />
              </PressableScale>

              <PressableScale
                testID="voice-distill-plan-btn"
                haptic="medium"
                onPress={handleDistillPlan}
                style={[
                  styles.distillBtn,
                  {
                    backgroundColor: colors.accent.ai,
                    flexDirection: rowDir,
                  },
                ]}
              >
                <Sparkles color="#FFFFFF" size={16} strokeWidth={2} />
                <ThemedText variant="headline" style={styles.whiteText}>
                  {copy.distillCta}
                </ThemedText>
              </PressableScale>
            </View>

            {offlineDrafts.length > 0 ? (
              <View style={styles.draftsStrip}>
                <ThemedText variant="caption" colorRole="muted">
                  {isRTL ? 'مسودات محفوظة أوفلاين:' : 'Saved offline drafts:'}
                </ThemedText>
                {offlineDrafts.slice(0, 3).map((d) => (
                  <PressableScale
                    key={d.id}
                    haptic="selection"
                    onPress={() => {
                      setEditableTranscript(d.text);
                      setActiveDraftId(d.id);
                      setDraftSavedNotice(false);
                    }}
                    style={[
                      styles.draftChip,
                      {
                        backgroundColor: colors.bg.surface,
                        borderColor: colors.border.subtle,
                      },
                    ]}
                  >
                    <ThemedText
                      variant="caption"
                      colorRole="secondary"
                      numberOfLines={1}
                      autoDirection
                    >
                      {d.text}
                    </ThemedText>
                  </PressableScale>
                ))}
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.captureCenter}>
            <ThemedText
              variant="subhead"
              colorRole="secondary"
              style={styles.centerSubtitle}
            >
              {copy.subtitle}
            </ThemedText>

            <View style={styles.waveArea}>
              <WaveformVisualizer
                level={waveLevel}
                isRecording={recorderState.isRecording}
              />
              <ThemedText
                variant="headline"
                colorRole={recorderState.isRecording ? 'ai' : 'muted'}
                style={styles.tabular}
              >
                {formatClockSeconds(elapsedSeconds)} /{' '}
                {formatClockSeconds(MAX_RECORDING_SECONDS)}
              </ThemedText>
            </View>

            <View style={styles.micBlock}>
              <PressableScale
                testID="voice-mic-record-btn"
                scaleTo={0.93}
                onPress={
                  recorderState.isRecording
                    ? handleStopAndTranscribe
                    : handleStartRecording
                }
                style={[
                  styles.micButton,
                  {
                    backgroundColor: recorderState.isRecording
                      ? colors.accent.focus
                      : colors.accent.ai,
                    boxShadow: SHADOWS.floating,
                  },
                ]}
              >
                {recorderState.isRecording ? (
                  <Square color="#FFFFFF" fill="#FFFFFF" size={28} />
                ) : (
                  <Mic color="#FFFFFF" size={34} strokeWidth={2} />
                )}
              </PressableScale>

              <ThemedText variant="subhead" colorRole="secondary">
                {recorderState.isRecording ? copy.tapToStop : copy.tapToSpeak}
              </ThemedText>
            </View>

            {!recorderState.isRecording ? (
              <PressableScale
                testID="voice-type-instead-btn"
                haptic="selection"
                onPress={() => {
                  setStatus('idle', null);
                  setStep('transcript');
                }}
                style={[
                  styles.typeInsteadBtn,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.subtle,
                    flexDirection: rowDir,
                  },
                ]}
              >
                <Keyboard color={colors.text.secondary} size={16} />
                <ThemedText variant="subhead" colorRole="secondary">
                  {copy.typeInstead}
                </ThemedText>
              </PressableScale>
            ) : null}
          </View>
        )}
      </KeyboardAvoidingView>

      <AISettingsSheet
        visible={settingsVisible}
        onClose={() => {
          setSettingsVisible(false);
          setNeedsApiKey(false);
          refreshPoolBadge();
        }}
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
  poolStatusBar: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  poolDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.full,
  },
  header: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleWrap: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  aiDot: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtns: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  errorTop: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  errorActions: {
    gap: SPACING.sm,
  },
  smallPill: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
  },
  flexOne: {
    flex: 1,
  },
  busyCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.base,
  },
  captureCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingVertical: SPACING.lg,
  },
  centerSubtitle: {
    textAlign: 'center',
    maxWidth: 300,
  },
  waveArea: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  micBlock: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  micButton: {
    width: 88,
    height: 88,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeInsteadBtn: {
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 44,
  },
  transcriptContainer: {
    flex: 1,
    gap: SPACING.md,
  },
  transcriptInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.base,
    fontSize: 16,
    lineHeight: 24,
  },
  transcriptActions: {
    gap: SPACING.sm,
  },
  recordAgainBtn: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    paddingHorizontal: SPACING.base,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  distillBtn: {
    flex: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  whiteText: {
    color: '#FFFFFF',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  draftsStrip: {
    gap: SPACING.xs,
  },
  draftChip: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
  },
});
