import { NextRequest, NextResponse } from 'next/server';
import { AIGatewayError } from '@/lib/ai/types';
import { extractJsonFromText, invokeAIProvider } from '@/lib/ai/gateway';
import { resolveGeminiModelForTask } from '@/lib/ai/gemini-pool';
import {
  COMPETENCY_META,
  DEFAULT_MATRICULATION_CONFIG,
  DIFFICULTY_META,
} from '@/lib/matriculation/config';
import {
  computeSemanticFingerprint,
  sanitizeDifficulty,
  validateMatBatch,
} from '@/lib/matriculation/validation';
import type {
  CompetencyId,
  MatGenerationRecord,
  MatQuestionItem,
  MatQuestionType,
  QuestionGenerationBlueprint,
} from '@/lib/matriculation/types';
import type { AIProviderId } from '@/lib/rhetora/types';
import type { PoolRoutingStrategy } from '@/lib/ai/tiers';

const MAT_GEN_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          conceptId: { type: 'string' },
          questionType: {
            type: 'string',
            enum: [
              'contextual_vocabulary',
              'expression_recognition',
              'collocation_matching',
              'sentence_completion',
              'meaning_in_context',
              'quick_response',
              'synonym_selection',
              'contextual_interpretation',
            ],
          },
          contextCategory: { type: 'string' },
          targetExpression: { type: 'string' },
          prompt: { type: 'string', description: 'Short natural English prompt (<= 15 words).' },
          options: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['id', 'text'],
            },
          },
          correctAnswer: { type: 'string', description: 'Option ID A-D.' },
          explanationId: {
            type: 'string',
            description: 'Concise Bahasa Indonesia explanation of intended meaning.',
          },
          exampleEn: { type: 'string', description: 'Fresh short English example sentence.' },
        },
        required: [
          'conceptId',
          'questionType',
          'contextCategory',
          'prompt',
          'options',
          'correctAnswer',
          'explanationId',
          'exampleEn',
        ],
      },
    },
  },
  required: ['questions'],
};

const MAT_REVIEW_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    flagged: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionId: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['questionId', 'reason'],
      },
    },
  },
  required: ['flagged'],
};

