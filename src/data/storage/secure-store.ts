import * as SecureStore from 'expo-secure-store';

export const KEY_POOL_SIZE = 5;
export type KeySlotIndex = 0 | 1 | 2 | 3 | 4;
export type ProviderPoolId = 'groq' | 'openrouter';

export const KEY_SLOT_INDICES: readonly KeySlotIndex[] = [0, 1, 2, 3, 4];

/**
 * Encrypted secret keys stored exclusively in platform Keystore / Keychain.
 * Legacy single-key entries are preserved strictly for one-time migration to slot 0.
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

export function assertValidSlotIndex(slotIndex: number): KeySlotIndex {
  if (
    !Number.isInteger(slotIndex) ||
    slotIndex < 0 ||
    slotIndex >= KEY_POOL_SIZE
  ) {
    throw new RangeError(
      `Invalid key slot index ${slotIndex}. Expected integer 0..${KEY_POOL_SIZE - 1}.`,
    );
  }
  return slotIndex as KeySlotIndex;
}

/**
 * Individual SecureStore key per slot to avoid Android Keystore per-entry size limits.
 */
export function getProviderSlotStorageKey(
  provider: ProviderPoolId,
  slotIndex: number,
): string {
  const validIndex = assertValidSlotIndex(slotIndex);
  return `distill_${provider}_key_${validIndex}`;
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

/**
 * Transparently migrates a Phase 3 single legacy key into slot 0 once,
 * then removes the legacy entry so there is a single source of truth.
 */
async function migrateLegacyProviderKeyIfNeeded(
  provider: ProviderPoolId,
): Promise<void> {
  const legacyKey =
    provider === 'groq'
      ? SECURE_KEYS.GROQ_API_KEY
      : SECURE_KEYS.OPENROUTER_API_KEY;
  const legacyVal = await activeAdapter.getItemAsync(legacyKey);
  if (!legacyVal || legacyVal.trim().length === 0) {
    return;
  }

  const slot0Key = getProviderSlotStorageKey(provider, 0);
  const existingSlot0 = await activeAdapter.getItemAsync(slot0Key);
  if (!existingSlot0 || existingSlot0.trim().length === 0) {
    await activeAdapter.setItemAsync(slot0Key, legacyVal.trim());
  }
  await activeAdapter.deleteItemAsync(legacyKey);
}

export async function setProviderKeySlot(
  provider: ProviderPoolId,
  slotIndex: number,
  key: string,
): Promise<void> {
  const storageKey = getProviderSlotStorageKey(provider, slotIndex);
  const trimmed = key.trim();
  if (trimmed.length === 0) {
    await activeAdapter.deleteItemAsync(storageKey);
    return;
  }
  await activeAdapter.setItemAsync(storageKey, trimmed);
}

export async function clearProviderKeySlot(
  provider: ProviderPoolId,
  slotIndex: number,
): Promise<void> {
  const storageKey = getProviderSlotStorageKey(provider, slotIndex);
  await activeAdapter.deleteItemAsync(storageKey);
}

/**
 * Returns the 5-slot key pool for internal API client use only.
 * Never pass raw results into UI state, MMKV, SQLite, or error messages.
 */
export async function getProviderKeyPool(
  provider: ProviderPoolId,
): Promise<Array<string | null>> {
  await migrateLegacyProviderKeyIfNeeded(provider);
  const keys = await Promise.all(
    KEY_SLOT_INDICES.map(async (idx) => {
      const val = await activeAdapter.getItemAsync(
        getProviderSlotStorageKey(provider, idx),
      );
      const trimmed = val?.trim() ?? '';
      return trimmed.length > 0 ? trimmed : null;
    }),
  );
  return keys;
}

export interface MaskedKeySlotSummary {
  slotIndex: KeySlotIndex;
  configured: boolean;
  maskedPreview: string | null;
}

export function maskSecretKey(rawKey: string | null): string | null {
  if (!rawKey) {
    return null;
  }
  const trimmed = rawKey.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length < 6) {
    return '••••';
  }
  return `••••${trimmed.slice(-4)}`;
}

/**
 * Safe for UI consumption: returns only configured boolean and masked suffix (`••••1234`).
 */
export async function getMaskedKeySummaries(
  provider: ProviderPoolId,
): Promise<MaskedKeySlotSummary[]> {
  const pool = await getProviderKeyPool(provider);
  return KEY_SLOT_INDICES.map((slotIndex) => {
    const val = pool[slotIndex] ?? null;
    return {
      slotIndex,
      configured: val !== null,
      maskedPreview: maskSecretKey(val),
    };
  });
}
