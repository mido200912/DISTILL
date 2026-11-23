import React from 'react';
import { Tabs } from 'expo-router';
import { BarChart3, Shield, Target } from 'lucide-react-native';
import { useThemeStore } from '@/stores/use-theme-store';

export default function TabsLayout() {
  const { colors, isRTL } = useThemeStore();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.bg.primary,
          borderTopColor: colors.border.subtle,
          borderTopWidth: 1,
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
  );
}
