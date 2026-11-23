import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, KeyRound, RotateCcw, Trash2, X } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import {
  clearProviderKeySlot,
  getMaskedKeySummaries,
  KEY_SLOT_INDICES,
  setProviderKeySlot,
  type KeySlotIndex,
  type MaskedKeySlotSummary,
  type ProviderPoolId,
} from '@/data/storage/secure-store';
import { getVoiceCopy } from '@/features/voice/copy';
import {
  getPoolReadiness,
  markSlotUpdated,
  resetPoolHealth,
  type KeySlotHealth,
  type PoolReadinessSummary,
} from '@/features/voice/key-pool';
import {
  DEFAULT_OPENROUTER_PRIMARY_MODEL,
  getOpenRouterFallbackModels,
  getOpenRouterPrimaryModel,
  setOpenRouterFallbackModels,
  setOpenRouterPrimaryModel,
} from '@/features/voice/planner-gateway';
import { useThemeStore } from '@/stores/use-theme-store';
import { getRowDirection, RADIUS, SPACING } from '@/theme';

export interface AISettingsSheetProps {
  visible: boolean;
  onClose: () => void;
}

const EMPTY_DRAFTS: Record<KeySlotIndex, string> = {
  0: '',
  1: '',
  2: '',
  3: '',
  4: '',
};

