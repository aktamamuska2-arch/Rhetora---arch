import { GoogleGenAI } from '@google/genai';
import { validateExternalEndpointUrl } from '@/lib/rhetora/url-safety';
import type { KeyTokenFormat } from './tiers';

export const GOOGLE_GEMINI_OFFICIAL_BASE_URL = 'https://generativelanguage.googleapis.com';
export const DEFAULT_GEMINI_API_VERSION = 'v1beta';

export type GeminiKeySource = 'byok' | 'server_env';

/**
 * Detects URLs injected by platform AI gateways (such as Netlify AI Gateway)
 * that proxy Gemini requests and break direct BYOK keys or preview models
 * like gemini-decision-2.
 */
export function isNetlifyGatewayUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.includes('ai-gateway') || lower.includes('/.netlify/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'ai-gateway.netlify.app' ||
      host.endsWith('.netlify.app') ||
      host.endsWith('.netlify.com') ||
      host.includes('netlify-gateway')
    );
  } catch {
    return false;
  }
}

export function isNetlifyRuntime(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    env.NETLIFY?.trim() ||
      env.NETLIFY_SITE_ID?.trim() ||
      env.NETLIFY_LOCAL?.trim() ||
      isNetlifyGatewayUrl(env.GOOGLE_GEMINI_BASE_URL)
  );
}

/**
 * Detects gateway/proxy error payloads such as Netlify AI Gateway's:
 * {"error":{"message":"unable to find suitable provider for gemini/gemini-decision-2","type":"bad_request","code":"unknown_model"}}
 */
export function isGatewayProxyError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('unable to find suitable provider') ||
    lower.includes('unknown_model') ||
    (lower.includes('bad_request') && lower.includes('request_id') && lower.includes('gemini/'))
  );
}

/**
 * Resolves the Gemini API base URL with strict precedence so user-supplied
 * Google AI Studio keys and direct-only APIs (like gemini-decision-2 and
 * gemini-embedding-2) never get silently hijacked by Netlify's auto-injected
 * GOOGLE_GEMINI_BASE_URL.
 */
export function resolveGeminiBaseUrl(opts: {
  keySource?: GeminiKeySource;
  keyFormat?: KeyTokenFormat;
  forceDirectBaseUrl?: boolean;
  env?: Record<string, string | undefined>;
} = {}): string {
  const env = opts.env ?? process.env;

  if (opts.forceDirectBaseUrl) {
    return GOOGLE_GEMINI_OFFICIAL_BASE_URL;
  }

  // Never send a user's personal Google API key to a platform-injected proxy.
  if (opts.keySource === 'byok') {
    return GOOGLE_GEMINI_OFFICIAL_BASE_URL;
  }

  // Standard Google AI Studio / Developer API keys always belong on Google's direct endpoint.
  if (opts.keyFormat === 'aiza_token' || opts.keyFormat === 'aq_token') {
    return GOOGLE_GEMINI_OFFICIAL_BASE_URL;
  }

  // Bypass Netlify runtime / Netlify AI Gateway auto-injection completely.
  if (isNetlifyRuntime(env)) {
    return GOOGLE_GEMINI_OFFICIAL_BASE_URL;
  }

  const envBaseUrl = env.GOOGLE_GEMINI_BASE_URL?.trim();
  if (envBaseUrl && !isNetlifyGatewayUrl(envBaseUrl)) {
    const check = validateExternalEndpointUrl(envBaseUrl);
    if (check.allowed && check.normalizedUrl) {
      return check.normalizedUrl;
    }
  }

  return GOOGLE_GEMINI_OFFICIAL_BASE_URL;
}

export function createGeminiClient(opts: {
  apiKey: string;
  apiVersion?: string;
  keySource?: GeminiKeySource;
  keyFormat?: KeyTokenFormat;
  forceDirectBaseUrl?: boolean;
  env?: Record<string, string | undefined>;
}): GoogleGenAI {
  const baseUrl = resolveGeminiBaseUrl({
    keySource: opts.keySource,
    keyFormat: opts.keyFormat,
    forceDirectBaseUrl: opts.forceDirectBaseUrl,
    env: opts.env,
  });

  return new GoogleGenAI({
    apiKey: opts.apiKey.trim(),
    apiVersion: opts.apiVersion ?? DEFAULT_GEMINI_API_VERSION,
    httpOptions: {
      baseUrl,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}
