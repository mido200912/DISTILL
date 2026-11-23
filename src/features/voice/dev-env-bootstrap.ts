import {
  getProviderKeyPool,
  KEY_SLOT_INDICES,
  setProviderKeySlot,
  type ProviderPoolId,
} from '@/data/storage/secure-store';
import { markSlotUpdated } from './key-pool';

export interface DevEnvKeySeeds {
  groq: Array<string | undefined>;
  openrouter: Array<string | undefined>;
}

/**
 * Static dot-access is required by Expo/Metro to inline EXPO_PUBLIC_* values
 * from the gitignored `.env.local` file in local development builds.
 */
function readLocalDevEnvSeeds(): DevEnvKeySeeds {
  return {
    groq: [
      process.env.EXPO_PUBLIC_GROQ_API_KEY_1,
      process.env.EXPO_PUBLIC_GROQ_API_KEY_2,
      process.env.EXPO_PUBLIC_GROQ_API_KEY_3,
      process.env.EXPO_PUBLIC_GROQ_API_KEY_4,
      process.env.EXPO_PUBLIC_GROQ_API_KEY_5,
    ],
    openrouter: [
      process.env.EXPO_PUBLIC_OPENROUTER_API_KEY_1,
      process.env.EXPO_PUBLIC_OPENROUTER_API_KEY_2,
      process.env.EXPO_PUBLIC_OPENROUTER_API_KEY_3,
      process.env.EXPO_PUBLIC_OPENROUTER_API_KEY_4,
      process.env.EXPO_PUBLIC_OPENROUTER_API_KEY_5,
    ],
  };
}

async function seedProviderPoolIfEmpty(
  provider: ProviderPoolId,
  candidates: Array<string | undefined>,
): Promise<number> {
  const existing = await getProviderKeyPool(provider);
  let seeded = 0;

  for (const idx of KEY_SLOT_INDICES) {
    if (existing[idx] !== null) {
      continue;
    }
    const candidate = candidates[idx]?.trim();
    if (!candidate) {
      continue;
    }
    await setProviderKeySlot(provider, idx, candidate);
    markSlotUpdated(provider, idx, true);
    seeded += 1;
  }

  return seeded;
}

/**
 * Hydrates empty SecureStore slots from `.env.local` in local development builds ONLY.
 * Never overwrites user-configured keys and never runs in production builds.
 */
export async function seedLocalDevKeyPoolsFromEnv(
  options?: { isDev?: boolean; seeds?: DevEnvKeySeeds },
): Promise<{ groqSeeded: number; openrouterSeeded: number }> {
  const isDev =
    options?.isDev ?? (typeof __DEV__ !== 'undefined' ? __DEV__ : false);
  if (!isDev) {
    return { groqSeeded: 0, openrouterSeeded: 0 };
  }

  const seeds = options?.seeds ?? readLocalDevEnvSeeds();
  const [groqSeeded, openrouterSeeded] = await Promise.all([
    seedProviderPoolIfEmpty('groq', seeds.groq),
    seedProviderPoolIfEmpty('openrouter', seeds.openrouter),
  ]);

  return { groqSeeded, openrouterSeeded };
}
