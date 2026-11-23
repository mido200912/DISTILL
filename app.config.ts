import type { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'DISTILL',
  slug: 'distill',
  owner: 'mthhggdv',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/distill-logo.png',
  scheme: 'distill',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#0A0A0A',
  ios: {
    bundleIdentifier: 'com.distill.app',
    supportsTablet: false,
    infoPlist: {
      NSMicrophoneUsageDescription:
        'DISTILL records voice notes to structure your daily plan.',
    },
  },
  android: {
    package: 'com.distill.app',
    adaptiveIcon: {
      backgroundColor: '#0A0A0A',
      foregroundImage: './assets/images/distill-logo.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: ['android.permission.RECORD_AUDIO'],
  },
  web: {
    output: 'single',
    favicon: './assets/images/distill-logo.png',
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-secure-store',
    'expo-localization',
    'expo-font',
    [
      'expo-audio',
      {
        microphonePermission:
          'Allow DISTILL to record voice notes for multilingual daily planning.',
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#0A0A0A',
        image: './assets/images/distill-logo.png',
        imageWidth: 160,
      },
    ],
    './plugins/with-distill-shield.js',
  ],
  extra: {
    supportsRTL: true,
    forcesRTL: false,
    eas: {
      projectId: 'e6a0d972-724d-40bb-abdc-1c1e67874939',
    },
  },
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
});
