import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));

import {
  deleteSecret,
  getSecret,
  hasSecret,
  resetSecureStorageAdapter,
  SECURE_KEYS,
  setSecret,
  setSecureStorageAdapter,
} from './secure-store';

describe('SecureStore wrapper for API keys and Strict Mode PIN hash', () => {
  const backing = new Map<string, string>();

  beforeEach(() => {
    backing.clear();
    setSecureStorageAdapter({
      getItemAsync: async (key) => backing.get(key) ?? null,
      setItemAsync: async (key, value) => {
        backing.set(key, value);
      },
      deleteItemAsync: async (key) => {
        backing.delete(key);
      },
    });
  });

  afterEach(() => {
    resetSecureStorageAdapter();
  });

  it('stores, trims, checks, and deletes secrets safely', async () => {
    expect(await hasSecret(SECURE_KEYS.GROQ_API_KEY)).toBe(false);

    await setSecret(SECURE_KEYS.GROQ_API_KEY, '  gsk_test_key_123  ');
    expect(await hasSecret(SECURE_KEYS.GROQ_API_KEY)).toBe(true);
    expect(await getSecret(SECURE_KEYS.GROQ_API_KEY)).toBe('gsk_test_key_123');

    // Setting whitespace-only clears the secret cleanly instead of storing junk
    await setSecret(SECURE_KEYS.GROQ_API_KEY, '   ');
    expect(await hasSecret(SECURE_KEYS.GROQ_API_KEY)).toBe(false);

    await setSecret(SECURE_KEYS.STRICT_MODE_PIN_HASH, 'sha256_hash_value');
    await deleteSecret(SECURE_KEYS.STRICT_MODE_PIN_HASH);
    expect(await getSecret(SECURE_KEYS.STRICT_MODE_PIN_HASH)).toBeNull();
  });
});
