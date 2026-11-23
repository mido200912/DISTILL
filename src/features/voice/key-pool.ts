import { getKVJson, getKVStore, KV_KEYS, setKVJson } from '@/data/storage/kv-store';
import {
  assertValidSlotIndex,
  getProviderKeyPool,
  KEY_POOL_SIZE,
  KEY_SLOT_INDICES,
  type KeySlotIndex,
  type ProviderPoolId,
} from '@/data/storage/secure-store';
import {
  AllKeysExhaustedError,
  VoicePipelineError,
  type VoiceErrorCode,
} from './errors';

export type KeySlotStatus =
  | 'healthy'
  | 'rate_limited'
  | 'exhausted'
  | 'invalid'
  | 'empty';

export interface KeySlotHealth {
  slotIndex: KeySlotIndex;
  status: KeySlotStatus;
  cooldownUntil: number | null;
  lastErrorCode: VoiceErrorCode | null;
  lastUsedAt: number | null;
}

export interface KeyPoolHealthState {
  provider: ProviderPoolId;
  activeIndex: KeySlotIndex;
  slots: KeySlotHealth[];
}

export interface PoolReadinessSummary {
  provider: ProviderPoolId;
  activeIndex: KeySlotIndex;
  readyCount: number;
  configuredCount: number;
  totalSlots: number;
  slots: KeySlotHealth[];
}

function resolveDefaultRateLimitCooldownMs(): number {
  const raw = process.env.EXPO_PUBLIC_KEY_COOLDOWN_MS?.trim();
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 1_000) {
      return Math.round(parsed);
    }
  }
  return 60_000;
}

export const DEFAULT_RATE_LIMIT_COOLDOWN_MS =
  resolveDefaultRateLimitCooldownMs();
export const QUOTA_EXHAUSTED_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function getPoolHealthKVKey(provider: ProviderPoolId) {
  return provider === 'groq'
    ? KV_KEYS.KEY_POOL_HEALTH_GROQ
    : KV_KEYS.KEY_POOL_HEALTH_OPENROUTER;
}

function createEmptyPoolHealth(provider: ProviderPoolId): KeyPoolHealthState {
  return {
    provider,
    activeIndex: 0,
    slots: KEY_SLOT_INDICES.map((slotIndex) => ({
      slotIndex,
      status: 'empty',
      cooldownUntil: null,
      lastErrorCode: null,
      lastUsedAt: null,
    })),
  };
}

function persistPoolHealth(state: KeyPoolHealthState): void {
  // Security invariant: ONLY non-secret health metadata is stored in MMKV.
  setKVJson(getPoolHealthKVKey(state.provider), state);
}

function loadRawPoolHealth(provider: ProviderPoolId): KeyPoolHealthState {
  const stored = getKVJson<KeyPoolHealthState>(getPoolHealthKVKey(provider));
  if (
    !stored ||
    stored.provider !== provider ||
    !Array.isArray(stored.slots) ||
    stored.slots.length !== KEY_POOL_SIZE
  ) {
    return createEmptyPoolHealth(provider);
  }
  const activeIndex =
    Number.isInteger(stored.activeIndex) &&
    stored.activeIndex >= 0 &&
    stored.activeIndex < KEY_POOL_SIZE
      ? (stored.activeIndex as KeySlotIndex)
      : 0;

  return {
    provider,
    activeIndex,
    slots: KEY_SLOT_INDICES.map((idx) => {
      const existing = stored.slots[idx];
      if (!existing) {
        return {
          slotIndex: idx,
          status: 'empty',
          cooldownUntil: null,
          lastErrorCode: null,
          lastUsedAt: null,
        };
      }
      return {
        slotIndex: idx,
        status: existing.status,
        cooldownUntil:
          typeof existing.cooldownUntil === 'number'
            ? existing.cooldownUntil
            : null,
        lastErrorCode: existing.lastErrorCode ?? null,
        lastUsedAt:
          typeof existing.lastUsedAt === 'number' ? existing.lastUsedAt : null,
      };
    }),
  };
}

/**
 * Reconciles persisted MMKV health metadata against configured SecureStore slots
 * and automatically recovers slots whose cooldown window has elapsed.
 */
