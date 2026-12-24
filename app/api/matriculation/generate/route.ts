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
  ContextFamily,
  MatErrorCategory,
  MatGenerationRecord,
  MatQuestionItem,
  MatQuestionType,
  QuestionGenerationBlueprint,
} from '@/lib/matriculation/types';
import type { AIProviderId } from '@/lib/rhetora/types';
import type { PoolRoutingStrategy } from '@/lib/ai/tiers';

const VALID_FAMILIES = new Set<ContextFamily>([
  'natural_sciences',
  'tech_engineering_math',
  'social_humanities',
  'law_gov_econ_biz',
  'everyday_work_edu',
]);

const MAT_GEN_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          conceptId: { type: 'string' },
          subskill: { type: 'string' },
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
              'error_identification',
              'paraphrase_selection',
              'reference_tracking',
              'transition_choice',
              'main_idea_heading',
              'evidence_locating',
              'best_response',
              'sentence_ordering',
            ],
          },
          contextCategory: { type: 'string' },
          contextFamily: {
            type: 'string',
            enum: [
              'natural_sciences',
              'tech_engineering_math',
              'social_humanities',
              'law_gov_econ_biz',
              'everyday_work_edu',
            ],
          },
          primaryDomain: { type: 'string' },
          stimulus: {
            type: 'string',
            description: 'Optional short 1-4 sentence context or dialogue (<= 95 words).',
          },
          targetExpression: { type: 'string' },
          prompt: { type: 'string', description: 'Short natural English question (<= 28 words).' },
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
          distractorNotesId: {
            type: 'object',
            description: 'Brief Indonesian notes explaining why each wrong option ID fails.',
          },
          explanationId: {
            type: 'string',
            description: 'Concise Bahasa Indonesia explanation of intended meaning.',
          },
          exampleEn: { type: 'string', description: 'Fresh short English example sentence.' },
          hintId: { type: 'string', description: 'Optional brief Indonesian clue.' },
        },
        required: [
          'conceptId',
          'subskill',
          'questionType',
          'contextCategory',
          'primaryDomain',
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
    const batchSize = Math.min(
      12,
      Math.max(3, Number(blueprint.batchSize || DEFAULT_MATRICULATION_CONFIG.replenishmentBatchSize))
    );

    const systemInstruction = `You are Rhetora's Matriculation Question Generator (infrastructure only; Rhetora Core controls progression and mastery).
Generate EXACTLY ${batchSize} SHORT interdisciplinary English micro-exercises for competency ${compId} (${meta.nameEn}).
Mandatory rules:
1. Keep every item solvable in 15-45 seconds: optional stimulus <= 95 words, clear English prompt <= ${blueprint.maxPromptWords || 28} words.
2. Cover diverse domains (natural sciences, tech/math, humanities, economics/law, everyday work/campus).
3. Provide exactly 4 plausible distinct options (A, B, C, D) with ONE unambiguous correct answer.
4. Write explanationId and distractorNotesId (for all 3 wrong options) in concise, natural Bahasa Indonesia.
5. Write exampleEn as a fresh, short English example sentence.
6. Do NOT repeat concepts or phrasing listed in excluded references.
7. Return ONLY valid JSON matching the requested schema.`;

    const prompt = `Question Generation Blueprint:
- Competency: ${compId} — ${meta.nameEn} (${meta.objectiveId})
- Internal Difficulty: ${diff}/5 (${diffMeta.name}: ${diffMeta.descriptionId})
- Target Concepts: ${(blueprint.conceptIds ?? []).join(', ')}
- Allowed Question Types: ${(blueprint.questionTypes ?? ['contextual_vocabulary']).join(', ')}
- Context Categories: ${(blueprint.contextCategories ?? ['work', 'science', 'social', 'law', 'education']).join(', ')}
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
      const stimulusText = raw.stimulus ? String(raw.stimulus).trim() : undefined;
      const targetExpr = raw.targetExpression ? String(raw.targetExpression).trim() : undefined;
      const correctAns = String(raw.correctAnswer ?? 'A').trim().toUpperCase();
      const rawFamily = String(raw.contextFamily ?? '') as ContextFamily;
      const contextFamily: ContextFamily = VALID_FAMILIES.has(rawFamily)
        ? rawFamily
        : 'everyday_work_edu';
      const conceptId = String(
        raw.conceptId || blueprint.conceptIds[0] || `${compId.toLowerCase()}.gen`
      ).trim();

      return {
        questionId: `mat-ai-${compId.toLowerCase()}-${stamp}-${idx + 1}`,
        conceptIds: [conceptId],
        competencyId: compId,
        subskill: String(raw.subskill || 'contextual_practice').trim(),
        difficultyLevel: diff,
        questionType: String(
          raw.questionType || blueprint.questionTypes[0] || 'contextual_vocabulary'
        ) as MatQuestionType,
        contextCategory: String(raw.contextCategory || 'daily').trim(),
        contextFamily,
        primaryDomain: String(raw.primaryDomain || 'campus_education').trim(),
        stimulus: stimulusText,
        prompt: promptText,
        targetExpression: targetExpr,
        options,
        correctAnswer: correctAns,
        distractorNotesId:
          raw.distractorNotesId && typeof raw.distractorNotesId === 'object'
            ? (raw.distractorNotesId as Record<string, string>)
            : undefined,
        explanationId: String(raw.explanationId ?? '').trim(),
        exampleEn: String(raw.exampleEn ?? '').trim(),
        testedConcept: conceptId,
        commonErrorCategory: 'context_missed' as MatErrorCategory,
        estimatedSeconds: diff <= 2 ? 20 : diff === 3 ? 28 : diff === 4 ? 35 : 42,
        hintId: raw.hintId ? String(raw.hintId).trim() : undefined,
        semanticFingerprint: computeSemanticFingerprint({
          competencyId: compId,
          stimulus: stimulusText,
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
        subskill: 'existing',
        difficultyLevel: diff,
        questionType: 'contextual_vocabulary',
        contextCategory: 'existing',
        contextFamily: 'everyday_work_edu',
        primaryDomain: 'existing',
        prompt: '',
        correctAnswer: 'A',
        explanationId: '',
        exampleEn: '',
        testedConcept: 'existing',
        commonErrorCategory: 'context_missed',
        estimatedSeconds: 20,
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
              stimulus: q.stimulus,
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
