import { GoogleGenAI } from '@google/genai';
import {
  getServerGeminiKeys,
  sharedGeminiPool,
  type PoolFailureKind,
} from '@/lib/ai/gemini-pool';
import {
  IntelligenceError,
  type ChoiceAnswer,
  type ChoiceQuestionSpec,
  type DecisionAnswer,
  type DecisionEvaluationResult,
  type DecisionHealthResult,
  type DecisionProvider,
  type DecisionQuestionSpec,
  type NoulAnswer,
  type NoulQuestionSpec,
  type ScoreAnswer,
  type ScoreQuestionSpec,
} from './types';

export const GEMINI_DECISION_2_MODEL = 'gemini-decision-2';
export const DECISIONS_API_VERSION = 'v1beta';
const QUESTION_KEY_REGEX = /^[A-Za-z0-9_-]{1,64}$/;
const DEFAULT_DECISION_TIMEOUT_MS = 30_000;
const MAX_QUESTIONS_PER_BATCH = 1_000;

export function isGeminiKeyPresent(): boolean {
  return getServerGeminiKeys().length > 0;
}

function createDecisionsClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    apiVersion: DECISIONS_API_VERSION,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function classifyDecisionPoolError(err: unknown): { kind: PoolFailureKind; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('rate limit')) {
    return { kind: 'rate_limit', message: raw };
  }
  if (lower.includes('api_key_invalid') || lower.includes('401')) {
    return { kind: 'invalid_key', message: raw };
  }
  // Preview access (403/404) is scoped only to gemini-decision-2 so standard text tiers on the key remain healthy.
  if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('404') || lower.includes('not_found') || lower.includes('not found')) {
    return { kind: 'model_access', message: raw };
  }
  if (lower.includes('timeout') || lower.includes('aborted') || lower.includes('503') || lower.includes('500')) {
    return { kind: 'transient', message: raw };
  }
  return { kind: 'fatal', message: raw };
}

export function validateDecisionRequest(
  input: string,
  questions: Record<string, DecisionQuestionSpec>
): { valid: boolean; reason?: string } {
  if (!input || !input.trim()) {
    return { valid: false, reason: 'Input teks bersama (shared input) tidak boleh kosong.' };
  }
  const entries = Object.entries(questions ?? {});
  if (entries.length === 0) {
    return { valid: false, reason: 'Minimal 1 pertanyaan keputusan harus diberikan.' };
  }
  if (entries.length > MAX_QUESTIONS_PER_BATCH) {
    return {
      valid: false,
      reason: `Maksimal ${MAX_QUESTIONS_PER_BATCH} pertanyaan per permintaan Decisions API.`,
    };
  }

  for (const [key, spec] of entries) {
    if (!QUESTION_KEY_REGEX.test(key)) {
      return {
        valid: false,
        reason: `ID pertanyaan "${key}" tidak valid. Gunakan huruf, angka, "_" atau "-" (1–64 karakter).`,
      };
    }
    if (!spec || typeof spec.instructions !== 'string' || !spec.instructions.trim()) {
      return {
        valid: false,
        reason: `Pertanyaan "${key}" wajib memiliki instructions teks yang tidak kosong.`,
      };
    }
    if (spec.type === 'noul') {
      if (spec.criteria) {
        if (
          typeof spec.criteria.true_description !== 'string' ||
          typeof spec.criteria.false_description !== 'string'
        ) {
          return {
            valid: false,
            reason: `Kriteria noul pada "${key}" harus berisi true_description dan false_description.`,
          };
        }
      }
    } else if (spec.type === 'choice') {
      const optKeys = Object.keys(spec.criteria ?? {});
      if (optKeys.length < 2 || optKeys.length > 255) {
        return {
          valid: false,
          reason: `Pertanyaan choice "${key}" wajib memiliki 2–255 opsi kriteria.`,
        };
      }
    } else if (spec.type === 'score') {
      if (
        !Array.isArray(spec.criteria) ||
        spec.criteria.length < 2 ||
        spec.criteria.length > 255 ||
        spec.criteria.some((c) => typeof c !== 'string' || !c.trim())
      ) {
        return {
          valid: false,
          reason: `Pertanyaan score "${key}" wajib memiliki 2–255 level rubrik non-kosong berurutan dari terendah ke tertinggi.`,
        };
      }
    } else {
      return {
        valid: false,
        reason: `Tipe pertanyaan pada "${key}" tidak didukung. Gunakan noul, choice, atau score.`,
      };
    }
  }

  return { valid: true };
}

