import { z } from 'zod';
import { assertHttpsUrl } from '@/features/voice/errors';
import {
  cacheBlockedNodesConfig,
  getBlockedNodesConfig,
  type BlockedNodesConfig,
} from './native-shield-bridge';

const PACKAGE_NAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
const RESOURCE_ID_REGEX = /^[a-zA-Z0-9._-]+:id\/[a-zA-Z0-9._-]+$/;

export const BlockedNodeTargetSchema = z.object({
  app_label: z.string().trim().min(1).max(80),
  blocked_view_ids: z.array(z.string().regex(RESOURCE_ID_REGEX)).max(40),
  blocked_tab_ids: z.array(z.string().regex(RESOURCE_ID_REGEX)).max(20),
  blocked_content_descriptions: z.array(z.string().trim().min(1).max(60)).max(20),
});

export const BlockedNodesConfigSchema = z.object({
  version: z.number().int().min(1),
  updated_at: z.string().trim().min(1).max(64),
  targets: z
    .record(z.string().regex(PACKAGE_NAME_REGEX), BlockedNodeTargetSchema)
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one target package is required',
    }),
});

export interface RefreshBlockedNodesOptions {
  remoteUrl: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  onUpdated?: (config: BlockedNodesConfig) => Promise<void> | void;
}

export interface RefreshBlockedNodesResult {
  updated: boolean;
  config: BlockedNodesConfig;
  reason?: string;
}

/**
 * Fetches updated `blocked_nodes.json` strictly over HTTPS, validates every
 * package & resource ID via Zod, caches into MMKV only if valid and >= current
 * version, and falls back gracefully to cached/bundled defaults on any error.
 */
export async function refreshBlockedNodesRemoteConfig(
  options: RefreshBlockedNodesOptions,
): Promise<RefreshBlockedNodesResult> {
  const current = getBlockedNodesConfig();
  const { remoteUrl, timeoutMs = 10_000, fetchImpl = fetch, onUpdated } = options;

  try {
    assertHttpsUrl(remoteUrl);
  } catch {
    return {
      updated: false,
      config: current,
      reason: 'INSECURE_URL',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(remoteUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        updated: false,
        config: current,
        reason: `HTTP_${response.status}`,
      };
    }

    const rawJson: unknown = await response.json();
    const parsed = BlockedNodesConfigSchema.safeParse(rawJson);
    if (!parsed.success) {
      return {
        updated: false,
        config: current,
        reason: 'INVALID_SCHEMA',
      };
    }

    if (parsed.data.version < current.version) {
      return {
        updated: false,
        config: current,
        reason: 'STALE_VERSION',
      };
    }

    cacheBlockedNodesConfig(parsed.data);
    if (onUpdated) {
      await onUpdated(parsed.data);
    }

    return {
      updated: true,
      config: parsed.data,
    };
  } catch {
    return {
      updated: false,
      config: current,
      reason: 'NETWORK_OR_PARSE_ERROR',
    };
  } finally {
    clearTimeout(timer);
  }
}
