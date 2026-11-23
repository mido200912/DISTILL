import React, { useEffect, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyRound, ShieldCheck, X } from 'lucide-react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import {
  deleteSecret,
  hasSecret,
  SECURE_KEYS,
  setSecret,
} from '@/data/storage/secure-store';
import { getVoiceCopy } from '@/features/voice/copy';
import {
  DEFAULT_OPENROUTER_PLANNER_MODEL,
  getOpenRouterModel,
  getPreferredAIProvider,
  setOpenRouterModel,
  setPreferredAIProvider,
  type AIProviderId,
} from '@/features/voice/planner-gateway';
import { useThemeStore } from '@/stores/use-theme-store';
import { getRowDirection, RADIUS, SPACING } from '@/theme';

export interface AISettingsSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function AISettingsSheet({ visible, onClose }: AISettingsSheetProps) {
  const insets = useSafeAreaInsets();
  const { colors, mode, isRTL, language } = useThemeStore();
  const copy = getVoiceCopy(language);
  const rowDir = getRowDirection(isRTL);

  const [provider, setProvider] = useState<AIProviderId>('groq');
  const [hasGroqKey, setHasGroqKey] = useState(false);
  const [hasOpenRouterKey, setHasOpenRouterKey] = useState(false);
  const [groqDraft, setGroqDraft] = useState('');
  const [openRouterDraft, setOpenRouterDraft] = useState('');
  const [modelDraft, setModelDraft] = useState(DEFAULT_OPENROUTER_PLANNER_MODEL);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setProvider(getPreferredAIProvider());
    setModelDraft(getOpenRouterModel());
    setGroqDraft('');
    setOpenRouterDraft('');
    Promise.all([
      hasSecret(SECURE_KEYS.GROQ_API_KEY),
      hasSecret(SECURE_KEYS.OPENROUTER_API_KEY),
    ])
      .then(([g, o]) => {
        setHasGroqKey(g);
        setHasOpenRouterKey(o);
      })
      .catch(() => {});
  }, [visible]);

  const handleSave = async () => {
    setSaving(true);
    try {
      setPreferredAIProvider(provider);
      setOpenRouterModel(modelDraft);

      if (groqDraft.trim().length > 0) {
        await setSecret(SECURE_KEYS.GROQ_API_KEY, groqDraft.trim());
        setHasGroqKey(true);
      }
      if (openRouterDraft.trim().length > 0) {
        await setSecret(SECURE_KEYS.OPENROUTER_API_KEY, openRouterDraft.trim());
        setHasOpenRouterKey(true);
      }
      setGroqDraft('');
      setOpenRouterDraft('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleClearGroq = async () => {
    await deleteSecret(SECURE_KEYS.GROQ_API_KEY);
    setHasGroqKey(false);
    setGroqDraft('');
  };

  const handleClearOpenRouter = async () => {
    await deleteSecret(SECURE_KEYS.OPENROUTER_API_KEY);
    setHasOpenRouterKey(false);
    setOpenRouterDraft('');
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

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              {/* Primary Provider Selector */}
              <View style={styles.field}>
                <ThemedText
                  variant="caption"
                  colorRole="secondary"
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                >
                  {copy.primaryProviderLabel}
                </ThemedText>
                <View style={[styles.segmentRow, { flexDirection: rowDir }]}>
                  {(['groq', 'openrouter'] as const).map((id) => {
                    const selected = provider === id;
                    return (
                      <PressableScale
                        key={id}
                        haptic="selection"
                        onPress={() => setProvider(id)}
                        style={[
                          styles.segmentBtn,
                          {
                            backgroundColor: selected
                              ? colors.accent.ai
                              : colors.bg.elevated,
                            borderColor: selected
                              ? colors.accent.ai
                              : colors.border.subtle,
                          },
                        ]}
                      >
                        <ThemedText
                          variant="subhead"
                          style={{
                            color: selected ? '#FFFFFF' : colors.text.secondary,
                          }}
                        >
                          {id === 'groq' ? 'Groq' : 'OpenRouter'}
                        </ThemedText>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>

              {/* Groq API Key (masked, SecureStore only) */}
              <View style={styles.field}>
                <View style={[styles.labelRow, { flexDirection: rowDir }]}>
                  <ThemedText variant="caption" colorRole="secondary">
                    {copy.groqKeyLabel}
                  </ThemedText>
                  <View style={[styles.badgeRow, { flexDirection: rowDir }]}>
                    {hasGroqKey ? (
                      <>
                        <ShieldCheck color={colors.status.success} size={13} />
                        <ThemedText variant="caption" colorRole="success">
                          {copy.configuredBadge}
                        </ThemedText>
                        <PressableScale
                          haptic="selection"
                          onPress={handleClearGroq}
                        >
                          <ThemedText variant="caption" colorRole="danger">
                            {copy.clearKey}
                          </ThemedText>
                        </PressableScale>
                      </>
                    ) : (
                      <ThemedText variant="caption" colorRole="muted">
                        {copy.notSetBadge}
                      </ThemedText>
                    )}
                  </View>
                </View>

                <TextInput
                  testID="groq-key-input"
                  value={groqDraft}
                  onChangeText={setGroqDraft}
                  placeholder={copy.keyPlaceholder}
                  placeholderTextColor={colors.text.muted}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg.elevated,
                      borderColor: colors.border.subtle,
                      color: colors.text.primary,
                    },
                  ]}
                />
              </View>

              {/* OpenRouter API Key (masked, SecureStore only) */}
              <View style={styles.field}>
                <View style={[styles.labelRow, { flexDirection: rowDir }]}>
                  <ThemedText variant="caption" colorRole="secondary">
                    {copy.openrouterKeyLabel}
                  </ThemedText>
                  <View style={[styles.badgeRow, { flexDirection: rowDir }]}>
                    {hasOpenRouterKey ? (
                      <>
                        <ShieldCheck color={colors.status.success} size={13} />
                        <ThemedText variant="caption" colorRole="success">
                          {copy.configuredBadge}
                        </ThemedText>
                        <PressableScale
                          haptic="selection"
                          onPress={handleClearOpenRouter}
                        >
                          <ThemedText variant="caption" colorRole="danger">
                            {copy.clearKey}
                          </ThemedText>
                        </PressableScale>
                      </>
                    ) : (
                      <ThemedText variant="caption" colorRole="muted">
                        {copy.notSetBadge}
                      </ThemedText>
                    )}
                  </View>
                </View>

                <TextInput
                  testID="openrouter-key-input"
                  value={openRouterDraft}
                  onChangeText={setOpenRouterDraft}
                  placeholder={copy.keyPlaceholder}
                  placeholderTextColor={colors.text.muted}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg.elevated,
                      borderColor: colors.border.subtle,
                      color: colors.text.primary,
                    },
                  ]}
                />
              </View>

              {/* OpenRouter Model ID */}
              <View style={styles.field}>
                <ThemedText
                  variant="caption"
                  colorRole="secondary"
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                >
                  {copy.openrouterModelLabel}
                </ThemedText>
                <TextInput
                  value={modelDraft}
                  onChangeText={setModelDraft}
                  placeholder={DEFAULT_OPENROUTER_PLANNER_MODEL}
                  placeholderTextColor={colors.text.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg.elevated,
                      borderColor: colors.border.subtle,
                      color: colors.text.primary,
                    },
                  ]}
                />
              </View>

              <PressableScale
                testID="ai-settings-save-btn"
                disabled={saving}
                haptic="light"
                onPress={handleSave}
                style={[styles.saveBtn, { backgroundColor: colors.accent.ai }]}
              >
                <ThemedText variant="headline" style={styles.whiteText}>
                  {copy.saveSettings}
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
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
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
    maxHeight: '86%',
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
    gap: SPACING.base,
  },
  field: {
    gap: SPACING.xs,
  },
  labelRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  badgeRow: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  segmentRow: {
    gap: SPACING.sm,
  },
  segmentBtn: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.base,
    fontSize: 15,
    minHeight: 46,
  },
  saveBtn: {
    marginTop: SPACING.xs,
    height: 50,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteText: {
    color: '#FFFFFF',
  },
});
