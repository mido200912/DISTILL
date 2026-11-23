import { createMMKV, type MMKV } from 'react-native-mmkv';

/**
 * Typed key registry for non-sensitive fast KV storage.
 * SECURITY: Never store API keys, tokens, or PIN hashes in MMKV.
 * Use `src/data/storage/secure-store.ts` (expo-secure-store) for secrets.
 */
export const KV_KEYS = {
  THEME_PREFERENCE: 'ui.theme_preference',
  LANGUAGE_PREFERENCE: 'ui.language_preference',
  WAKE_TIME: 'schedule.wake_time',
  SLEEP_TIME: 'schedule.sleep_time',
  FIRST_60_ENABLED: 'shield.first_60_enabled',
  FIRST_60_UNLOCKED_DATE: 'shield.first_60_unlocked_date',
  STRICT_MODE_ENABLED: 'shield.strict_mode_enabled',
  STRICT_MODE_UNTIL_TS: 'shield.strict_mode_until_ts',
  STRICT_BLOCK_DATETIME: 'shield.strict_block_datetime',
  STRICT_PIN_FAILED_ATTEMPTS: 'shield.strict_pin_failed_attempts',
  STRICT_PIN_LOCKOUT_UNTIL: 'shield.strict_pin_lockout_until',
  FOCUS_LOCK_UNTIL_TS: 'shield.focus_lock_until_ts',
  ALLOWED_SCROLL_START: 'shield.allowed_scroll_start',
  ALLOWED_SCROLL_END: 'shield.allowed_scroll_end',
  GRAYSCALE_IN_DEEP_WORK: 'shield.grayscale_in_deep_work',
  BLOCKED_NODES_JSON: 'shield.blocked_nodes_json',
  LAST_NATIVE_SYNC_JSON: 'shield.last_native_sync_json',
  ONBOARDING_COMPLETED: 'app.onboarding_completed',
  OFFLINE_VOICE_DRAFTS_JSON: 'voice.offline_drafts_json',
  AI_PROVIDER: 'ai.provider',
  AI_MODEL: 'ai.model',
  KEY_POOL_HEALTH_GROQ: 'ai.pool_health.groq',
  KEY_POOL_HEALTH_OPENROUTER: 'ai.pool_health.openrouter',
  OPENROUTER_PRIMARY_MODEL: 'ai.openrouter.primary_model',
  OPENROUTER_FALLBACK_MODELS: 'ai.openrouter.fallback_models',
} as const;

export type KVKey = (typeof KV_KEYS)[keyof typeof KV_KEYS];

export interface KVStorageAdapter {
  getString(key: string): string | undefined;
  getNumber(key: string): number | undefined;
  getBoolean(key: string): boolean | undefined;
  set(key: string, value: string | number | boolean): void;
  remove(key: string): void;
  contains(key: string): boolean;
  clearAll(): void;
}

export function createMemoryKVStore(): KVStorageAdapter {
  const map = new Map<string, string | number | boolean>();
  return {
    getString(key) {
      const value = map.get(key);
      return typeof value === 'string' ? value : undefined;
    },
    getNumber(key) {
      const value = map.get(key);
      return typeof value === 'number' ? value : undefined;
    },
    getBoolean(key) {
      const value = map.get(key);
      return typeof value === 'boolean' ? value : undefined;
    },
    set(key, value) {
      map.set(key, value);
    },
    remove(key) {
      map.delete(key);
    },
    contains(key) {
      return map.has(key);
    },
    clearAll() {
      map.clear();
    },
  };
}

let activeKVStore: KVStorageAdapter | null = null;

function createNativeMMKVAdapter(): KVStorageAdapter {
  try {
    const instance: MMKV = createMMKV({ id: 'distill-kv' });
    return {
      getString: (key) => instance.getString(key),
      getNumber: (key) => instance.getNumber(key),
      getBoolean: (key) => instance.getBoolean(key),
      set: (key, value) => instance.set(key, value),
      remove: (key) => {
        instance.remove(key);
      },
      contains: (key) => instance.contains(key),
      clearAll: () => instance.clearAll(),
    };
  } catch {
    // Graceful fallback for Node/Vitest or Web where Nitro MMKV isn't loaded.
    return createMemoryKVStore();
  }
}

export function setKVStoreAdapter(adapter: KVStorageAdapter): void {
  activeKVStore = adapter;
}

export function getKVStore(): KVStorageAdapter {
  if (!activeKVStore) {
    activeKVStore = createNativeMMKVAdapter();
  }
  return activeKVStore;
}

export function getKVJson<T>(key: KVKey): T | null {
  const raw = getKVStore().getString(key);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setKVJson<T>(key: KVKey, value: T): void {
  getKVStore().set(key, JSON.stringify(value));
}
