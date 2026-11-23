import React, { useEffect, useState } from 'react';
import { AppState, I18nManager, StyleSheet, useColorScheme, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { getLocales } from 'expo-localization';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  Cairo_400Regular,
  Cairo_500Medium,
  Cairo_600SemiBold,
  Cairo_700Bold,
} from '@expo-google-fonts/cairo';
import { GlobalErrorBoundary } from '@/components/error-boundary';
import { getDatabase } from '@/data/db';
import { subscribeToNativeShieldEvents } from '@/data/sync/native-shield-bridge';
import { isOnboardingCompleted } from '@/features/onboarding';
import { isStrictPinConfigured } from '@/features/shield/pin-crypto';
import { seedLocalDevKeyPoolsFromEnv } from '@/features/voice/dev-env-bootstrap';
import {
  useShieldStore,
  useTaskStore,
  useThemeStore,
  useTimelineStore,
  useVoicePlanStore,
} from '@/stores';
import { getTodayIso } from '@/utils/time';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const router = useRouter();
  const systemScheme = useColorScheme();
  const [hydrated, setHydrated] = useState(false);
  const [checkedOnboarding, setCheckedOnboarding] = useState(false);

  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Cairo_400Regular,
    Cairo_500Medium,
    Cairo_600SemiBold,
    Cairo_700Bold,
  });

  const { mode, colors, isRTL } = useThemeStore();

  useEffect(() => {
    getDatabase();
    const deviceLocale = getLocales()[0]?.languageCode ?? 'en';
    const today = getTodayIso();

    useThemeStore.getState().hydrate(systemScheme, deviceLocale);
    useTaskStore.getState().loadTasksForDate(today);
    useTimelineStore.getState().hydrateSchedule(today);
    useShieldStore.getState().hydrateShield();
    useVoicePlanStore.getState().hydrateSessions();
    seedLocalDevKeyPoolsFromEnv().catch(() => {});

    // Drain any background Shield events & refresh permissions/usage on startup
    const shieldStore = useShieldStore.getState();
    shieldStore.drainNativeEvents().catch(() => {});
    shieldStore.refreshPermissions().catch(() => {});
    shieldStore.refreshDailyUsageStats(today).catch(() => {});
    isStrictPinConfigured()
      .then((configured) => {
        useShieldStore.getState().setHasPinConfigured(configured).catch(() => {});
      })
      .catch(() => {});

    setHydrated(true);
  }, [systemScheme]);

  // Keep native Shield event bus + foreground resume drain active
  useEffect(() => {
    const unsubscribeEvents = subscribeToNativeShieldEvents((event) => {
      useShieldStore.getState().ingestNativeEvent(event);
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const shield = useShieldStore.getState();
        shield.drainNativeEvents().catch(() => {});
        shield.refreshPermissions().catch(() => {});
        shield.refreshDailyUsageStats(getTodayIso()).catch(() => {});
      }
    });

    return () => {
      unsubscribeEvents();
      appStateSub.remove();
    };
  }, []);

  useEffect(() => {
    if (I18nManager.isRTL !== isRTL) {
      I18nManager.allowRTL(true);
    }
  }, [isRTL]);

  useEffect(() => {
    if (fontsLoaded && hydrated) {
      SplashScreen.hideAsync().catch(() => {});
      if (!checkedOnboarding) {
        setCheckedOnboarding(true);
        if (!isOnboardingCompleted()) {
          router.replace('/onboarding');
        }
      }
    }
  }, [fontsLoaded, hydrated, checkedOnboarding, router]);

  if (!fontsLoaded || !hydrated) {
    return (
      <View
        style={[styles.bootScreen, { backgroundColor: colors.bg.primary }]}
      />
    );
  }

  return (
    <GlobalErrorBoundary>
      <GestureHandlerRootView
        style={[styles.root, { backgroundColor: colors.bg.primary }]}
      >
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg.primary },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="focus"
            options={{ presentation: 'fullScreenModal', animation: 'fade' }}
          />
          <Stack.Screen
            name="voice"
            options={{ presentation: 'transparentModal', animation: 'slide_from_bottom' }}
          />
          <Stack.Screen
            name="onboarding"
            options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
          />
        </Stack>
      </GestureHandlerRootView>
    </GlobalErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  bootScreen: {
    flex: 1,
  },
});