function reconcilePoolHealth(
  provider: ProviderPoolId,
  configuredMask: boolean[],
  nowMs: number,
): KeyPoolHealthState {
  const state = loadRawPoolHealth(provider);
  let dirty = false;

  const nextSlots: KeySlotHealth[] = KEY_SLOT_INDICES.map((idx) => {
    const slot = state.slots[idx]!;
    const isConfigured = Boolean(configuredMask[idx]);

    if (!isConfigured) {
      if (slot.status !== 'empty') {
        dirty = true;
      }
      return {
        slotIndex: idx,
        status: 'empty',
        cooldownUntil: null,
        lastErrorCode: null,
        lastUsedAt: slot.lastUsedAt,
      };
    }

    if (slot.status === 'empty') {
      dirty = true;
      return {
        slotIndex: idx,
        status: 'healthy',
        cooldownUntil: null,
        lastErrorCode: null,
        lastUsedAt: slot.lastUsedAt,
      };
    }

    if (
      (slot.status === 'rate_limited' || slot.status === 'exhausted') &&
      slot.cooldownUntil !== null &&
      slot.cooldownUntil <= nowMs
    ) {
      dirty = true;
      return {
        slotIndex: idx,
        status: 'healthy',
        cooldownUntil: null,
        lastErrorCode: null,
        lastUsedAt: slot.lastUsedAt,
      };
    }

    return slot;
  });

  const reconciled: KeyPoolHealthState = {
    provider,
    activeIndex: state.activeIndex,
    slots: nextSlots,
  };

  if (dirty) {
    persistPoolHealth(reconciled);
  }
  return reconciled;
}

function getNextWrappedIndex(current: KeySlotIndex): KeySlotIndex {
  return ((current + 1) % KEY_POOL_SIZE) as KeySlotIndex;
}

function computeNextRetryAt(state: KeyPoolHealthState, nowMs: number): number | null {
  let earliest: number | null = null;
  for (const slot of state.slots) {
    if (
      (slot.status === 'rate_limited' || slot.status === 'exhausted') &&
      slot.cooldownUntil !== null &&
      slot.cooldownUntil > nowMs
    ) {
      if (earliest === null || slot.cooldownUntil < earliest) {
        earliest = slot.cooldownUntil;
      }
    }
  }
  return earliest;
}

/**
 * Determines whether an error should fail fast WITHOUT rotating/burning other keys.
 */
function shouldFailFastWithoutRotating(err: unknown): boolean {
  if (!(err instanceof VoicePipelineError)) {
    return false;
  }
  return (
    err.code === 'BAD_REQUEST' ||
    err.code === 'OFFLINE' ||
    err.code === 'NETWORK_ERROR' ||
    err.code === 'EMPTY_TRANSCRIPT' ||
    err.code === 'INVALID_PLAN_JSON' ||
    err.code === 'INSECURE_ENDPOINT' ||
    err.code === 'PERMISSION_DENIED' ||
    err.code === 'RECORDING_FAILED'
  );
}

export interface ExecuteWithPoolOptions {
  now?: () => number;
}

export interface ExecuteWithPoolResult<T> {
  result: T;
  slotIndex: KeySlotIndex;
  attempts: number;
}

export class ApiKeyPoolManager {
  async getPoolReadiness(
    provider: ProviderPoolId,
    nowMs: number = Date.now(),
  ): Promise<PoolReadinessSummary> {
    const keys = await getProviderKeyPool(provider);
    const mask = keys.map((k) => k !== null);
    const health = reconcilePoolHealth(provider, mask, nowMs);

    const configuredCount = mask.filter(Boolean).length;
    const readyCount = health.slots.filter((s) => s.status === 'healthy').length;

    return {
      provider,
      activeIndex: health.activeIndex,
      readyCount,
      configuredCount,
      totalSlots: KEY_POOL_SIZE,
      slots: health.slots,
    };
  }

  markSlotUpdated(
    provider: ProviderPoolId,
    slotIndex: number,
    configured: boolean,
  ): void {
    const validIdx = assertValidSlotIndex(slotIndex);
    const state = loadRawPoolHealth(provider);
    state.slots[validIdx] = {
      slotIndex: validIdx,
      status: configured ? 'healthy' : 'empty',
      cooldownUntil: null,
      lastErrorCode: null,
      lastUsedAt: state.slots[validIdx]?.lastUsedAt ?? null,
    };
    persistPoolHealth(state);
  }

  async resetPoolHealth(provider: ProviderPoolId): Promise<KeyPoolHealthState> {
    const keys = await getProviderKeyPool(provider);
    const firstConfigured = keys.findIndex((k) => k !== null);
    const resetState: KeyPoolHealthState = {
      provider,
      activeIndex: (firstConfigured >= 0 ? firstConfigured : 0) as KeySlotIndex,
      slots: KEY_SLOT_INDICES.map((slotIndex) => ({
        slotIndex,
        status: keys[slotIndex] !== null ? 'healthy' : 'empty',
        cooldownUntil: null,
        lastErrorCode: null,
        lastUsedAt: null,
      })),
    };
    persistPoolHealth(resetState);
    return resetState;
  }

  clearHealthMetadata(provider: ProviderPoolId): void {
    getKVStore().remove(getPoolHealthKVKey(provider));
  }