interface MatGenerateRequestBody {
  provider?: AIProviderId;
  model?: string;
  fallbackModels?: string[];
  customBaseUrl?: string;
  poolStrategy?: PoolRoutingStrategy;
  blueprint: QuestionGenerationBlueprint;
  minimizedLearnerSummary?: string;
  existingFingerprints?: string[];
  runAiReview?: boolean;
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export async function POST(req: NextRequest) {
  const started = Date.now();
  try {
    const body = (await req.json()) as MatGenerateRequestBody;
    const blueprint = body.blueprint;

    if (!blueprint || !blueprint.competencyId || !COMPETENCY_META[blueprint.competencyId]) {
      return NextResponse.json(
        { message: 'Blueprint generasi matrikulasi tidak valid.' },
        { status: 400 }
      );
    }

    const compId: CompetencyId = blueprint.competencyId;
    const meta = COMPETENCY_META[compId];
    const diff = sanitizeDifficulty(blueprint.difficultyLevel);
    const diffMeta = DIFFICULTY_META[diff];
    const batchSize = Math.min(12, Math.max(3, Number(blueprint.batchSize || DEFAULT_MATRICULATION_CONFIG.replenishmentBatchSize)));

    const systemInstruction = `You are Rhetora's Matriculation Question Generator (infrastructure only; Rhetora Core controls progression and mastery).
Generate EXACTLY ${batchSize} SHORT English practice questions for competency ${compId} (${meta.nameEn}).
Mandatory rules:
1. One primary concept per question, short clear English prompt (ideally <= ${blueprint.maxPromptWords || 15} words, NO long paragraphs).
2. Provide exactly 4 plausible distinct options (A, B, C, D) with ONE unambiguous correct answer.
3. Write explanationId in concise, natural Bahasa Indonesia (explain why it means that without lecturing).
4. Write exampleEn as a fresh, short English example sentence.
5. Do NOT repeat concepts or phrasing listed in excluded references.
6. Return ONLY valid JSON matching the requested schema.`;

    const prompt = `Question Generation Blueprint:
- Competency: ${compId} — ${meta.nameEn} (${meta.objectiveId})
- Internal Difficulty: ${diff}/5 (${diffMeta.name}: ${diffMeta.descriptionId})
- Target Concepts: ${(blueprint.conceptIds ?? []).join(', ')}
- Allowed Question Types: ${(blueprint.questionTypes ?? ['contextual_vocabulary']).join(', ')}
- Context Categories: ${(blueprint.contextCategories ?? ['work', 'daily', 'education']).join(', ')}
- Excluded question count: ${blueprint.excludedQuestionIds?.length ?? 0}
- Reason: ${blueprint.reason || 'Dynamic low-watermark replenishment'}
${body.minimizedLearnerSummary ? `- Anonymized learner focus: ${body.minimizedLearnerSummary.slice(0, 240)}` : ''}`;

    const provider: AIProviderId = body.provider || 'custom_openai';
    const resolvedModel =
      provider === 'gemini'
        ? String(resolveGeminiModelForTask(body.model, 'medium'))
        : body.model === 'auto'
          ? ''
          : body.model || '';
    const userApiKeyHeader = req.headers.get('x-rhetora-api-key')?.trim() || undefined;
    const poolStrategy: PoolRoutingStrategy =
      body.poolStrategy === 'round_robin' ? 'round_robin' : 'priority';

    const aiRes = await invokeAIProvider({
      provider,
      model: resolvedModel,
      fallbackModels: body.fallbackModels,
      taskWeight: 'medium',
      allowModelFallback: true,
      customBaseUrl: body.customBaseUrl,
      overrideApiKeys: userApiKeyHeader,
      poolStrategy,
      systemInstruction,
      prompt,
      jsonSchema: MAT_GEN_SCHEMA,
      timeoutMs: 45_000,
    });

    const parsed = JSON.parse(extractJsonFromText(aiRes.text)) as {
      questions?: Array<Record<string, unknown>>;
    };
    const rawList = Array.isArray(parsed.questions) ? parsed.questions : [];
    const nowIso = new Date().toISOString();
    const stamp = Date.now();

    const candidates: MatQuestionItem[] = rawList.map((raw, idx) => {
      const options = Array.isArray(raw.options)
        ? raw.options.map((o: unknown, oi: number) => {
            const obj = o as Record<string, unknown>;
            return {
              id: String(obj.id || ['A', 'B', 'C', 'D'][oi] || 'A').toUpperCase(),
              text: String(obj.text ?? '').trim(),
            };
          })
        : [];
      const promptText = String(raw.prompt ?? '').trim();
      const targetExpr = raw.targetExpression ? String(raw.targetExpression).trim() : undefined;
      const correctAns = String(raw.correctAnswer ?? 'A').trim().toUpperCase();

      return {
        questionId: `mat-ai-${compId.toLowerCase()}-${stamp}-${idx + 1}`,
        conceptIds: [String(raw.conceptId || blueprint.conceptIds[0] || `${compId.toLowerCase()}.gen`)],
        competencyId: compId,
        difficultyLevel: diff,
        questionType: String(raw.questionType || blueprint.questionTypes[0] || 'contextual_vocabulary') as MatQuestionType,
        contextCategory: String(raw.contextCategory || 'daily').trim(),
        prompt: promptText,
        targetExpression: targetExpr,
        options,
        correctAnswer: correctAns,
        explanationId: String(raw.explanationId ?? '').trim(),
        exampleEn: String(raw.exampleEn ?? '').trim(),
        semanticFingerprint: computeSemanticFingerprint({
          competencyId: compId,
          prompt: promptText,
          targetExpression: targetExpr,
          correctAnswer: correctAns,
        }),
        sourceType: 'ai_generated',
        lifecycleStatus: 'generated',
        validationStatus: 'pending',
        createdAt: nowIso,
      };
    });

    // Build synthetic exclusion stubs for fingerprint check without exposing full user pool
    const fingerprintStubs: MatQuestionItem[] = (body.existingFingerprints ?? [])
      .slice(-120)
      .map((fp, i) => ({
        questionId: `ext-fp-${i}`,
        conceptIds: ['existing'],
        competencyId: compId,
        difficultyLevel: diff,
        questionType: 'contextual_vocabulary',
        contextCategory: 'existing',
        prompt: '',
        correctAnswer: 'A',
        explanationId: '',
        exampleEn: '',
        semanticFingerprint: fp,
        sourceType: 'curated_seed',
        lifecycleStatus: 'available',
        validationStatus: 'approved',
        createdAt: nowIso,
      }));

    const batch = validateMatBatch(candidates, fingerprintStubs);
    let approved = batch.approved;
    const rejected = batch.rejected;

    // Optional AI Reviewer pass (supporting evidence only)
    if (body.runAiReview && approved.length > 0) {
      try {
        const reviewRes = await invokeAIProvider({
          provider,
          model: resolvedModel,
          fallbackModels: body.fallbackModels,
          taskWeight: 'light',
          allowModelFallback: true,
          customBaseUrl: body.customBaseUrl,
          overrideApiKeys: userApiKeyHeader,
          poolStrategy,
          systemInstruction:
            'You are a strict English question auditor. Flag any item with ambiguous meaning, multiple defensible answers, literal errors, or awkward wording. Return ONLY JSON.',
          prompt: JSON.stringify(
            approved.map((q) => ({
              questionId: q.questionId,
              prompt: q.prompt,
              options: q.options,
              correctAnswer: q.correctAnswer,
            }))
          ),
          jsonSchema: MAT_REVIEW_SCHEMA,
          timeoutMs: 25_000,
        });
        const reviewJson = JSON.parse(extractJsonFromText(reviewRes.text)) as {
          flagged?: Array<{ questionId: string; reason: string }>;
        };
        const flagMap = new Map((reviewJson.flagged ?? []).map((f) => [f.questionId, f.reason]));
        const kept: MatQuestionItem[] = [];
        for (const q of approved) {
          const reason = flagMap.get(q.questionId);
          if (reason) {
            rejected.push({
              ...q,
              validationStatus: 'rejected',
              lifecycleStatus: 'quarantined',
              validationIssues: [`Tinjauan AI: ${reason}`],
              aiReviewNote: reason,
            });
          } else {
            kept.push({ ...q, aiReviewNote: 'Lulus tinjauan kualitas.' });
          }
        }
        approved = kept;
      } catch {
        // Non-fatal: deterministic validation already ran.
      }
    }

    const inputTokens = estimateTokens(systemInstruction + prompt);
    const outputTokens = estimateTokens(aiRes.text);
    const record: MatGenerationRecord = {
      generationId: `mat-gen-${stamp}`,
      providerId: aiRes.provider,
      modelUsed: aiRes.model,
      slotUsed: aiRes.slotUsed,
      blueprint,
      candidateCount: candidates.length,
      approvedCount: approved.length,
      rejectedCount: rejected.length,
      duplicateCount: batch.duplicates.length,
      estimatedInputTokens: inputTokens,
      estimatedOutputTokens: outputTokens,
      estimatedCostUsd: Number(((inputTokens * 0.0001 + outputTokens * 0.0004) / 1000).toFixed(6)),
      latencyMs: Date.now() - started,
      generationStatus:
        approved.length > 0 ? (rejected.length > 0 ? 'partial' : 'completed') : 'failed',
      createdAt: nowIso,
    };

    return NextResponse.json({
      approved,
      rejected,
      duplicates: batch.duplicates,
      record,
      attemptsTrace: aiRes.attemptsTrace ?? [],
    });
  } catch (err) {
    if (err instanceof AIGatewayError) {
      return NextResponse.json(
        {
          code: err.payload.code,
          message: err.payload.message,
          attemptsTrace: err.payload.attemptsTrace ?? [],
        },
        { status: err.payload.status }
      );
    }
    return NextResponse.json(
      {
        code: 'UPSTREAM_ERROR',
        message: 'Gagal membuat soal matrikulasi baru. Soal kurasi tetap aman digunakan.',
      },
      { status: 500 }
    );
  }
}