export function AISettingsSheet({ visible, onClose }: AISettingsSheetProps) {
  const insets = useSafeAreaInsets();
  const { colors, mode, isRTL, language } = useThemeStore();
  const copy = getVoiceCopy(language);
  const rowDir = getRowDirection(isRTL);

  const [activeTab, setActiveTab] = useState<ProviderPoolId>('groq');
  const [summaries, setSummaries] = useState<
    Record<ProviderPoolId, MaskedKeySlotSummary[]>
  >({ groq: [], openrouter: [] });
  const [readiness, setReadiness] = useState<
    Record<ProviderPoolId, PoolReadinessSummary | null>
  >({ groq: null, openrouter: null });
  const [drafts, setDrafts] = useState<
    Record<ProviderPoolId, Record<KeySlotIndex, string>>
  >({
    groq: { ...EMPTY_DRAFTS },
    openrouter: { ...EMPTY_DRAFTS },
  });

  const [primaryModelDraft, setPrimaryModelDraft] = useState(
    DEFAULT_OPENROUTER_PRIMARY_MODEL,
  );
  const [fallbackModelsDraft, setFallbackModelsDraft] = useState('');

  const refreshPools = useCallback(async () => {
    const [groqSum, orSum, groqReady, orReady] = await Promise.all([
      getMaskedKeySummaries('groq'),
      getMaskedKeySummaries('openrouter'),
      getPoolReadiness('groq'),
      getPoolReadiness('openrouter'),
    ]);
    setSummaries({ groq: groqSum, openrouter: orSum });
    setReadiness({ groq: groqReady, openrouter: orReady });
  }, []);

  useEffect(() => {
    if (!visible) return;
    setDrafts({
      groq: { ...EMPTY_DRAFTS },
      openrouter: { ...EMPTY_DRAFTS },
    });
    setPrimaryModelDraft(getOpenRouterPrimaryModel());
    setFallbackModelsDraft(getOpenRouterFallbackModels().join(', '));
    refreshPools().catch(() => {});
  }, [visible, refreshPools]);

  const handleSaveSlot = async (
    provider: ProviderPoolId,
    slotIndex: KeySlotIndex,
  ) => {
    const val = drafts[provider][slotIndex].trim();
    if (!val) return;

    await setProviderKeySlot(provider, slotIndex, val);
    markSlotUpdated(provider, slotIndex, true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    setDrafts((prev) => ({
      ...prev,
      [provider]: { ...prev[provider], [slotIndex]: '' },
    }));
    await refreshPools();
  };

  const handleClearSlot = async (
    provider: ProviderPoolId,
    slotIndex: KeySlotIndex,
  ) => {
    await clearProviderKeySlot(provider, slotIndex);
    markSlotUpdated(provider, slotIndex, false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setDrafts((prev) => ({
      ...prev,
      [provider]: { ...prev[provider], [slotIndex]: '' },
    }));
    await refreshPools();
  };

  const handleResetPool = async () => {
    await resetPoolHealth(activeTab);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    await refreshPools();
  };

  const handleSaveModels = () => {
    setOpenRouterPrimaryModel(primaryModelDraft);
    const list = fallbackModelsDraft
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    setOpenRouterFallbackModels(list);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
  };

  const activeReadiness = readiness[activeTab];
  const activeSummaries = summaries[activeTab];

  const resolveStatusDisplay = (
    slotHealth: KeySlotHealth | undefined,
    isActiveSlot: boolean,
  ): { label: string; color: string } => {
    const status = slotHealth?.status ?? 'empty';
    switch (status) {
      case 'healthy':
        return {
          label: isActiveSlot ? copy.statusActive : copy.statusReady,
          color: colors.status.success,
        };
      case 'rate_limited':
        return {
          label: copy.statusCooldown,
          color: colors.status.warning,
        };
      case 'exhausted':
        return {
          label: copy.statusExhausted,
          color: colors.status.danger,
        };
      case 'invalid':
        return {
          label: copy.statusInvalid,
          color: colors.status.danger,
        };
      case 'empty':
      default:
        return {
          label: copy.statusEmpty,
          color: colors.text.muted,
        };
    }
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

            {/* Header */}
            <View style={[styles.header, { flexDirection: rowDir }]}>
              <View style={[styles.titleGroup, { flexDirection: rowDir }]}>
                <KeyRound color={colors.accent.ai} size={18} strokeWidth={2} />
                <ThemedText variant="title">{copy.aiSettingsTitle}</ThemedText>
              </View>
              <PressableScale
                haptic="selection"
                onPress={onClose}
                style={[styles.closeBtn, { backgroundColor: colors.bg.elevated }]}
              >
                <X color={colors.text.secondary} size={18} />
              </PressableScale>
            </View>

            {/* 2 Segmented Provider Tabs */}
            <View style={styles.tabWrap}>
              <View
                style={[
                  styles.tabsContainer,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.subtle,
                    flexDirection: rowDir,
                  },
                ]}
              >
                {(
                  [
                    { id: 'groq', label: copy.tabGroqStt },
                    { id: 'openrouter', label: copy.tabOpenRouterLlm },
                  ] as const
                ).map((tab) => {
                  const selected = activeTab === tab.id;
                  const count = readiness[tab.id]?.readyCount ?? 0;
                  return (
                    <PressableScale
                      key={tab.id}
                      testID={`ai-settings-tab-${tab.id}`}
                      haptic="selection"
                      onPress={() => setActiveTab(tab.id)}
                      style={[
                        styles.tabBtn,
                        {
                          backgroundColor: selected
                            ? colors.accent.ai
                            : 'transparent',
                        },
                      ]}
                    >
                      <ThemedText
                        variant="caption"
                        style={{
                          color: selected ? '#FFFFFF' : colors.text.secondary,
                        }}
                      >
                        {tab.label} ({count}/5)
                      </ThemedText>
                    </PressableScale>
                  );
                })}
              </View>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.body}
            >
              <ThemedText
                variant="caption"
                colorRole="secondary"
                style={{ textAlign: isRTL ? 'right' : 'left' }}
              >
                {activeTab === 'groq'
                  ? copy.groqPoolSubtitle
                  : copy.openRouterPoolSubtitle}
              </ThemedText>

              {/* 5 Key Slots */}
              <View
                style={[
                  styles.slotsGroup,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.subtle,
                  },
                ]}
              >
                {KEY_SLOT_INDICES.map((slotIndex, idx) => {
                  const summary = activeSummaries[slotIndex];
                  const slotHealth = activeReadiness?.slots[slotIndex];
                  const isActiveSlot =
                    activeReadiness?.activeIndex === slotIndex &&
                    slotHealth?.status === 'healthy';
                  const statusMeta = resolveStatusDisplay(
                    slotHealth,
                    isActiveSlot,
                  );
                  const draftVal = drafts[activeTab][slotIndex];
                  const hasDraft = draftVal.trim().length > 0;

                  return (
                    <View
                      key={`${activeTab}-slot-${slotIndex}`}
                      style={[
                        styles.slotRow,
                        {
                          borderBottomWidth:
                            idx < KEY_SLOT_INDICES.length - 1
                              ? StyleSheet.hairlineWidth
                              : 0,
                          borderBottomColor: colors.border.subtle,
                        },
                      ]}
                    >
                      <View
                        style={[styles.slotTopLine, { flexDirection: rowDir }]}
                      >
                        <View
                          style={[styles.slotLabelGroup, { flexDirection: rowDir }]}
                        >
                          <ThemedText variant="subhead" style={styles.tabular}>
                            {copy.keySlotLabel} {slotIndex + 1}
                          </ThemedText>
                          {summary?.maskedPreview ? (
                            <ThemedText
                              variant="caption"
                              colorRole="muted"
                              style={styles.tabular}
                            >
                              {summary.maskedPreview}
                            </ThemedText>
                          ) : null}
                        </View>

                        <View
                          style={[styles.statusBadge, { flexDirection: rowDir }]}
                        >
                          <View
                            style={[
                              styles.statusDot,
                              { backgroundColor: statusMeta.color },
                            ]}
                          />
                          <ThemedText
                            variant="caption"
                            style={{ color: statusMeta.color }}
                          >
                            {statusMeta.label}
                          </ThemedText>
                        </View>
                      </View>

                      <View
                        style={[styles.slotInputLine, { flexDirection: rowDir }]}
                      >
                        <TextInput
                          testID={`${activeTab}-key-slot-${slotIndex}`}
                          value={draftVal}
                          onChangeText={(text) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [activeTab]: {
                                ...prev[activeTab],
                                [slotIndex]: text,
                              },
                            }))
                          }
                          placeholder={
                            summary?.maskedPreview
                              ? `${summary.maskedPreview}`
                              : copy.keyInputPlaceholder
                          }
                          placeholderTextColor={colors.text.muted}
                          secureTextEntry
                          autoCapitalize="none"
                          autoCorrect={false}
                          style={[
                            styles.slotInput,
                            {
                              backgroundColor: colors.bg.elevated,
                              borderColor: colors.border.subtle,
                              color: colors.text.primary,
                            },
                          ]}
                        />

                        <PressableScale
                          testID={`${activeTab}-save-slot-${slotIndex}`}
                          disabled={!hasDraft}
                          onPress={() => handleSaveSlot(activeTab, slotIndex)}
                          style={[
                            styles.slotActionBtn,
                            {
                              backgroundColor: hasDraft
                                ? colors.accent.ai
                                : colors.bg.elevated,
                            },
                          ]}
                        >
                          <Check
                            color={hasDraft ? '#FFFFFF' : colors.text.muted}
                            size={15}
                            strokeWidth={2.4}
                          />
                        </PressableScale>

                        {summary?.configured ? (
                          <PressableScale
                            testID={`${activeTab}-clear-slot-${slotIndex}`}
                            accessibilityLabel={copy.clearSlot}
                            onPress={() => handleClearSlot(activeTab, slotIndex)}
                            style={[
                              styles.slotActionBtn,
                              { backgroundColor: colors.bg.elevated },
                            ]}
                          >
                            <Trash2
                              color={colors.status.danger}
                              size={15}
                              strokeWidth={2}
                            />
                          </PressableScale>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* OpenRouter Model Configuration */}
              {activeTab === 'openrouter' ? (
                <View
                  style={[
                    styles.modelsCard,
                    {
                      backgroundColor: colors.bg.surface,
                      borderColor: colors.border.subtle,
                    },
                  ]}
                >
                  <View style={styles.field}>
                    <ThemedText
                      variant="caption"
                      colorRole="secondary"
                      style={{ textAlign: isRTL ? 'right' : 'left' }}
                    >
                      {copy.primaryModelLabel}
                    </ThemedText>
                    <TextInput
                      testID="openrouter-primary-model-input"
                      value={primaryModelDraft}
                      onChangeText={setPrimaryModelDraft}
                      placeholder={DEFAULT_OPENROUTER_PRIMARY_MODEL}
                      placeholderTextColor={colors.text.muted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[
                        styles.modelInput,
                        {
                          backgroundColor: colors.bg.elevated,
                          borderColor: colors.border.subtle,
                          color: colors.text.primary,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.field}>
                    <ThemedText
                      variant="caption"
                      colorRole="secondary"
                      style={{ textAlign: isRTL ? 'right' : 'left' }}
                    >
                      {copy.fallbackModelsLabel}
                    </ThemedText>
                    <TextInput
                      testID="openrouter-fallback-models-input"
                      value={fallbackModelsDraft}
                      onChangeText={setFallbackModelsDraft}
                      placeholder={copy.fallbackModelsHint}
                      placeholderTextColor={colors.text.muted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[
                        styles.modelInput,
                        {
                          backgroundColor: colors.bg.elevated,
                          borderColor: colors.border.subtle,
                          color: colors.text.primary,
                        },
                      ]}
                    />
                  </View>

                  <PressableScale
                    testID="openrouter-save-models-btn"
                    onPress={handleSaveModels}
                    style={[
                      styles.saveModelsBtn,
                      { backgroundColor: colors.accent.ai },
                    ]}
                  >
                    <ThemedText variant="subhead" style={styles.whiteText}>
                      {copy.saveModels}
                    </ThemedText>
                  </PressableScale>
                </View>
              ) : null}

              {/* Reset Pool Status */}
              <PressableScale
                testID="reset-pool-status-btn"
                onPress={handleResetPool}
                style={[
                  styles.resetBtn,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.strong,
                    flexDirection: rowDir,
                  },
                ]}
              >
                <RotateCcw
                  color={colors.text.secondary}
                  size={15}
                  strokeWidth={2}
                />
                <ThemedText variant="subhead" colorRole="secondary">
                  {copy.resetPoolStatus}
                </ThemedText>
              </PressableScale>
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
  tabWrap: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  tabsContainer: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    padding: 3,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  body: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: SPACING.md,
  },
  slotsGroup: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  slotRow: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  slotTopLine: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  slotLabelGroup: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusBadge: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: RADIUS.full,
  },
  slotInputLine: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  slotInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    minHeight: 38,
  },
  slotActionBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modelsCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACING.md,
    gap: SPACING.md,
  },
  field: {
    gap: SPACING.xs,
  },
  modelInput: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    minHeight: 40,
  },
  saveModelsBtn: {
    height: 42,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBtn: {
    height: 46,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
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
});