  async executeWithKeyPool<T>(
    provider: ProviderPoolId,
    operation: (apiKey: string, slotIndex: KeySlotIndex) => Promise<T>,
    options?: ExecuteWithPoolOptions,
  ): Promise<ExecuteWithPoolResult<T>> {
    const nowFn = options?.now ?? Date.now;
    const keys = await getProviderKeyPool(provider);
    const mask = keys.map((k) => k !== null);
    const configuredCount = mask.filter(Boolean).length;

    if (configuredCount === 0) {
      const label = provider === 'groq' ? 'Groq' : 'OpenRouter';
      throw new VoicePipelineError(
        'MISSING_API_KEY',
        `Add at least one ${label} API key in AI Settings.`,
        { retryable: false },
      );
    }

    const startNow = nowFn();
    const health = reconcilePoolHealth(provider, mask, startNow);

    // Build candidate slot order starting from current activeIndex, skipping empty/ineligible slots
    const eligibleSlots: KeySlotIndex[] = [];
    for (let offset = 0; offset < KEY_POOL_SIZE; offset += 1) {
      const idx = ((health.activeIndex + offset) % KEY_POOL_SIZE) as KeySlotIndex;
      const slot = health.slots[idx]!;
      if (keys[idx] !== null && slot.status === 'healthy') {
        eligibleSlots.push(idx);
      }
    }

    if (eligibleSlots.length === 0) {
      throw new AllKeysExhaustedError(
        provider,
        computeNextRetryAt(health, startNow),
      );
    }

    let attempts = 0;

    for (const slotIndex of eligibleSlots) {
      const apiKey = keys[slotIndex];
      if (!apiKey) continue;

      attempts += 1;
      const attemptNow = nowFn();

      try {
        const result = await operation(apiKey, slotIndex);
        health.activeIndex = slotIndex;
        health.slots[slotIndex] = {
          slotIndex,
          status: 'healthy',
          cooldownUntil: null,
          lastErrorCode: null,
          lastUsedAt: attemptNow,
        };
        persistPoolHealth(health);
        return { result, slotIndex, attempts };
      } catch (err) {
        if (shouldFailFastWithoutRotating(err)) {
          throw err;
        }

        const errNow = nowFn();
        const code: VoiceErrorCode =
          err instanceof VoicePipelineError ? err.code : 'PROVIDER_ERROR';

        if (code === 'RATE_LIMITED') {
          const cooldownMs =
            err instanceof VoicePipelineError &&
            typeof err.retryAfterMs === 'number' &&
            err.retryAfterMs > 0
              ? err.retryAfterMs
              : DEFAULT_RATE_LIMIT_COOLDOWN_MS;
          health.slots[slotIndex] = {
            slotIndex,
            status: 'rate_limited',
            cooldownUntil: errNow + cooldownMs,
            lastErrorCode: code,
            lastUsedAt: errNow,
          };
        } else if (code === 'QUOTA_EXHAUSTED') {
          health.slots[slotIndex] = {
            slotIndex,
            status: 'exhausted',
            cooldownUntil: errNow + QUOTA_EXHAUSTED_COOLDOWN_MS,
            lastErrorCode: code,
            lastUsedAt: errNow,
          };
        } else if (code === 'INVALID_API_KEY') {
          health.slots[slotIndex] = {
            slotIndex,
            status: 'invalid',
            cooldownUntil: null,
            lastErrorCode: code,
            lastUsedAt: errNow,
          };
        } else {
          // 5xx / timeout / transient provider failure: advance activeIndex without permanently banning key
          health.slots[slotIndex] = {
            slotIndex,
            status: 'healthy',
            cooldownUntil: null,
            lastErrorCode: code,
            lastUsedAt: errNow,
          };
        }

        health.activeIndex = getNextWrappedIndex(slotIndex);
        persistPoolHealth(health);
      }
    }

    throw new AllKeysExhaustedError(
      provider,
      computeNextRetryAt(health, nowFn()),
    );
  }
}

export const keyPoolManager = new ApiKeyPoolManager();

export function executeWithKeyPool<T>(
  provider: ProviderPoolId,
  operation: (apiKey: string, slotIndex: KeySlotIndex) => Promise<T>,
  options?: ExecuteWithPoolOptions,
): Promise<ExecuteWithPoolResult<T>> {
  return keyPoolManager.executeWithKeyPool(provider, operation, options);
}

export function getPoolReadiness(
  provider: ProviderPoolId,
  nowMs?: number,
): Promise<PoolReadinessSummary> {
  return keyPoolManager.getPoolReadiness(provider, nowMs);
}

export function resetPoolHealth(
  provider: ProviderPoolId,
): Promise<KeyPoolHealthState> {
  return keyPoolManager.resetPoolHealth(provider);
}

export function markSlotUpdated(
  provider: ProviderPoolId,
  slotIndex: number,
  configured: boolean,
): void {
  keyPoolManager.markSlotUpdated(provider, slotIndex, configured);
}