function normalizeDecisionError(err: unknown): IntelligenceError {
  if (err instanceof IntelligenceError) return err;
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('timeout') || lower.includes('aborted')) {
    return new IntelligenceError({
      code: 'TIMEOUT',
      status: 504,
      service: 'decision',
      message: 'Permintaan Gemini Decision 2 melebihi batas waktu.',
    });
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('rate limit')) {
    return new IntelligenceError({
      code: 'RATE_LIMITED',
      status: 429,
      service: 'decision',
      message:
        'Kuota Decisions API (Preview) tercapai (429). Tunggu beberapa saat atau periksa kuota di Settings > Secrets.',
    });
  }
  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid')
  ) {
    return new IntelligenceError({
      code: 'AUTH_ERROR',
      status: 403,
      service: 'decision',
      message:
        'Kredensial saat ini ditolak untuk Decisions API (401/403). Periksa apakah kunci di Settings > Secrets memiliki akses Preview gemini-decision-2.',
    });
  }
  if (lower.includes('404') || lower.includes('not found') || lower.includes('not_found')) {
    return new IntelligenceError({
      code: 'PREVIEW_UNAVAILABLE',
      status: 404,
      service: 'decision',
      message:
        'Endpoint Decisions API atau model Preview gemini-decision-2 belum tersedia pada proyek/kunci ini (404). Pastikan apiVersion v1beta aktif dan akses Preview tersedia.',
    });
  }
  if (
    lower.includes('safety') ||
    lower.includes('prohibited_content') ||
    lower.includes('blocklist') ||
    lower.includes('content_blocked')
  ) {
    return new IntelligenceError({
      code: 'SAFETY_BLOCKED',
      status: 400,
      service: 'decision',
      message: 'Permintaan diblokir oleh kebijakan keamanan Decisions API.',
    });
  }

  return new IntelligenceError({
    code: 'UPSTREAM_ERROR',
    status: 502,
    service: 'decision',
    message: `Gagal memanggil Gemini Decision 2: ${raw.slice(0, 260)}`,
  });
}

