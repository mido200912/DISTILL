import { getKVStore, KV_KEYS } from '@/data/storage/kv-store';
import {
  deleteSecret,
  getSecret,
  hasSecret,
  SECURE_KEYS,
  setSecret,
} from '@/data/storage/secure-store';
import { syncPinHashToNative } from '@/data/sync/native-shield-bridge';

export const PIN_PBKDF2_ITERATIONS = 100_000;
export const PIN_SALT_BYTES = 16;
export const PIN_DERIVED_BYTES = 32;
export const MAX_FREE_PIN_ATTEMPTS = 5;

const PIN_FORMAT_REGEX = /^\d{4,6}$/;

export function isValidStrictPin(pin: string): boolean {
  return PIN_FORMAT_REGEX.test(pin.trim());
}

export function computePinCooldownMs(failedAttempts: number): number {
  if (failedAttempts < MAX_FREE_PIN_ATTEMPTS) return 0;
  if (failedAttempts === MAX_FREE_PIN_ATTEMPTS) return 30_000; // 30s
  if (failedAttempts === MAX_FREE_PIN_ATTEMPTS + 1) return 120_000; // 2m
  return 300_000; // 5m
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length === 0 || clean.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(clean)) {
    return new Uint8Array(0);
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function utf8Bytes(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      out.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(out);
}

export function generateRandomSaltHex(byteLength: number = PIN_SALT_BYTES): string {
  const buf = new Uint8Array(byteLength);
  const gCrypto = globalThis.crypto;
  if (gCrypto && typeof gCrypto.getRandomValues === 'function') {
    gCrypto.getRandomValues(buf);
  } else {
    // Fallback entropy mixing if running in an environment without WebCrypto
    let seed = Date.now() ^ Math.floor(Math.random() * 0xffffffff);
    for (let i = 0; i < buf.length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      buf[i] = (seed ^ Math.floor(Math.random() * 256)) & 0xff;
    }
  }
  return bytesToHex(buf);
}

// Pure RFC 6234 SHA-256 fallback for Hermes/RN environments without crypto.subtle
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Pure(data: Uint8Array): Uint8Array {
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const bitLen = data.length * 8;
  const paddedLen = (((data.length + 9 + 63) >> 6) << 6);
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const w15 = w[i - 15]!;
      const w2 = w[i - 2]!;
      const s0 =
        ((w15 >>> 7) | (w15 << 25)) ^
        ((w15 >>> 18) | (w15 << 14)) ^
        (w15 >>> 3);
      const s1 =
        ((w2 >>> 17) | (w2 << 15)) ^
        ((w2 >>> 19) | (w2 << 13)) ^
        (w2 >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 =
        ((e >>> 6) | (e << 26)) ^
        ((e >>> 11) | (e << 21)) ^
        ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 =
        ((a >>> 2) | (a << 30)) ^
        ((a >>> 13) | (a << 19)) ^
        ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function hmacSha256Pure(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = key.length > blockSize ? sha256Pure(key) : key;
  const ipad = new Uint8Array(blockSize);
  const opad = new Uint8Array(blockSize);
  ipad.fill(0x36);
  opad.fill(0x5c);
  for (let i = 0; i < k.length; i += 1) {
    ipad[i] = (ipad[i]! ^ k[i]!) & 0xff;
    opad[i] = (opad[i]! ^ k[i]!) & 0xff;
  }
  const inner = new Uint8Array(blockSize + message.length);
  inner.set(ipad, 0);
  inner.set(message, blockSize);
  const innerHash = sha256Pure(inner);

  const outer = new Uint8Array(blockSize + 32);
  outer.set(opad, 0);
  outer.set(innerHash, blockSize);
  return sha256Pure(outer);
}

/**
 * RFC 2898 PBKDF2-HMAC-SHA256 producing a 32-byte hex string matching
 * Android's `SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")` byte-for-byte.
 */
export async function derivePbkdf2Sha256Hex(
  pin: string,
  saltHex: string,
  iterations: number = PIN_PBKDF2_ITERATIONS,
): Promise<string> {
  const passwordBytes = utf8Bytes(pin.trim());
  const saltBytes = hexToBytes(saltHex);

  const subtle = globalThis.crypto?.subtle;
  if (subtle && typeof subtle.importKey === 'function') {
    const baseKey = await subtle.importKey(
      'raw',
      passwordBytes.buffer as ArrayBuffer,
      { name: 'PBKDF2' },
      false,
      ['deriveBits'],
    );
    const derived = await subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt: saltBytes.buffer as ArrayBuffer,
        iterations,
      },
      baseKey,
      PIN_DERIVED_BYTES * 8,
    );
    return bytesToHex(new Uint8Array(derived));
  }

  // Pure-TS RFC 2898 PBKDF2-HMAC-SHA256 (single 32-byte block INT(1))
  const saltBlock = new Uint8Array(saltBytes.length + 4);
  saltBlock.set(saltBytes, 0);
  saltBlock[saltBytes.length + 3] = 1;

  let u = hmacSha256Pure(passwordBytes, saltBlock);
  const out = new Uint8Array(u);
  for (let i = 1; i < iterations; i += 1) {
    u = hmacSha256Pure(passwordBytes, u);
    for (let j = 0; j < out.length; j += 1) {
      out[j] = (out[j]! ^ u[j]!) & 0xff;
    }
  }
  return bytesToHex(out);
}

/**
 * Constant-time hex string equality preventing timing side-channels.
 */
export function constantTimeHexEqual(a: string, b: string): boolean {
  const ba = hexToBytes(a);
  const bb = hexToBytes(b);
  if (ba.length === 0 || ba.length !== bb.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < ba.length; i += 1) {
    diff |= ba[i]! ^ bb[i]!;
  }
  return diff === 0;
}

export interface PinLockoutState {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

export function getPinLockoutState(): PinLockoutState {
  const kv = getKVStore();
  const failedAttempts = kv.getNumber(KV_KEYS.STRICT_PIN_FAILED_ATTEMPTS) ?? 0;
  const lockedUntilMs = kv.getNumber(KV_KEYS.STRICT_PIN_LOCKOUT_UNTIL) ?? null;
  return { failedAttempts, lockedUntilMs };
}

export function resetPinLockoutState(): void {
  const kv = getKVStore();
  kv.remove(KV_KEYS.STRICT_PIN_FAILED_ATTEMPTS);
  kv.remove(KV_KEYS.STRICT_PIN_LOCKOUT_UNTIL);
}

export async function isStrictPinConfigured(): Promise<boolean> {
  const [hasHash, hasSalt] = await Promise.all([
    hasSecret(SECURE_KEYS.STRICT_MODE_PIN_HASH),
    hasSecret(SECURE_KEYS.STRICT_MODE_PIN_SALT),
  ]);
  return hasHash && hasSalt;
}

export async function saveStrictModePin(
  pin: string,
  iterations: number = PIN_PBKDF2_ITERATIONS,
): Promise<boolean> {
  if (!isValidStrictPin(pin)) {
    return false;
  }
  const saltHex = generateRandomSaltHex(PIN_SALT_BYTES);
  const hashHex = await derivePbkdf2Sha256Hex(pin, saltHex, iterations);

  await Promise.all([
    setSecret(SECURE_KEYS.STRICT_MODE_PIN_HASH, hashHex),
    setSecret(SECURE_KEYS.STRICT_MODE_PIN_SALT, saltHex),
  ]);
  resetPinLockoutState();
  await syncPinHashToNative(hashHex, saltHex);
  return true;
}

export async function clearStrictModePin(): Promise<void> {
  await Promise.all([
    deleteSecret(SECURE_KEYS.STRICT_MODE_PIN_HASH),
    deleteSecret(SECURE_KEYS.STRICT_MODE_PIN_SALT),
  ]);
  resetPinLockoutState();
  await syncPinHashToNative(null, null);
}

export interface VerifyPinOutcome {
  ok: boolean;
  lockedUntilMs: number | null;
  failedAttempts: number;
}

export async function verifyStrictModePin(
  candidatePin: string,
  options?: { nowMs?: number; iterations?: number },
): Promise<VerifyPinOutcome> {
  const nowMs = options?.nowMs ?? Date.now();
  const iterations = options?.iterations ?? PIN_PBKDF2_ITERATIONS;
  const lockout = getPinLockoutState();

  if (lockout.lockedUntilMs !== null && lockout.lockedUntilMs > nowMs) {
    return {
      ok: false,
      lockedUntilMs: lockout.lockedUntilMs,
      failedAttempts: lockout.failedAttempts,
    };
  }

  const [storedHash, storedSalt] = await Promise.all([
    getSecret(SECURE_KEYS.STRICT_MODE_PIN_HASH),
    getSecret(SECURE_KEYS.STRICT_MODE_PIN_SALT),
  ]);

  if (!storedHash || !storedSalt) {
    return { ok: false, lockedUntilMs: null, failedAttempts: lockout.failedAttempts };
  }

  const derived = await derivePbkdf2Sha256Hex(candidatePin, storedSalt, iterations);
  if (constantTimeHexEqual(derived, storedHash)) {
    resetPinLockoutState();
    return { ok: true, lockedUntilMs: null, failedAttempts: 0 };
  }

  const nextFailures = lockout.failedAttempts + 1;
  const cooldownMs = computePinCooldownMs(nextFailures);
  const nextLockUntil = cooldownMs > 0 ? nowMs + cooldownMs : null;

  const kv = getKVStore();
  kv.set(KV_KEYS.STRICT_PIN_FAILED_ATTEMPTS, nextFailures);
  if (nextLockUntil !== null) {
    kv.set(KV_KEYS.STRICT_PIN_LOCKOUT_UNTIL, nextLockUntil);
  } else {
    kv.remove(KV_KEYS.STRICT_PIN_LOCKOUT_UNTIL);
  }

  return {
    ok: false,
    lockedUntilMs: nextLockUntil,
    failedAttempts: nextFailures,
  };
}
