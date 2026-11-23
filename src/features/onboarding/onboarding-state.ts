import { getKVStore, KV_KEYS } from '@/data/storage/kv-store';

export function isOnboardingCompleted(): boolean {
  return getKVStore().getBoolean(KV_KEYS.ONBOARDING_COMPLETED) ?? false;
}

export function setOnboardingCompleted(completed: boolean): void {
  getKVStore().set(KV_KEYS.ONBOARDING_COMPLETED, completed);
}
