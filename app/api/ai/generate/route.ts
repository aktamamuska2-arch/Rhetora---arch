import { NextRequest, NextResponse } from 'next/server';
import { AIGatewayError, type GenerateApiRequest, type QualityReviewResult } from '@/lib/ai/types';
import { extractJsonFromText, invokeAIProvider } from '@/lib/ai/gateway';
import { resolveGeminiModelForTask } from '@/lib/ai/gemini-pool';
import { AI_REVIEW_SCHEMA, GENERATED_CONTENT_SCHEMA } from '@/lib/ai/schemas';
import { getChapterById, getDomainById } from '@/lib/rhetora/curriculum';
import { countWords } from '@/lib/rhetora/evaluation';
import { validateQuestionBatch } from '@/lib/rhetora/validation';
import type { ExerciseType, Passage, Question } from '@/lib/rhetora/types';

function normalizeQuestion(
  raw: Record<string, unknown>,
  idx: number,
  passageId: string,
  chapterId: string,
  difficulty: Question['difficulty'],
  cefrTarget: Question['cefrTarget']
): Question {
  const type = String(raw.type ?? 'multiple_choice') as ExerciseType;
  const base = {
    id: `${passageId}-q${String(idx + 1).padStart(2, '0')}`,
    passageId,
    chapterId,
    skillId: String(raw.skillId ?? 'comprehension.main_idea'),
    skillLabel: String(raw.skillLabel ?? 'Pemahaman Akademik'),
    difficulty,
    cefrTarget,
    prompt: String(raw.prompt ?? ''),
    explanationId: String(raw.explanationId ?? ''),
    hintId: String(raw.hintId ?? ''),
    evidenceParagraph: String(raw.evidenceParagraph ?? 'A').toUpperCase(),
    evidenceQuote: String(raw.evidenceQuote ?? ''),
    sourceType: 'ai_generated' as const,
    validationStatus: 'pending' as const,
    validationIssues: [] as string[],
  };

  if (type === 'multiple_choice' || type === 'vocabulary_in_context') {
    const opts = Array.isArray(raw.options)
      ? raw.options.map((o: unknown) => {
          const obj = o as Record<string, unknown>;
          return { id: String(obj.id ?? '').toUpperCase(), text: String(obj.text ?? '') };
        })
      : [];
    return {
      ...base,
      type,
      options: opts,
      correctAnswer: String(raw.correctAnswer ?? 'A').toUpperCase(),
      targetWord: raw.targetWord ? String(raw.targetWord) : undefined,
    };
  }

  if (type === 'true_false_not_given') {
    return {
      ...base,
      type,
      correctAnswer: String(raw.correctAnswer ?? 'NOT GIVEN').toUpperCase() as
        | 'TRUE'
        | 'FALSE'
        | 'NOT GIVEN',
    };
  }

  if (type === 'matching_headings') {
    let parsedAnswer: Record<string, string> = {};
    if (typeof raw.correctAnswer === 'string') {
      try {
        parsedAnswer = JSON.parse(raw.correctAnswer) as Record<string, string>;
      } catch {
        parsedAnswer = {};
      }
    } else if (typeof raw.correctAnswer === 'object' && raw.correctAnswer !== null) {
      parsedAnswer = raw.correctAnswer as Record<string, string>;
    }
    const pool = Array.isArray(raw.headingPool)
      ? raw.headingPool.map((h: unknown) => {
          const obj = h as Record<string, unknown>;
          return { id: String(obj.id ?? ''), text: String(obj.text ?? '') };
        })
      : [];
    const targetParagraphs = Array.isArray(raw.targetParagraphs)
      ? raw.targetParagraphs.map((t) => String(t).toUpperCase())
      : Object.keys(parsedAnswer).map((k) => k.toUpperCase());

    return {
      ...base,
      type,
      headingPool: pool,
      targetParagraphs,
      correctAnswer: parsedAnswer,
    };
  }

  if (type === 'evidence_identification') {
    return {
      ...base,
      type,
      correctAnswer: String(raw.correctAnswer ?? base.evidenceParagraph).toUpperCase(),
    };
  }

  // sentence_completion | summary_completion | short_answer
  return {
    ...base,
    type:
      type === 'sentence_completion' || type === 'summary_completion' || type === 'short_answer'
        ? type
        : 'short_answer',
    wordLimit: Math.min(6, Math.max(1, Number(raw.wordLimit ?? 2))),
    contextText: raw.contextText ? String(raw.contextText) : undefined,
    acceptableAnswers: Array.isArray(raw.acceptableAnswers)
      ? raw.acceptableAnswers.map((a) => String(a))
      : [],
    correctAnswer: String(raw.correctAnswer ?? ''),
  };
}

