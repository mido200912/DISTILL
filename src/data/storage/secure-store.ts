import * as SecureStore from 'expo-secure-store';

/**
 * Encrypted secret keys stored exclusively in platform Keystore / Keychain.
 */
export const SECURE_KEYS = {
  GROQ_API_KEY: 'distill.secret.groq_api_key',
  OPENROUTER_API_KEY: 'distill.secret.openrouter_api_key',
  STRICT_MODE_PIN_HASH: 'distill.secret.strict_mode_pin_hash',
  STRICT_MODE_PIN_SALT: 'distill.secret.strict_mode_pin_salt',
} as const;

export type SecureKey = (typeof SECURE_KEYS)[keyof typeof SECURE_KEYS];

export interface SecureStorageAdapter {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

const defaultAdapter: SecureStorageAdapter = {
  getItemAsync: (key) => SecureStore.getItemAsync(key, SECURE_OPTIONS),
  setItemAsync: (key, value) =>
    SecureStore.setItemAsync(key, value, SECURE_OPTIONS),
  deleteItemAsync: (key) => SecureStore.deleteItemAsync(key, SECURE_OPTIONS),
};

let activeAdapter: SecureStorageAdapter = defaultAdapter;

export function setSecureStorageAdapter(adapter: SecureStorageAdapter): void {
  activeAdapter = adapter;
}

export function resetSecureStorageAdapter(): void {
  activeAdapter = defaultAdapter;
}

export async function getSecret(key: SecureKey): Promise<string | null> {
  return activeAdapter.getItemAsync(key);
}

export async function setSecret(key: SecureKey, value: string): Promise<void> {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    await activeAdapter.deleteItemAsync(key);
    return;
  }
  await activeAdapter.setItemAsync(key, trimmed);
}

export async function deleteSecret(key: SecureKey): Promise<void> {
  await activeAdapter.deleteItemAsync(key);
}

export async function hasSecret(key: SecureKey): Promise<boolean> {
  const val = await activeAdapter.getItemAsync(key);
  return typeof val === 'string' && val.length > 0;
}
