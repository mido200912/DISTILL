/**
 * Generates collision-resistant local IDs without requiring native crypto polyfills.
 */
export function createId(prefix: string): string {
  const now = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${now}_${rand}`;
}
