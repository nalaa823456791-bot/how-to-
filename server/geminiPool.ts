import { GoogleGenAI } from '@google/genai';

interface KeySlot {
  id: string;
  key: string;
  cooldownUntil: number;
}

const MAX_POOL_KEYS = 8;
const COOLDOWN_MS = 60_000;

function normalizeBaseUrl(rawUrl?: string): string {
  const fallback = 'https://generativelanguage.googleapis.com';
  if (!rawUrl || !rawUrl.trim()) return fallback;
  return rawUrl.trim().replace(/\/v1beta\/?$/i, '').replace(/\/+$/, '') || fallback;
}

function isPlaceholderKey(value: string): boolean {
  const normalized = value.trim();
  if (!normalized) return true;
  return (
    normalized === 'MY_GEMINI_API_KEY' ||
    normalized === 'YOUR_GEMINI_API_KEY' ||
    normalized.startsWith('PLACEHOLDER')
  );
}

export class GeminiKeyPool {
  private slots: KeySlot[] = [];
  private cursor = 0;
  private readonly baseUrl: string;
  private readonly apiVersion: string;

  constructor() {
    this.baseUrl = normalizeBaseUrl(process.env.GEMINI_BASE_URL);
    this.apiVersion = (process.env.GEMINI_API_VERSION || 'v1beta').trim() || 'v1beta';
    this.loadKeysFromEnv();
  }

  private loadKeysFromEnv(): void {
    const candidates: Array<{ id: string; value: string }> = [];

    // 1. Numbered backend keys GEMINI_API_KEY_1 .. GEMINI_API_KEY_8
    for (let i = 1; i <= MAX_POOL_KEYS; i++) {
      const val = process.env[`GEMINI_API_KEY_${i}`];
      if (val && !isPlaceholderKey(val)) {
        candidates.push({ id: `slot_${i}`, value: val.trim() });
      }
    }

    // 2. Comma/newline-separated GEMINI_API_KEYS
    if (process.env.GEMINI_API_KEYS) {
      const parts = process.env.GEMINI_API_KEYS.split(/[\n,]+/)
        .map((s) => s.trim())
        .filter((s) => s && !isPlaceholderKey(s));
      parts.forEach((part, idx) => {
        candidates.push({ id: `list_${idx + 1}`, value: part });
      });
    }

    // 3. Standard GEMINI_API_KEY injected by runtime / Secrets
    if (process.env.GEMINI_API_KEY && !isPlaceholderKey(process.env.GEMINI_API_KEY)) {
      candidates.push({ id: 'primary', value: process.env.GEMINI_API_KEY.trim() });
    }

    // Deduplicate while keeping order, capped at 8 keys
    const seen = new Set<string>();
    const unique: KeySlot[] = [];
    for (const item of candidates) {
      if (!seen.has(item.value)) {
        seen.add(item.value);
        unique.push({
          id: item.id,
          key: item.value,
          cooldownUntil: 0,
        });
        if (unique.length >= MAX_POOL_KEYS) break;
      }
    }

    this.slots = unique;
  }

  public hasKeys(): boolean {
    if (this.slots.length === 0) {
      this.loadKeysFromEnv();
    }
    return this.slots.length > 0;
  }

  private getOrderedSlotIndices(): number[] {
    if (this.slots.length === 0) {
      this.loadKeysFromEnv();
    }
    const total = this.slots.length;
    if (total === 0) return [];

    const now = Date.now();
    const start = this.cursor % total;
    this.cursor = (this.cursor + 1) % total;

    const ready: number[] = [];
    const cooling: number[] = [];

    for (let offset = 0; offset < total; offset++) {
      const idx = (start + offset) % total;
      if (this.slots[idx].cooldownUntil <= now) {
        ready.push(idx);
      } else {
        cooling.push(idx);
      }
    }

    return [...ready, ...cooling];
  }

  private createClient(apiKey: string, useExplicitBaseUrl = true): GoogleGenAI {
    const httpOptions: {
      baseUrl?: string;
      apiVersion?: string;
      headers: Record<string, string>;
    } = {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    };

    if (useExplicitBaseUrl) {
      httpOptions.baseUrl = this.baseUrl;
      httpOptions.apiVersion = this.apiVersion;
    }

    return new GoogleGenAI({
      apiKey,
      ...(useExplicitBaseUrl ? { apiVersion: this.apiVersion } : {}),
      httpOptions,
    });
  }

