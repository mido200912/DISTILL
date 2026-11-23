import type { ProviderPoolId } from '@/data/storage/secure-store';

export type VoiceErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
  | 'QUOTA_EXHAUSTED'
  | 'ALL_KEYS_EXHAUSTED'
  | 'BAD_REQUEST'
  | 'TIMEOUT'
  | 'OFFLINE'
  | 'NETWORK_ERROR'
  | 'EMPTY_TRANSCRIPT'
  | 'INVALID_PLAN_JSON'
  | 'PERMISSION_DENIED'
  | 'RECORDING_FAILED'
  | 'INSECURE_ENDPOINT'
  | 'PROVIDER_ERROR';

export class VoicePipelineError extends Error {
  readonly code: VoiceErrorCode;
  readonly retryable: boolean;
  readonly statusCode?: number;
  readonly retryAfterMs?: number;

  constructor(
    code: VoiceErrorCode,
    message: string,
    options?: {
      retryable?: boolean;
      statusCode?: number;
      retryAfterMs?: number;
    },
  ) {
    super(message);
    this.name = 'VoicePipelineError';
    this.code = code;
    this.retryable = options?.retryable ?? false;
    this.statusCode = options?.statusCode;
    this.retryAfterMs = options?.retryAfterMs;
  }
}

export class AllKeysExhaustedError extends VoicePipelineError {
  readonly provider: ProviderPoolId;
  readonly nextRetryAt: number | null;

  constructor(
    provider: ProviderPoolId,
    nextRetryAt: number | null,
    message?: string,
  ) {
    const providerName = provider === 'groq' ? 'Groq' : 'OpenRouter';
    const defaultMsg = nextRetryAt
      ? `All configured ${providerName} API keys are currently unavailable or cooling down. Try again after ${new Date(nextRetryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} or update keys in AI Settings.`
      : `All configured ${providerName} API keys are invalid or exhausted. Update or reset your key pool in AI Settings.`;

    super('ALL_KEYS_EXHAUSTED', message ?? defaultMsg, { retryable: false });
    this.name = 'AllKeysExhaustedError';
    this.provider = provider;
    this.nextRetryAt = nextRetryAt;
  }
}

/**
 * Security guard: guarantees API clients never send bearer keys over plaintext HTTP.
 */
export function assertHttpsUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new VoicePipelineError(
      'INSECURE_ENDPOINT',
      'Invalid endpoint URL configuration.',
    );
  }
  if (parsed.protocol !== 'https:') {
    throw new VoicePipelineError(
      'INSECURE_ENDPOINT',
      'Refusing to transmit credentials over a non-HTTPS endpoint.',
    );
  }
}

/**
 * Sanitizes external error messages so secrets or Bearer tokens can never leak into UI/logs.
 */
export function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/gsk_[A-Za-z0-9_-]+/g, '[REDACTED_GROQ_KEY]')
    .replace(/sk-or-[A-Za-z0-9_-]+/g, '[REDACTED_OPENROUTER_KEY]')
    .slice(0, 220);
}

/**
 * Parses HTTP Retry-After header (seconds or HTTP date) into milliseconds.
 */
export function parseRetryAfterHeader(
  headerValue: string | null | undefined,
  nowMs: number = Date.now(),
): number | null {
  if (!headerValue) {
    return null;
  }
  const trimmed = headerValue.trim();
  if (!trimmed) {
    return null;
  }

  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.max(1_000, Math.round(seconds * 1000));
  }

  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const delta = parsedDate - nowMs;
    return delta > 0 ? delta : 1_000;
  }

  return null;
}

const QUOTA_BODY_REGEX =
  /insufficient[_\s-]?quota|insufficient[_\s-]?credits|credit[s]?\s+exhausted|billing|payment\s+required|exceeded\s+your\s+current\s+quota|out\s+of\s+credits/i;

export function mapHttpError(
  status: number,
  providerLabel: string,
  options?: {
    retryAfterHeader?: string | null;
    responseBodyText?: string | null;
    nowMs?: number;
  },
): VoicePipelineError {
  const bodyText = options?.responseBodyText ?? '';

  if (status === 402 || (status === 429 && QUOTA_BODY_REGEX.test(bodyText))) {
    return new VoicePipelineError(
      'QUOTA_EXHAUSTED',
      `${providerLabel} key credit/quota exhausted.`,
      { retryable: true, statusCode: status },
    );
  }

  if (status === 401 || status === 403) {
    return new VoicePipelineError(
      'INVALID_API_KEY',
      `${providerLabel} rejected the API key. Check your key in AI Settings.`,
      { retryable: true, statusCode: status },
    );
  }

  if (status === 429) {
    const retryAfterMs =
      parseRetryAfterHeader(options?.retryAfterHeader, options?.nowMs) ??
      undefined;
    return new VoicePipelineError(
      'RATE_LIMITED',
      `${providerLabel} rate limit reached.`,
      { retryable: true, statusCode: status, retryAfterMs },
    );
  }

  if (status === 400 || status === 422) {
    return new VoicePipelineError(
      'BAD_REQUEST',
      `${providerLabel} rejected the request payload (HTTP ${status}).`,
      { retryable: false, statusCode: status },
    );
  }

  if (status >= 500) {
    return new VoicePipelineError(
      'PROVIDER_ERROR',
      `${providerLabel} is temporarily unavailable (HTTP ${status}).`,
      { retryable: true, statusCode: status },
    );
  }

  return new VoicePipelineError(
    'PROVIDER_ERROR',
    `${providerLabel} request failed (HTTP ${status}).`,
    { retryable: false, statusCode: status },
  );
}
