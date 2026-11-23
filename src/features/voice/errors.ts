export type VoiceErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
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

  constructor(
    code: VoiceErrorCode,
    message: string,
    options?: { retryable?: boolean; statusCode?: number },
  ) {
    super(message);
    this.name = 'VoicePipelineError';
    this.code = code;
    this.retryable = options?.retryable ?? false;
    this.statusCode = options?.statusCode;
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

export function mapHttpError(
  status: number,
  providerLabel: string,
): VoicePipelineError {
  if (status === 401 || status === 403) {
    return new VoicePipelineError(
      'INVALID_API_KEY',
      `${providerLabel} rejected the API key. Check your key in AI Settings.`,
      { retryable: false, statusCode: status },
    );
  }
  if (status === 429) {
    return new VoicePipelineError(
      'RATE_LIMITED',
      `${providerLabel} rate limit reached. Retrying or try again shortly.`,
      { retryable: true, statusCode: status },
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
