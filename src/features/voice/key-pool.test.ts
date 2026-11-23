import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryKVStore, getKVStore, KV_KEYS, setKVStoreAdapter } from '@/data/storage/kv-store';
import {
  clearProviderKeySlot,
  getMaskedKeySummaries,
  getProviderKeyPool,
  resetSecureStorageAdapter,
  SECURE_KEYS,
  setProviderKeySlot,
  setSecret,
  setSecureStorageAdapter,
} from '@/data/storage/secure-store';
import { AllKeysExhaustedError, VoicePipelineError } from './errors';
import {
  executeWithKeyPool,
  getPoolReadiness,
  resetPoolHealth,
} from './key-pool';
import { transcribeAudioWithGroq } from './groq-stt';
import { setAudioFileDeleter } from './audio-recorder';
import {
  DEFAULT_OPENROUTER_PRIMARY_MODEL,
  generateStructuredVoicePlan,
} from './planner-gateway';
import { seedLocalDevKeyPoolsFromEnv } from './dev-env-bootstrap';

const VALID_PLAN_OBJ = {
  detected_language: 'mixed' as const,
  cleaned_transcript: 'عايز أخلص الـ Auth PR الصبح وبعدها أراجع الـ Roadmap',
  daily_highlight: {
    title: 'إنهاء مراجعة الـ Auth PR',
    estimated_minutes: 90,
    block_type: 'deep_work' as const,
    suggested_start_time: '10:00',
  },
  secondary_tasks: [
    {
      title: 'مراجعة الـ Roadmap مع الفريق',
      estimated_minutes: 45,
      block_type: 'shallow_work' as const,
      suggested_start_time: '13:00',
    },
  ],
  backlog: [],
  recommended_lock_window: {
    start: '10:00',
    end: '11:30',
    reason: 'حماية جلسة العمل العميق الصباحية',
  },
};

function makeResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(
    typeof body === 'string' ? body : JSON.stringify(body),
    {
      status,
      headers: { 'Content-Type': 'application/json', ...extraHeaders },
    },
  );
}

