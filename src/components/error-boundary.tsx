import React from 'react';
import { StyleSheet, View } from 'react-native';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { DISTILL_COLORS, RADIUS, SPACING } from '@/theme';
import { sanitizeDiagnosticsForBoundary } from '@/utils/sanitize-diagnostics';

export { sanitizeDiagnosticsForBoundary };

const OLED = DISTILL_COLORS.dark;

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  safeSummary: string;
}

export class GlobalErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, safeSummary: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      safeSummary: sanitizeDiagnosticsForBoundary(error),
    };
  }

  override componentDidCatch(_error: unknown): void {
    // Intentionally silent: never log raw user transcripts, keys, or PIN state to console.
  }

  private handleRestart = () => {
    this.setState({ hasError: false, safeSummary: '' });
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={[styles.container, { backgroundColor: OLED.bg.primary }]}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: OLED.bg.surface,
              borderColor: OLED.border.subtle,
            },
          ]}
        >
          <ThemedText variant="label" style={{ color: OLED.accent.focus }}>
            DISTILL RECOVERY
          </ThemedText>
          <ThemedText variant="title" style={{ color: OLED.text.primary }}>
            Something interrupted this screen
          </ThemedText>
          <ThemedText
            variant="caption"
            selectable
            style={{ color: OLED.text.secondary }}
          >
            {this.state.safeSummary}
          </ThemedText>

          <PressableScale
            testID="error-boundary-restart-btn"
            haptic="medium"
            onPress={this.handleRestart}
            style={[styles.btn, { backgroundColor: OLED.accent.focus }]}
          >
            <ThemedText variant="headline" style={{ color: '#FFFFFF' }}>
              Restart Screen
            </ThemedText>
          </PressableScale>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  card: {
    width: '100%',
    borderWidth: 1,
    borderRadius: RADIUS.xl,
    borderCurve: 'continuous',
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  btn: {
    marginTop: SPACING.sm,
    height: 48,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
