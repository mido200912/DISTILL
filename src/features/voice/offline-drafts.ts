import { getKVJson, KV_KEYS, setKVJson } from '@/data/storage/kv-store';
import { createId } from '@/utils/id';

export interface OfflineVoiceDraft {
  id: string;
  text: string;
  createdAt: number;
}

const MAX_OFFLINE_DRAFTS = 15;

export function listOfflineVoiceDrafts(): OfflineVoiceDraft[] {
  const stored = getKVJson<OfflineVoiceDraft[]>(KV_KEYS.OFFLINE_VOICE_DRAFTS_JSON);
  if (!Array.isArray(stored)) {
    return [];
  }
  return stored.filter(
    (d) =>
      d &&
      typeof d.id === 'string' &&
      typeof d.text === 'string' &&
      typeof d.createdAt === 'number',
  );
}

export function saveOfflineVoiceDraft(text: string): OfflineVoiceDraft | null {
  const trimmed = text.trim();
  if (!trimmed) {
    return null;
  }
  const draft: OfflineVoiceDraft = {
    id: createId('draft'),
    text: trimmed.slice(0, 4000),
    createdAt: Date.now(),
  };
  const next = [draft, ...listOfflineVoiceDrafts()].slice(0, MAX_OFFLINE_DRAFTS);
  setKVJson(KV_KEYS.OFFLINE_VOICE_DRAFTS_JSON, next);
  return draft;
}

export function removeOfflineVoiceDraft(id: string): void {
  const next = listOfflineVoiceDrafts().filter((d) => d.id !== id);
  setKVJson(KV_KEYS.OFFLINE_VOICE_DRAFTS_JSON, next);
}
