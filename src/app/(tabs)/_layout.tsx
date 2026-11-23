import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { BarChart3, Shield, Target } from 'lucide-react-native';
import { FloatingVoiceButton } from '@/components/floating-voice-button';
import { useThemeStore } from '@/stores/use-theme-store';

export default function TabsLayout() {
  const { colors, isRTL } = useThemeStore();

  return (
    <View style={[styles.container, { backgroundColor: colors.bg.primary }]}>
      <Tabs
        screenOptions={{
          headerShown: false,
          animation: 'none',
          tabBarStyle: {
            backgroundColor: colors.bg.primary,
            borderTopColor: colors.border.subtle,
            borderTopWidth: StyleSheet.hairlineWidth,
          },
          tabBarActiveTintColor: colors.text.primary,
          tabBarInactiveTintColor: colors.text.muted,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: isRTL ? 'اليوم' : 'Today',
            tabBarIcon: ({ color, size }) => (
              <Target color={color} size={size} strokeWidth={1.75} />
            ),
          }}
        />
        <Tabs.Screen
          name="shield"
          options={{
            title: isRTL ? 'الدرع' : 'Shield',
            tabBarIcon: ({ color, size }) => (
              <Shield color={color} size={size} strokeWidth={1.75} />
            ),
          }}
        />
        <Tabs.Screen
          name="analytics"
          options={{
            title: isRTL ? 'الإحصاءات' : 'Insights',
            tabBarIcon: ({ color, size }) => (
              <BarChart3 color={color} size={size} strokeWidth={1.75} />
            ),
          }}
        />
      </Tabs>

      <FloatingVoiceButton />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
