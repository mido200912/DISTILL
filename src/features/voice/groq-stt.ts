import type { DetectedLanguage } from '@/data/db/schema';
import type { KeySlotIndex } from '@/data/storage/secure-store';
import { deleteTemporaryAudioFile } from './audio-recorder';
import {
  assertHttpsUrl,
  mapHttpError,
  sanitizeErrorMessage,
  VoicePipelineError,
} from './errors';
import { executeWithKeyPool } from './key-pool';

/**
 * STRICT ARCHITECTURAL RULE:
 * Groq is used EXCLUSIVELY for Speech-to-Text (Whisper).
 * LLM planning and transcript rewriting MUST route through OpenRouter.
 */
export const GROQ_STT_ENDPOINT =
  'https://api.groq.com/openai/v1/audio/transcriptions';

export const GROQ_STT_PRIMARY_MODEL = 'whisper-large-v3-turbo';
export const GROQ_STT_FALLBACK_MODEL = 'whisper-large-v3';
export const DEFAULT_STT_TIMEOUT_MS = 30_000;

const ARABIC_CHAR_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LATIN_WORD_REGEX = /[A-Za-z]{2,}/g;

/**
 * Classifies transcripts accurately into Arabic, English, or bilingual code-switching
 * (e.g. Egyptian Arabic + English technical terms).
 */
export function detectLanguageFromTranscript(
  text: string,
  whisperLanguageHint?: string | null,
): DetectedLanguage {
  const arabicMatches = text.match(ARABIC_CHAR_REGEX)?.length ?? 0;
  const latinWords = text.match(LATIN_WORD_REGEX)?.length ?? 0;

  if (arabicMatches >= 3 && latinWords >= 1) {
    return 'mixed';
  }
  if (arabicMatches >= 3) {
    return 'ar';
  }
  if (latinWords >= 1) {
    return 'en';
  }

  const hint = (whisperLanguageHint ?? '').toLowerCase();
  if (hint.startsWith('ar') || hint === 'arabic') {
    return 'ar';
  }
  return 'en';
}

export interface TranscribeAudioOptions {
  audioUri: string;
  fileName?: string;
  mimeType?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  deleteAfter?: boolean;
  now?: () => number;
}

export interface TranscriptionResult {
  transcript: string;
  detectedLanguage: DetectedLanguage;
  modelUsed: string;
  slotIndex: KeySlotIndex;
}

interface GroqVerboseResponse {
  text?: string;
  language?: string;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new VoicePipelineError(
        'TIMEOUT',
        'Voice transcription timed out. Check your connection and retry.',
        { retryable: true },
      );
    }
    throw new VoicePipelineError(
      'NETWORK_ERROR',
      sanitizeErrorMessage(
        err instanceof Error ? err.message : 'Network error during transcription.',
      ),
      { retryable: false },
    );
  } finally {
    clearTimeout(timer);
  }
}

async function callGroqWhisper(
  model: string,
  apiKey: string,
  audioUri: string,
  fileName: string,
  mimeType: string,
  timeoutMs: number,
  fetchImpl: typeof fetch,
  nowMs: number,
): Promise<Omit<TranscriptionResult, 'slotIndex'>> {
  assertHttpsUrl(GROQ_STT_ENDPOINT);

  const formData = new FormData();
  formData.append('file', {
    uri: audioUri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob);
  formData.append('model', model);
  formData.append('response_format', 'verbose_json');
  formData.append('temperature', '0');
  // Omit `language` for Whisper automatic multilingual & Egyptian dialect detection.

  const response = await fetchWithTimeout(
    fetchImpl,
    GROQ_STT_ENDPOINT,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    },
    timeoutMs,
  );

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    throw mapHttpError(response.status, 'Groq Whisper', {
      retryAfterHeader: response.headers.get('retry-after'),
      responseBodyText: bodyText,
      nowMs,
    });
  }

  let data: GroqVerboseResponse;
  try {
    data = (await response.json()) as GroqVerboseResponse;
  } catch {
    throw new VoicePipelineError(
      'PROVIDER_ERROR',
      'Groq Whisper returned a malformed response.',
      { retryable: true },
    );
  }

  const transcript = (data.text ?? '').trim();
  if (!transcript) {
    throw new VoicePipelineError(
      'EMPTY_TRANSCRIPT',
      'No speech detected in recording. Try speaking closer to the mic or type instead.',
      { retryable: false },
    );
  }

  return {
    transcript,
    detectedLanguage: detectLanguageFromTranscript(transcript, data.language),
    modelUsed: model,
  };
}

/**
 * Transcribes a recorded 16kHz M4A audio file via Groq Whisper using the 5-key
 * rotation pool (`whisper-large-v3-turbo` with automatic fallback to `whisper-large-v3`).
 * Always deletes the temporary local audio file on exit regardless of rotations or failures.
 */
export async function transcribeAudioWithGroq(
  options: TranscribeAudioOptions,
): Promise<TranscriptionResult> {
  const {
    audioUri,
    fileName = 'distill-voice.m4a',
    mimeType = 'audio/mp4',
    timeoutMs = DEFAULT_STT_TIMEOUT_MS,
    fetchImpl = fetch,
    deleteAfter = true,
    now = Date.now,
  } = options;

  try {
    const { result, slotIndex } = await executeWithKeyPool(
      'groq',
      async (apiKey) => {
        try {
          return await callGroqWhisper(
            GROQ_STT_PRIMARY_MODEL,
            apiKey,
            audioUri,
            fileName,
            mimeType,
            timeoutMs,
            fetchImpl,
            now(),
          );
        } catch (primaryErr) {
          // On key-specific errors (429/402/401/403), immediately bubble up so the
          // 5-key pool rotates to the next healthy Groq key rather than hammering the same key.
          if (
            primaryErr instanceof VoicePipelineError &&
            (primaryErr.code === 'RATE_LIMITED' ||
              primaryErr.code === 'QUOTA_EXHAUSTED' ||
              primaryErr.code === 'INVALID_API_KEY' ||
              primaryErr.code === 'BAD_REQUEST' ||
              primaryErr.code === 'NETWORK_ERROR' ||
              primaryErr.code === 'OFFLINE' ||
              primaryErr.code === 'EMPTY_TRANSCRIPT')
          ) {
            throw primaryErr;
          }

          // For model-level 5xx / transient error on turbo, try whisper-large-v3 fallback.
          return await callGroqWhisper(
            GROQ_STT_FALLBACK_MODEL,
            apiKey,
            audioUri,
            fileName,
            mimeType,
            timeoutMs,
            fetchImpl,
            now(),
          );
        }
      },
      { now },
    );

    return {
      ...result,
      slotIndex,
    };
  } finally {
    if (deleteAfter) {
      deleteTemporaryAudioFile(audioUri);
    }
  }
}