function parseRawAnswer(raw: Record<string, unknown>): DecisionAnswer | null {
  const type = raw.type;
  if (type === 'noul' && typeof raw.noul === 'number') {
    const noul = Math.min(1, Math.max(0, raw.noul));
    const confidence =
      typeof raw.confidence === 'number'
        ? Math.min(1, Math.max(0.5, raw.confidence))
        : Math.max(noul, 1 - noul);
    return { type: 'noul', noul, confidence };
  }
  if (type === 'choice' && typeof raw.choice === 'string') {
    const probabilities =
      raw.probabilities && typeof raw.probabilities === 'object'
        ? (raw.probabilities as Record<string, number>)
        : {};
    const confidence = typeof raw.confidence === 'number' ? raw.confidence : 0;
    return {
      type: 'choice',
      choice: raw.choice,
      probabilities,
      confidence,
    };
  }
  if (type === 'score' && typeof raw.score === 'number') {
    const probabilities =
      raw.probabilities && typeof raw.probabilities === 'object'
        ? (raw.probabilities as Record<string, number>)
        : {};
    const legend =
      raw.legend && typeof raw.legend === 'object'
        ? (raw.legend as Record<string, string>)
        : {};
    const confidence = typeof raw.confidence === 'number' ? raw.confidence : 0;
    return {
      type: 'score',
      score: raw.score,
      legend,
      probabilities,
      confidence,
    };
  }
  return null;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout after ${timeoutMs}ms`)),
      timeoutMs
    );
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export class GeminiDecision2Provider implements DecisionProvider {
  public readonly model = GEMINI_DECISION_2_MODEL;
  public readonly apiVersion = DECISIONS_API_VERSION;

  async evaluateBatch(
    input: string,
    questions: Record<string, DecisionQuestionSpec>,
    timeoutMs = DEFAULT_DECISION_TIMEOUT_MS
  ): Promise<DecisionEvaluationResult> {
    const validation = validateDecisionRequest(input, questions);
    if (!validation.valid) {
      throw new IntelligenceError({
        code: 'INVALID_INPUT',
        status: 400,
        service: 'decision',
        message: validation.reason ?? 'Spesifikasi pertanyaan Decision 2 tidak valid.',
      });
    }

    const keys = getServerGeminiKeys();
    if (keys.length === 0) {
      throw new IntelligenceError({
        code: 'MISSING_KEY',
        status: 400,
        service: 'decision',
        message:
          'GEMINI_API_KEY belum tersedia di server. Tetapkan kunci melalui Settings > Secrets untuk menguji Gemini Decision 2.',
      });
    }

    const started = Date.now();

    try {
      const poolRes = await sharedGeminiPool.execute({
        keys,
        models: [this.model],
        classifyError: classifyDecisionPoolError,
        run: async (keyEntry) => {
          const ai = createDecisionsClient(keyEntry.apiKey);
          const result = await withTimeout(
            ai.decisions.create({
              model: this.model,
              input,
              questions,
            }),
            timeoutMs
          );

          const rawResult = result as unknown as {
            answers?: Record<string, Record<string, unknown>>;
            usage?: { total_input_tokens?: number; total_output_tokens?: number };
            prompt_feedback?: unknown;
          };

          if (!rawResult.answers || Object.keys(rawResult.answers).length === 0) {
            throw new IntelligenceError({
              code: 'SAFETY_BLOCKED',
              status: 400,
              service: 'decision',
              message: rawResult.prompt_feedback
                ? `Decisions API tidak mengembalikan jawaban: ${JSON.stringify(rawResult.prompt_feedback).slice(0, 180)}`
                : 'Decisions API mengembalikan daftar jawaban kosong.',
            });
          }

          const answers: Record<string, DecisionAnswer> = {};
          for (const [k, rawAns] of Object.entries(rawResult.answers)) {
            const parsed = parseRawAnswer(rawAns);
            if (parsed) answers[k] = parsed;
          }

          return {
            answers,
            usage: {
              totalInputTokens: rawResult.usage?.total_input_tokens,
              totalOutputTokens: 0,
            },
            promptFeedback: rawResult.prompt_feedback,
          };
        },
      });

      return {
        model: this.model,
        apiVersion: this.apiVersion,
        answers: poolRes.value.answers,
        latencyMs: Date.now() - started,
        usage: poolRes.value.usage,
        promptFeedback: poolRes.value.promptFeedback,
        evaluatedAt: new Date().toISOString(),
      };
    } catch (err) {
      throw normalizeDecisionError(err);
    }
  }

  async evaluateYesNo(input: string, key: string, spec: NoulQuestionSpec) {
    const res = await this.evaluateBatch(input, { [key]: spec });
    const ans = res.answers[key];
    if (!ans || ans.type !== 'noul') {
      throw new IntelligenceError({
        code: 'UPSTREAM_ERROR',
        status: 502,
        service: 'decision',
        message: `Jawaban "${key}" bukan bertipe noul.`,
      });
    }
    return { answer: ans as NoulAnswer, latencyMs: res.latencyMs, usage: res.usage };
  }

  async evaluateChoice(input: string, key: string, spec: ChoiceQuestionSpec) {
    const res = await this.evaluateBatch(input, { [key]: spec });
    const ans = res.answers[key];
    if (!ans || ans.type !== 'choice') {
      throw new IntelligenceError({
        code: 'UPSTREAM_ERROR',
        status: 502,
        service: 'decision',
        message: `Jawaban "${key}" bukan bertipe choice.`,
      });
    }
    return { answer: ans as ChoiceAnswer, latencyMs: res.latencyMs, usage: res.usage };
  }

  async evaluateRubric(input: string, key: string, spec: ScoreQuestionSpec) {
    const res = await this.evaluateBatch(input, { [key]: spec });
    const ans = res.answers[key];
    if (!ans || ans.type !== 'score') {
      throw new IntelligenceError({
        code: 'UPSTREAM_ERROR',
        status: 502,
        service: 'decision',
        message: `Jawaban "${key}" bukan bertipe score.`,
      });
    }
    return { answer: ans as ScoreAnswer, latencyMs: res.latencyMs, usage: res.usage };
  }

  async healthCheck(): Promise<DecisionHealthResult> {
    const checkedAt = new Date().toISOString();
    if (!isGeminiKeyPresent()) {
      return {
        available: false,
        configured: false,
        model: this.model,
        apiVersion: this.apiVersion,
        errorCode: 'MISSING_KEY',
        message: 'GEMINI_API_KEY belum dikonfigurasi pada server.',
        checkedAt,
      };
    }
    try {
      const probe = await this.evaluateYesNo(
        'The passage states that water boils at 100 degrees Celsius at standard pressure.',
        'health_probe',
        {
          type: 'noul',
          instructions: 'Does the text state a boiling temperature for water?',
          criteria: {
            true_description: 'A boiling temperature is explicitly stated.',
            false_description: 'No boiling temperature is mentioned.',
          },
        }
      );
      return {
        available: true,
        configured: true,
        model: this.model,
        apiVersion: this.apiVersion,
        latencyMs: probe.latencyMs,
        message: `Terhubung ke Gemini Decision 2 (${this.apiVersion}) dalam ${probe.latencyMs} ms.`,
        checkedAt,
      };
    } catch (err) {
      const normalized = normalizeDecisionError(err);
      return {
        available: false,
        configured: true,
        model: this.model,
        apiVersion: this.apiVersion,
        errorCode: normalized.code,
        message: normalized.message,
        checkedAt,
      };
    }
  }
}

export const decisionProvider = new GeminiDecision2Provider();