export async function POST(req: NextRequest) {
  const started = Date.now();
  try {
    const body = (await req.json()) as GenerateApiRequest;
    const { params } = body;

    if (!params) {
      return NextResponse.json({ message: 'Parameter generasi tidak lengkap.' }, { status: 400 });
    }

    const chapter = getChapterById(params.chapterId);
    const domain = getDomainById(params.domainId);
    const questionCount = Math.min(15, Math.max(3, Number(params.questionCount || 6)));
    const passageWordCount = Math.min(750, Math.max(240, Number(params.passageWordCount || 380)));
    const allowedTypes =
      params.questionTypes && params.questionTypes.length > 0
        ? params.questionTypes
        : (['multiple_choice', 'true_false_not_given', 'sentence_completion'] as ExerciseType[]);

    const systemInstruction = `You are Rhetora's academic IELTS-style Reading content generator.
Generate ONE original, authentic academic English reading passage (do NOT copy copyrighted IELTS texts or invent fake citations/academic journals) and EXACTLY ${questionCount} rigorous reading questions grounded strictly in the passage.
Rules:
1. Paragraphs must be labeled sequentially A, B, C, D (or E if longer), totaling ~${passageWordCount} words.
2. Every question MUST include "evidenceParagraph" (single letter) and "evidenceQuote" copied VERBATIM character-for-character from that paragraph.
3. For True / False / Not Given: TRUE requires explicit support, FALSE requires explicit contradiction, NOT GIVEN means insufficient information.
4. For multiple_choice and vocabulary_in_context: provide exactly 4 plausible options (A, B, C, D) with one unambiguous answer.
5. For sentence_completion and summary_completion: contextText MUST include the blank marker "____", and correctAnswer must be <= wordLimit.
6. For matching_headings: correctAnswer MUST be a JSON string like "{\\"A\\":\\"ii\\",\\"B\\":\\"i\\"}" matching headingPool ids.
7. Write explanationId and hintId in clear, natural Bahasa Indonesia. Keep passage, prompts, options, and answers in English.
8. Return ONLY valid JSON matching the requested schema.`;

    const prompt = `Curriculum specification:
- Chapter: ${chapter ? `Chapter ${chapter.number}: ${chapter.title}` : params.chapterId}
- Skill focus: ${params.skillFocus || (chapter ? chapter.skillIds.join(', ') : 'reading comprehension')}
- Academic Domain: ${domain.nameEn} (subtopics: ${domain.subtopics.slice(0, 4).join(', ')})
- CEFR Target: ${params.cefrTarget}
- Difficulty: ${params.difficulty}/5
- Question Count: ${questionCount}
- Allowed Question Types (distribute across these): ${allowedTypes.join(', ')}
- Target Passage Length: ~${passageWordCount} words (4 paragraphs A-D, or 5 paragraphs A-E if >= 480 words)
${params.customInstructions ? `- Additional user instructions: ${params.customInstructions}` : ''}`;

    const genProvider = body.provider || 'custom_openai';
    const resolvedGenModel =
      genProvider === 'gemini'
        ? String(
            resolveGeminiModelForTask(body.model, 'medium', {
              difficulty: params.difficulty,
              cefrTarget: params.cefrTarget,
              questionCount,
              passageWordCount,
            })
          )
        : body.model === 'auto'
          ? ''
          : body.model || '';

    const userApiKeyHeader = req.headers.get('x-rhetora-api-key')?.trim() || undefined;
    const poolStrategy = body.poolStrategy === 'round_robin' ? 'round_robin' : 'priority';
    const aiRes = await invokeAIProvider({
      provider: genProvider,
      model: resolvedGenModel,
      fallbackModels: body.fallbackModels,
      taskWeight: resolvedGenModel === 'gemini-4-hydrogen' ? 'heavy' : 'medium',
      allowModelFallback: true,
      customBaseUrl: body.customBaseUrl,
      overrideApiKeys: userApiKeyHeader,
      poolStrategy,
      systemInstruction,
      prompt,
      jsonSchema: GENERATED_CONTENT_SCHEMA,
      timeoutMs: 60_000,
    });

    const jsonText = extractJsonFromText(aiRes.text);
    const parsed = JSON.parse(jsonText) as {
      passage?: {
        title?: string;
        subtitle?: string;
        subtopic?: string;
        paragraphs?: Array<{ label: string; text: string }>;
      };
      questions?: Array<Record<string, unknown>>;
    };

    if (!parsed.passage?.paragraphs?.length || !Array.isArray(parsed.questions)) {
      throw new AIGatewayError({
        code: 'INVALID_OUTPUT',
        provider: aiRes.provider,
        status: 502,
        message: 'Output terstruktur AI tidak memuat passage atau daftar soal yang valid.',
      });
    }

    const passageId = `gen-${Date.now()}`;
    const paragraphs = parsed.passage.paragraphs.map((p, i) => ({
      label: String(p.label || String.fromCharCode(65 + i)).toUpperCase(),
      text: String(p.text || '').trim(),
    }));
    const wordCount = paragraphs.reduce((sum, p) => sum + countWords(p.text), 0);

    const passage: Passage = {
      id: passageId,
      title: String(parsed.passage.title || `${domain.nameEn} Practice Passage`),
      subtitle: String(parsed.passage.subtitle || `${domain.nameEn} · AI Practice`),
      domainId: params.domainId,
      subtopic: String(parsed.passage.subtopic || domain.subtopics[0]),
      cefrTarget: params.cefrTarget,
      difficulty: params.difficulty,
      wordCount,
      estimatedMinutes: Math.max(4, Math.ceil(wordCount / 110)),
      paragraphs,
      sourceType: 'ai_generated',
      createdAt: new Date().toISOString(),
      validationStatus: 'approved',
    };

    const normalizedQuestions = parsed.questions.map((raw, idx) =>
      normalizeQuestion(raw, idx, passageId, params.chapterId, params.difficulty, params.cefrTarget)
    );

    const batch = validateQuestionBatch(passage, normalizedQuestions);
    let approvedQuestions = batch.approved;
    const rejectedQuestions = batch.rejected;
    passage.validationStatus = batch.passageValidation.valid ? 'approved' : 'rejected';

    let reviewRan = false;
    let reviewSummary: string | undefined;
    let validatorModelUsed: string | undefined;
    let validatorSlotUsed: number | undefined;
    let totalFailovers = aiRes.failovers ?? 0;

    if (params.runAiReview && approvedQuestions.length > 0 && batch.passageValidation.valid) {
      try {
        const valProvider = body.validatorProvider || body.provider || 'custom_openai';
        const resolvedValModel =
          valProvider === 'gemini'
            ? String(
                resolveGeminiModelForTask(
                  body.validatorModel || 'gemini-3.5-flash-lite',
                  'light'
                )
              )
            : body.validatorModel === 'auto'
              ? ''
              : body.validatorModel || '';

        const reviewRes = await invokeAIProvider({
          provider: valProvider,
          model: resolvedValModel,
          fallbackModels: body.validatorFallbackModels ?? body.fallbackModels,
          taskWeight: 'light',
          allowModelFallback: true,
          customBaseUrl: body.customBaseUrl,
          overrideApiKeys: valProvider === genProvider ? userApiKeyHeader : undefined,
          poolStrategy,
          systemInstruction:
            'You are an independent IELTS Reading quality auditor. Flag any question that is ambiguous, unsupported by the passage, confuses FALSE with NOT GIVEN, or has multiple correct options. Respond briefly in Bahasa Indonesia for summary and reasons. Return ONLY JSON.',
          prompt: `PASSAGE:\n${paragraphs
            .map((p) => `[${p.label}] ${p.text}`)
            .join('\n\n')}\n\nQUESTIONS TO AUDIT:\n${JSON.stringify(
            approvedQuestions.map((q) => ({
              id: q.id,
              type: q.type,
              prompt: q.prompt,
              correctAnswer: q.correctAnswer,
              evidenceParagraph: q.evidenceParagraph,
              evidenceQuote: q.evidenceQuote,
              options: 'options' in q ? q.options : undefined,
            }))
          )}`,
          jsonSchema: AI_REVIEW_SCHEMA,
          timeoutMs: 30_000,
        });

        validatorModelUsed = reviewRes.model;
        validatorSlotUsed = reviewRes.slotUsed;
        totalFailovers += reviewRes.failovers ?? 0;

        const parsedReview = JSON.parse(
          extractJsonFromText(reviewRes.text)
        ) as QualityReviewResult;
        reviewRan = true;
        reviewSummary = parsedReview.summary;

        const flaggedMap = new Map(
          (parsedReview.flaggedIds ?? []).map((f) => [f.id, f.reason])
        );
        const kept: Question[] = [];
        for (const q of approvedQuestions) {
          const reason = flaggedMap.get(q.id);
          if (reason) {
            rejectedQuestions.push({
              ...q,
              validationStatus: 'rejected',
              validationIssues: [`Tinjauan AI: ${reason}`],
              aiReviewNote: reason,
            });
          } else {
            kept.push({ ...q, aiReviewNote: 'Lulus tinjauan kualitas AI.' });
          }
        }
        approvedQuestions = kept;
      } catch (reviewErr) {
        reviewSummary =
          reviewErr instanceof Error
            ? `Tinjauan AI dilewati: ${reviewErr.message}`
            : 'Tinjauan AI dilewati karena kendala koneksi.';
      }
    }

    return NextResponse.json({
      passage,
      approvedQuestions,
      rejectedQuestions,
      passageIssues: batch.passageValidation.issues,
      providerUsed: aiRes.provider,
      modelUsed: aiRes.model,
      slotUsed: aiRes.slotUsed,
      poolSize: aiRes.poolSize,
      failovers: totalFailovers,
      attemptsTrace: aiRes.attemptsTrace ?? [],
      modelFallbackUsed: aiRes.modelFallbackUsed ?? false,
      validatorModelUsed,
      validatorSlotUsed,
      reviewRan,
      reviewSummary,
      durationMs: Date.now() - started,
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
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        {
          code: 'INVALID_OUTPUT',
          message: 'AI menghasilkan JSON yang tidak dapat diparsing. Coba ulangi generasi.',
        },
        { status: 502 }
      );
    }
    return NextResponse.json(
      { code: 'UPSTREAM_ERROR', message: 'Terjadi kesalahan saat menghasilkan soal.' },
      { status: 500 }
    );
  }
}
