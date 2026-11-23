export function openDatabaseSync() {
  throw new Error(
    'expo-sqlite native module not available in Node tests; call setDatabaseAdapter() in test setup.',
  );
}
