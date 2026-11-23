import { sanitizeErrorMessage } from '@/features/voice/errors';

/**
 * Strips any potential API key, Bearer token, hex PIN hash, or long user transcript
 * before rendering safe diagnostics inside the Error Boundary.
 */
export function sanitizeDiagnosticsForBoundary(err: unknown): string {
  const raw =
    err instanceof Error
      ? `${err.name}: ${err.message}`
      : 'Unexpected runtime error';
  return sanitizeErrorMessage(raw)
    .replace(/\b[0-9a-f]{32,64}\b/gi, '[REDACTED_HEX]')
    .slice(0, 140);
}
