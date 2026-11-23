import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
      'react-native': path.resolve(rootDir, 'src/test/shims/react-native.ts'),
      'react-native-mmkv': path.resolve(
        rootDir,
        'src/test/shims/react-native-mmkv.ts',
      ),
      'expo-sqlite': path.resolve(rootDir, 'src/test/shims/expo-sqlite.ts'),
      'expo-secure-store': path.resolve(
        rootDir,
        'src/test/shims/expo-secure-store.ts',
      ),
      'expo-audio': path.resolve(rootDir, 'src/test/shims/expo-audio.ts'),
      'expo-file-system': path.resolve(
        rootDir,
        'src/test/shims/expo-file-system.ts',
      ),
      expo: path.resolve(rootDir, 'src/test/shims/expo.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
