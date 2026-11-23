import type { DetectedLanguage } from '@/data/db/schema';
import { getSecret, SECURE_KEYS } from '@/data/storage/secure-store';
import { deleteTemporaryAudioFile } from './audio-recorder';
import {
  assertHttpsUrl,
  mapHttpError,
  sanitizeErrorMessage,
  VoicePipelineError,
} from './errors';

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
}

export interface TranscriptionResult {
  transcript: string;
  detectedLanguage: DetectedLanguage;
  modelUsed: string;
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
      { retryable: true },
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
): Promise<TranscriptionResult> {
  assertHttpsUrl(GROQ_STT_ENDPOINT);

  const formData = new FormData();
  // React Native multipart/form-data file descriptor
  formData.append('file', {
    uri: audioUri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob);
  formData.append('model', model);
  formData.append('response_format', 'verbose_json');
  formData.append('temperature', '0');
  // Intentionally omit `language` to enable Whisper auto-detection across Arabic,
  // Egyptian Arabic dialect, English, and bilingual code-switching.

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
    throw mapHttpError(response.status, 'Groq Whisper');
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
 * Transcribes a recorded 16kHz M4A audio file via Groq Whisper (`whisper-large-v3-turbo`)
 * with automatic fallback to `whisper-large-v3` on transient failures/rate limits.
 * Always deletes the temporary local audio file on exit (success or failure).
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
  } = options;

  try {
    const apiKey = await getSecret(SECURE_KEYS.GROQ_API_KEY);
    if (!apiKey) {
      throw new VoicePipelineError(
        'MISSING_API_KEY',
        'Add your Groq API key in AI Settings to transcribe voice notes.',
        { retryable: false },
      );
    }

    try {
      return await callGroqWhisper(
        GROQ_STT_PRIMARY_MODEL,
        apiKey,
        audioUri,
        fileName,
        mimeType,
        timeoutMs,
        fetchImpl,
      );
    } catch (primaryErr) {
      if (primaryErr instanceof VoicePipelineError && primaryErr.retryable) {
        return await callGroqWhisper(
          GROQ_STT_FALLBACK_MODEL,
          apiKey,
          audioUri,
          fileName,
          mimeType,
          timeoutMs,
          fetchImpl,
        );
      }
      throw primaryErr;
    }
  } finally {
    if (deleteAfter) {
      deleteTemporaryAudioFile(audioUri);
    }
  }
}