  public async executeWithFailover<T>(
    operation: (client: GoogleGenAI) => Promise<T>
  ): Promise<T> {
    const indices = this.getOrderedSlotIndices();
    if (indices.length === 0) {
      throw new Error(
        'No Google AI API key is configured on the server. Add your key(s) in Settings > Secrets.'
      );
    }

    let lastError: unknown = null;

    for (const idx of indices) {
      const slot = this.slots[idx];
      const client = this.createClient(slot.key, true);
      try {
        const result = await operation(client);
        slot.cooldownUntil = 0;
        return result;
      } catch (err: unknown) {
        lastError = err;
        const status = extractStatusCode(err);
        // If explicit baseUrl hit 403 (e.g., sandbox proxy-scoped key), retry once with SDK default routing
        if (status === 403) {
          try {
            const fallbackClient = this.createClient(slot.key, false);
            const fallbackResult = await operation(fallbackClient);
            slot.cooldownUntil = 0;
            return fallbackResult;
          } catch (fallbackErr: unknown) {
            lastError = fallbackErr;
          }
        }
        if (this.isRetryableOrKeyError(lastError)) {
          slot.cooldownUntil = Date.now() + COOLDOWN_MS;
          continue;
        }
        throw lastError;
      }
    }

    throw lastError ?? new Error('All configured backend AI keys failed to process the request.');
  }

  private isRetryableOrKeyError(err: unknown): boolean {
    const status = extractStatusCode(err);
    if (status === 429 || status === 500 || status === 502 || status === 503 || status === 403 || status === 400) {
      return true;
    }
    const msg = err instanceof Error ? err.message : String(err ?? '');
    return /RESOURCE_EXHAUSTED|API_KEY_INVALID|PERMISSION_DENIED|UNAVAILABLE|quota|rate limit/i.test(
      msg
    );
  }
}

export function extractStatusCode(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null) {
    const record = err as Record<string, unknown>;
    if (typeof record.status === 'number') return record.status;
    if (typeof record.code === 'number') return record.code;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/\b(400|401|403|404|429|500|502|503)\b/);
  return match ? Number(match[1]) : undefined;
}

function extractCleanUpstreamMessage(raw: string): string {
  const scrubbed = raw.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]');
  try {
    const outer = JSON.parse(scrubbed) as { error?: { message?: string } };
    const inner = outer?.error?.message;
    if (typeof inner === 'string') {
      try {
        const nested = JSON.parse(inner) as { error?: { message?: string } };
        if (typeof nested?.error?.message === 'string') {
          return nested.error.message.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]');
        }
      } catch {
        return inner.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]');
      }
    }
  } catch {
    // Not JSON; fall back to scrubbed raw string
  }
  return scrubbed;
}

export function sanitizeErrorMessage(err: unknown, usedThinkingMode: boolean): {
  status: number;
  message: string;
} {
  const status = extractStatusCode(err) ?? 500;
  const raw = err instanceof Error ? err.message : String(err ?? 'Unexpected AI service error.');
  const scrubbed = extractCleanUpstreamMessage(raw);

  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(scrubbed)) {
    if (usedThinkingMode) {
      return {
        status: 429,
        message:
          'Deep Thinking mode uses gemini-4-carbon, which requires a billing-enabled API key or higher quota. Switch off Deep Thinking for fast mode, or add a billing-enabled key in Settings > Secrets.',
      };
    }
    return {
      status: 429,
      message:
        'Rate limit reached across available backend capacity. Please wait a moment and try again, or select a billing-enabled API key in Settings > Secrets.',
    };
  }

  if (status === 403 || /PERMISSION_DENIED/i.test(scrubbed)) {
    return {
      status: 403,
      message: `${scrubbed} Please add a valid/billing-enabled Google AI key in Settings > Secrets.`,
    };
  }

  if (status === 400 && /API_KEY_INVALID/i.test(scrubbed)) {
    return {
      status: 400,
      message:
        'The configured server-side API key was rejected. Please check your key in Settings > Secrets.',
    };
  }

  if (status === 404 || /NOT_FOUND/i.test(scrubbed)) {
    return {
      status: 404,
      message: 'The requested AI model is currently unavailable on this endpoint.',
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: scrubbed || 'Failed to generate response. Please try again.',
  };
}