describe('Phase 3.5: 5-Key SecureStore Pool, Legacy Migration & ApiKeyPoolManager', () => {
  const secureBacking = new Map<string, string>();
  const deletedUris: string[] = [];

  beforeEach(() => {
    secureBacking.clear();
    deletedUris.length = 0;
    setKVStoreAdapter(createMemoryKVStore());
    setSecureStorageAdapter({
      getItemAsync: async (k) => secureBacking.get(k) ?? null,
      setItemAsync: async (k, v) => {
        secureBacking.set(k, v);
      },
      deleteItemAsync: async (k) => {
        secureBacking.delete(k);
      },
    });
    setAudioFileDeleter((uri) => {
      deletedUris.push(uri);
    });
  });

  afterEach(() => {
    setAudioFileDeleter(null);
    resetSecureStorageAdapter();
  });

  it('migrates legacy Phase 3 single key to slot 0 once and masks UI summaries cleanly', async () => {
    await setSecret(SECURE_KEYS.GROQ_API_KEY, 'gsk_legacy_secret_9876');
    await setSecret(SECURE_KEYS.OPENROUTER_API_KEY, 'sk-or-legacy-5432');

    const groqPool = await getProviderKeyPool('groq');
    expect(groqPool[0]).toBe('gsk_legacy_secret_9876');
    expect(groqPool.slice(1)).toEqual([null, null, null, null]);
    // Legacy key removed after migration
    expect(secureBacking.has(SECURE_KEYS.GROQ_API_KEY)).toBe(false);
    expect(secureBacking.get('distill_groq_key_0')).toBe('gsk_legacy_secret_9876');

    const summaries = await getMaskedKeySummaries('openrouter');
    expect(summaries[0]).toEqual({
      slotIndex: 0,
      configured: true,
      maskedPreview: '••••5432',
    });
    expect(summaries[1]).toEqual({
      slotIndex: 1,
      configured: false,
      maskedPreview: null,
    });
    // Ensure raw key never appears in masked summaries
    expect(JSON.stringify(summaries)).not.toContain('sk-or-legacy');
  });

  it('rotates seamlessly across all 5 Groq keys on 429, 402, 401, and 500 without leaking secrets to MMKV', async () => {
    for (let i = 0; i < 5; i += 1) {
      await setProviderKeySlot('groq', i, `gsk_pool_key_slot_${i}_secret`);
    }

    const usedAuthHeaders: string[] = [];
    let callNum = 0;
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toContain('api.groq.com');
      const auth = (init?.headers as Record<string, string>)?.Authorization ?? '';
      usedAuthHeaders.push(auth);
      callNum += 1;

      if (auth.includes('slot_0')) {
        return makeResponse({ error: 'rate limit' }, 429, { 'retry-after': '45' });
      }
      if (auth.includes('slot_1')) {
        return makeResponse({ error: 'credit exhausted' }, 402);
      }
      if (auth.includes('slot_2')) {
        return makeResponse({ error: 'invalid key' }, 401);
      }
      if (auth.includes('slot_3')) {
        return makeResponse({ error: 'server error' }, 503);
      }
      return makeResponse({
        text: 'عايز أخلص الشغل النهاردة',
        language: 'ar',
      });
    }) as unknown as typeof fetch;

    const result = await transcribeAudioWithGroq({
      audioUri: 'file:///cache/rotate-groq.m4a',
      fetchImpl: mockFetch,
    });

    expect(result.slotIndex).toBe(4);
    expect(result.transcript).toBe('عايز أخلص الشغل النهاردة');
    expect(callNum).toBeGreaterThanOrEqual(5);
    expect(deletedUris).toEqual(['file:///cache/rotate-groq.m4a']);

    // Verify MMKV pool health tracks statuses accurately and contains ZERO raw API keys
    const rawKv = getKVStore().getString(KV_KEYS.KEY_POOL_HEALTH_GROQ) ?? '';
    expect(rawKv).not.toContain('gsk_pool_key');

    const readiness = await getPoolReadiness('groq');
    expect(readiness.activeIndex).toBe(4);
    expect(readiness.slots[0]?.status).toBe('rate_limited');
    expect(readiness.slots[1]?.status).toBe('exhausted');
    expect(readiness.slots[2]?.status).toBe('invalid');
    expect(readiness.slots[4]?.status).toBe('healthy');
  });

  it('rotates seamlessly across all 5 OpenRouter keys during transcript rewrite + plan generation', async () => {
    for (let i = 0; i < 5; i += 1) {
      await setProviderKeySlot('openrouter', i, `sk-or-pool-slot-${i}-xyz`);
    }

    const attemptedKeys: string[] = [];
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(String(url)).toContain('openrouter.ai');
      expect(headers['HTTP-Referer']).toBe('https://distill.app');
      expect(headers['X-Title']).toBe('DISTILL');

      const auth = headers.Authorization ?? '';
      attemptedKeys.push(auth);

      if (auth.includes('slot-0')) return makeResponse({}, 429);
      if (auth.includes('slot-1')) return makeResponse({}, 402);
      if (auth.includes('slot-2')) return makeResponse({}, 401);
      if (auth.includes('slot-3')) return makeResponse({}, 403);

      return makeResponse({
        choices: [{ message: { content: JSON.stringify(VALID_PLAN_OBJ) } }],
      });
    }) as unknown as typeof fetch;

    const result = await generateStructuredVoicePlan({
      contextInput: {
        transcript: 'عايز أخلص الـ Auth PR الصبح',
        wakeTime: '07:00',
        sleepTime: '23:00',
        existingTasks: [],
        existingBlocks: [],
      },
      fetchImpl: mockFetch,
    });

    expect(result.providerUsed).toBe('openrouter');
    expect(result.slotIndex).toBe(4);
    expect(attemptedKeys).toHaveLength(5);
    expect(result.plan.cleaned_transcript).toBe(VALID_PLAN_OBJ.cleaned_transcript);
  });

  it('skips empty slots cleanly when only partial slots (0 and 3) are configured', async () => {
    await setProviderKeySlot('openrouter', 0, 'sk-or-partial-0000');
    await setProviderKeySlot('openrouter', 3, 'sk-or-partial-3333');

    const visitedSlots: number[] = [];
    const exec = await executeWithKeyPool('openrouter', async (_key, slotIndex) => {
      visitedSlots.push(slotIndex);
      if (slotIndex === 0) {
        throw new VoicePipelineError('RATE_LIMITED', '429', {
          retryable: true,
          retryAfterMs: 30_000,
        });
      }
      return 'ok';
    });

    expect(visitedSlots).toEqual([0, 3]);
    expect(exec.slotIndex).toBe(3);
    expect(exec.attempts).toBe(2);
  });

  it('respects Retry-After cooldown and automatically recovers expired slots', async () => {
    await setProviderKeySlot('groq', 0, 'gsk_cooldown_0001');
    await setProviderKeySlot('groq', 1, 'gsk_cooldown_0002');

    let fakeNow = 1_000_000;
    const now = () => fakeNow;

    // Slot 0 hits 429 with 45s Retry-After -> rotates to slot 1
    const first = await executeWithKeyPool(
      'groq',
      async (_key, slotIndex) => {
        if (slotIndex === 0) {
          throw new VoicePipelineError('RATE_LIMITED', '429', {
            retryable: true,
            retryAfterMs: 45_000,
          });
        }
        return 'slot1-ok';
      },
      { now },
    );
    expect(first.slotIndex).toBe(1);

    // 20 seconds later: slot 0 is still cooling down
    fakeNow += 20_000;
    const midReadiness = await getPoolReadiness('groq', fakeNow);
    expect(midReadiness.slots[0]?.status).toBe('rate_limited');
    expect(midReadiness.readyCount).toBe(1);

    // 30 more seconds later (total 50s > 45s): slot 0 auto-recovers to healthy!
    fakeNow += 30_000;
    const recoveredReadiness = await getPoolReadiness('groq', fakeNow);
    expect(recoveredReadiness.slots[0]?.status).toBe('healthy');
    expect(recoveredReadiness.readyCount).toBe(2);
  });

  it('does NOT burn through keys on HTTP 400 bad payloads or offline network errors', async () => {
    for (let i = 0; i < 5; i += 1) {
      await setProviderKeySlot('openrouter', i, `sk-or-key-${i}`);
    }

    let attemptsBadReq = 0;
    await expect(
      executeWithKeyPool('openrouter', async () => {
        attemptsBadReq += 1;
        throw new VoicePipelineError('BAD_REQUEST', 'Bad payload', {
          retryable: false,
          statusCode: 400,
        });
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(attemptsBadReq).toBe(1);

    let attemptsOffline = 0;
    await expect(
      executeWithKeyPool('openrouter', async () => {
        attemptsOffline += 1;
        throw new VoicePipelineError('NETWORK_ERROR', 'Device offline', {
          retryable: false,
        });
      }),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(attemptsOffline).toBe(1);

    // All 5 keys remain completely healthy!
    const readiness = await getPoolReadiness('openrouter');
    expect(readiness.readyCount).toBe(5);
  });

  it('throws AllKeysExhaustedError with nextRetryAt and zero secret leakage when all 5 keys fail', async () => {
    for (let i = 0; i < 5; i += 1) {
      await setProviderKeySlot('groq', i, `gsk_secret_value_${i}_abcd`);
    }

    const fixedNow = 2_000_000;
    let caught: unknown;
    try {
      await executeWithKeyPool(
        'groq',
        async () => {
          throw new VoicePipelineError('RATE_LIMITED', '429', {
            retryable: true,
            retryAfterMs: 60_000,
          });
        },
        { now: () => fixedNow },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(AllKeysExhaustedError);
    const exhausted = caught as AllKeysExhaustedError;
    expect(exhausted.provider).toBe('groq');
    expect(exhausted.nextRetryAt).toBe(fixedNow + 60_000);
    expect(exhausted.message).not.toContain('gsk_secret');
    expect(exhausted.message).not.toContain('abcd');

    // Manual resetPoolHealth restores all 5 configured keys immediately
    await resetPoolHealth('groq');
    const afterReset = await getPoolReadiness('groq', fixedNow);
    expect(afterReset.readyCount).toBe(5);

    // Clearing a slot marks it empty cleanly
    await clearProviderKeySlot('groq', 2);
    const afterClear = await getPoolReadiness('groq', fixedNow);
    expect(afterClear.configuredCount).toBe(4);
  });

  it('enforces strict provider separation: STT hits ONLY Groq, LLM hits ONLY OpenRouter', async () => {
    // Configure ONLY Groq keys (no OpenRouter keys)
    await setProviderKeySlot('groq', 0, 'gsk_only_stt_key');

    const llmFetch = vi.fn() as unknown as typeof fetch;
    await expect(
      generateStructuredVoicePlan({
        contextInput: {
          transcript: 'Plan my day',
          wakeTime: '07:00',
          sleepTime: '23:00',
          existingTasks: [],
          existingBlocks: [],
        },
        fetchImpl: llmFetch,
      }),
    ).rejects.toMatchObject({ code: 'MISSING_API_KEY' });
    // LLM MUST NOT touch Groq endpoint
    expect(llmFetch).not.toHaveBeenCalled();

    // Configure ONLY OpenRouter keys (clear Groq)
    await clearProviderKeySlot('groq', 0);
    await setProviderKeySlot('openrouter', 0, 'sk-or-only-llm-key');

    const sttFetch = vi.fn() as unknown as typeof fetch;
    await expect(
      transcribeAudioWithGroq({
        audioUri: 'file:///cache/sep.m4a',
        fetchImpl: sttFetch,
      }),
    ).rejects.toMatchObject({ code: 'MISSING_API_KEY' });
    // STT MUST NOT touch OpenRouter endpoint, and temp audio file is still deleted!
    expect(sttFetch).not.toHaveBeenCalled();
    expect(deletedUris).toEqual(['file:///cache/sep.m4a']);
  });

  it('seeds 5 OpenRouter keys + 1 Groq key in dev without overwriting user keys or running in prod', async () => {
    expect(DEFAULT_OPENROUTER_PRIMARY_MODEL).toBe(
      'nvidia/nemotron-3.5-lightning:free',
    );

    const mockSeeds = {
      groq: ['gsk_dev_1', undefined, undefined, undefined, undefined],
      openrouter: [
        'sk-or-dev-1',
        'sk-or-dev-2',
        'sk-or-dev-3',
        'sk-or-dev-4',
        'sk-or-dev-5',
      ],
    };

    // Never runs when isDev is false (production release builds)
    const prodRes = await seedLocalDevKeyPoolsFromEnv({
      isDev: false,
      seeds: mockSeeds,
    });
    expect(prodRes).toEqual({ groqSeeded: 0, openrouterSeeded: 0 });

    // Pre-set slot 0 with a user-chosen key — seeder must NOT overwrite it
    await setProviderKeySlot('openrouter', 0, 'sk-or-user-custom-0');

    const devRes = await seedLocalDevKeyPoolsFromEnv({
      isDev: true,
      seeds: mockSeeds,
    });
    expect(devRes).toEqual({ groqSeeded: 1, openrouterSeeded: 4 });

    const orPool = await getProviderKeyPool('openrouter');
    expect(orPool[0]).toBe('sk-or-user-custom-0');
    expect(orPool[4]).toBe('sk-or-dev-5');

    const groqPool = await getProviderKeyPool('groq');
    expect(groqPool[0]).toBe('gsk_dev_1');
    expect(groqPool.slice(1)).toEqual([null, null, null, null]);
  });
});
