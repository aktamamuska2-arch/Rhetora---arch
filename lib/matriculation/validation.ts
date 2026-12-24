import { CORE_COMPETENCIES, DEFAULT_MATRICULATION_CONFIG, type MatriculationConfig } from './config';
import type {
  CompetencyId,
  MatDifficultyLevel,
  MatQuestionItem,
  MatQuestionType,
  QuestionLifecycleStatus,
} from './types';

const VALID_COMPETENCIES = new Set<CompetencyId>(CORE_COMPETENCIES);
export const VALID_MAT_QUESTION_TYPES = new Set<MatQuestionType>([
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
]);

const STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'in',
  'on',
  'at',
  'to',
  'of',
  'for',
  'with',
  'is',
  'are',
  'was',
  'were',
  'be',
  'this',
  'that',
  'it',
  'by',
  'as',
  'from',
  'or',
  'and',
  'what',
  'which',
  'best',
  'means',
  'mean',
  'choose',
  'closest',
  'sentence',
  'word',
  'phrase',
]);

export function normalizeMatText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countPromptWords(prompt: string): number {
  const cleaned = prompt.replace(/____+/g, 'blank').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function computeSemanticFingerprint(input: {
  competencyId: CompetencyId;
  stimulus?: string;
  prompt: string;
  targetExpression?: string;
  correctAnswer: string;
}): string {
  const source = [input.targetExpression ?? '', input.stimulus ?? '', input.prompt].join(' ');
  const tokens = normalizeMatText(source)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  const unique = Array.from(new Set(tokens)).sort();
  return `${input.competencyId}:${unique.slice(0, 14).join('|')}`;
}

export function tokenJaccardSimilarity(a: string, b: string): number {
  const tokensA = new Set(
    normalizeMatText(a)
      .split(' ')
      .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
  );
  const tokensB = new Set(
    normalizeMatText(b)
      .split(' ')
      .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
  );
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersect = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersect += 1;
  }
  const union = tokensA.size + tokensB.size - intersect;
  return union === 0 ? 0 : intersect / union;
}

export interface MatValidationResult {
  valid: boolean;
  isDuplicate: boolean;
  duplicateOfId?: string;
  issues: string[];
  checks: {
    schema: boolean;
    linguistic: boolean;
    semantic: boolean;
    answer: boolean;
    duplicate: boolean;
    difficulty: boolean;
    length: boolean;
  };
}

const CONTEXTUAL_TYPES = new Set<MatQuestionType>([
  'contextual_interpretation',
  'meaning_in_context',
  'paraphrase_selection',
  'reference_tracking',
  'transition_choice',
  'main_idea_heading',
  'evidence_locating',
  'best_response',
  'sentence_ordering',
  'error_identification',
]);

export function validateMatQuestion(
  candidate: MatQuestionItem,
  existingPool: MatQuestionItem[] = [],
  config: MatriculationConfig = DEFAULT_MATRICULATION_CONFIG
): MatValidationResult {
  const issues: string[] = [];

  // 1. Schema check
  const schemaOk =
    Boolean(candidate.questionId?.trim()) &&
    VALID_COMPETENCIES.has(candidate.competencyId) &&
    VALID_MAT_QUESTION_TYPES.has(candidate.questionType) &&
    Array.isArray(candidate.conceptIds) &&
    candidate.conceptIds.length > 0 &&
    Boolean(candidate.contextCategory?.trim()) &&
    Boolean(candidate.primaryDomain?.trim()) &&
    Boolean(candidate.subskill?.trim());
  if (!schemaOk) {
    issues.push('Skema dasar soal tidak lengkap (ID, kompetensi, tipe, subskill, konsep, atau domain).');
  }

  // 2. Difficulty check (1..5 internal levels)
  const diffNum = Number(candidate.difficultyLevel);
  const difficultyOk = Number.isInteger(diffNum) && diffNum >= 1 && diffNum <= 5;
  if (!difficultyOk) {
    issues.push('Tingkat kesulitan harus bilangan bulat 1–5.');
  }

  // 3. Length check (short-form micro-exercise rule)
  const wordCount = countPromptWords(candidate.prompt);
  const stimWordCount = candidate.stimulus ? countPromptWords(candidate.stimulus) : 0;
  const maxWords = CONTEXTUAL_TYPES.has(candidate.questionType)
    ? config.maxPromptWordsContextual
    : config.maxPromptWordsOrdinary;
  const lengthOk =
    wordCount >= 3 &&
    wordCount <= maxWords &&
    stimWordCount <= config.maxStimulusWords;
  if (wordCount < 3) {
    issues.push('Prompt terlalu pendek (minimal 3 kata).');
  } else if (wordCount > maxWords) {
    issues.push(`Prompt terlalu panjang (${wordCount} kata; maks ${maxWords} kata).`);
  }
  if (stimWordCount > config.maxStimulusWords) {
    issues.push(`Stimulus terlalu panjang (${stimWordCount} kata; maks ${config.maxStimulusWords} kata).`);
  }

  // 4. Linguistic check (non-empty Indonesian explanation + English example)
  const explanationWords = candidate.explanationId?.trim().split(/\s+/).filter(Boolean).length ?? 0;
  const exampleWords = candidate.exampleEn?.trim().split(/\s+/).filter(Boolean).length ?? 0;
  const linguisticOk =
    explanationWords >= 4 && exampleWords >= 4 && !/lorem ipsum/i.test(candidate.prompt);
  if (!linguisticOk) {
    issues.push('Penjelasan bahasa Indonesia dan contoh kalimat bahasa Inggris wajib memadai.');
  }

  // 5. Answer verification
  let answerOk = Boolean(candidate.correctAnswer?.trim());
  const isCompletion = candidate.questionType === 'sentence_completion';
  if (isCompletion && (!candidate.options || candidate.options.length === 0)) {
    if (!candidate.prompt.includes('____')) {
      answerOk = false;
      issues.push('Soal isian kalimat harus memiliki penanda kosong "____".');
    }
    if (candidate.correctAnswer.trim().split(/\s+/).length > 4) {
      answerOk = false;
      issues.push('Jawaban isian terlalu panjang (maks 4 kata).');
    }
  } else {
    const opts = candidate.options ?? [];
    if (opts.length !== 4) {
      answerOk = false;
      issues.push('Soal pilihan harus memiliki tepat 4 opsi (A–D).');
    } else {
      const ids = opts.map((o) => o.id.toUpperCase());
      const texts = opts.map((o) => normalizeMatText(o.text));
      const hasUniqueTexts = new Set(texts).size === 4;
      const hasEmpty = texts.some((t) => !t);
      const ansMatches = ids.includes(candidate.correctAnswer.toUpperCase());
      if (!hasUniqueTexts || hasEmpty) {
        answerOk = false;
        issues.push('Semua opsi pilihan harus unik dan tidak kosong.');
      }
      if (!ansMatches) {
        answerOk = false;
        issues.push('Kunci jawaban tidak cocok dengan ID opsi yang tersedia.');
      }
    }
  }

  // 6. Basic semantic hygiene
  let semanticOk = true;
  if (candidate.questionType === 'sentence_completion' && candidate.options?.length === 4) {
    const combined = `${candidate.stimulus ?? ''} ${candidate.prompt}`;
    if (!combined.includes('____')) {
      semanticOk = false;
      issues.push('Kalimat rumpang membutuhkan penanda "____".');
    }
  }
  if (/always|never choose/i.test(candidate.explanationId)) {
    semanticOk = false;
    issues.push('Penjelasan mengandung instruksi ambigu.');
  }

  // 7. Duplicate screening (exact ID + exact fingerprint + Jaccard full text similarity)
  let isDuplicate = false;
  let duplicateOfId: string | undefined;
  const candidateFp =
    candidate.semanticFingerprint ||
    computeSemanticFingerprint({
      competencyId: candidate.competencyId,
      stimulus: candidate.stimulus,
      prompt: candidate.prompt,
      targetExpression: candidate.targetExpression,
      correctAnswer: candidate.correctAnswer,
    });
  const candidateBody = [candidate.stimulus ?? '', candidate.prompt].filter(Boolean).join(' ');

  for (const existing of existingPool) {
    if (existing.questionId === candidate.questionId) {
      isDuplicate = true;
      duplicateOfId = existing.questionId;
      issues.push(`Duplikat ID soal: ${existing.questionId}.`);
      break;
    }
    if (existing.lifecycleStatus === 'quarantined') continue;
    if (existing.semanticFingerprint && existing.semanticFingerprint === candidateFp) {
      isDuplicate = true;
      duplicateOfId = existing.questionId;
      issues.push(`Sidik jari semantik sama dengan ${existing.questionId}.`);
      break;
    }
    if (existing.competencyId === candidate.competencyId) {
      const existingBody = [existing.stimulus ?? '', existing.prompt].filter(Boolean).join(' ');
      const sim = tokenJaccardSimilarity(existingBody, candidateBody);
      if (sim >= config.duplicateSimilarityThreshold) {
        isDuplicate = true;
        duplicateOfId = existing.questionId;
        issues.push(`Kemiripan tinggi (${Math.round(sim * 100)}%) dengan ${existing.questionId}.`);
        break;
      }
    }
  }

  const valid =
    schemaOk && linguisticOk && semanticOk && answerOk && !isDuplicate && difficultyOk && lengthOk;

  return {
    valid,
    isDuplicate,
    duplicateOfId,
    issues,
    checks: {
      schema: schemaOk,
      linguistic: linguisticOk,
      semantic: semanticOk,
      answer: answerOk,
      duplicate: !isDuplicate,
      difficulty: difficultyOk,
      length: lengthOk,
    },
  };
}

export function validateMatBatch(
  candidates: MatQuestionItem[],
  existingPool: MatQuestionItem[],
  config: MatriculationConfig = DEFAULT_MATRICULATION_CONFIG
): {
  approved: MatQuestionItem[];
  rejected: MatQuestionItem[];
  duplicates: MatQuestionItem[];
} {
  const approved: MatQuestionItem[] = [];
  const rejected: MatQuestionItem[] = [];
  const duplicates: MatQuestionItem[] = [];
  const seenPool = [...existingPool];

  for (const item of candidates) {
    const normalized: MatQuestionItem = {
      ...item,
      semanticFingerprint:
        item.semanticFingerprint ||
        computeSemanticFingerprint({
          competencyId: item.competencyId,
          stimulus: item.stimulus,
          prompt: item.prompt,
          targetExpression: item.targetExpression,
          correctAnswer: item.correctAnswer,
        }),
    };
    const res = validateMatQuestion(normalized, seenPool, config);
    if (res.valid) {
      const okItem: MatQuestionItem = {
        ...normalized,
        validationStatus: 'approved',
        lifecycleStatus: 'available',
        validationIssues: [],
      };
      approved.push(okItem);
      seenPool.push(okItem);
    } else if (res.isDuplicate) {
      duplicates.push({
        ...normalized,
        validationStatus: 'rejected',
        lifecycleStatus: 'quarantined',
        validationIssues: res.issues,
      });
    } else {
      rejected.push({
        ...normalized,
        validationStatus: 'rejected',
        lifecycleStatus: 'quarantined',
        validationIssues: res.issues,
      });
    }
  }

  return { approved, rejected, duplicates };
}

export const ALLOWED_LIFECYCLE_TRANSITIONS: Record<
  QuestionLifecycleStatus,
  QuestionLifecycleStatus[]
> = {
  generated: ['validated', 'quarantined'],
  validated: ['available', 'quarantined'],
  available: ['delivered', 'retired', 'quarantined'],
  delivered: ['retired', 'quarantined'],
  retired: ['quarantined'],
  quarantined: [],
};

export function transitionQuestionLifecycle(
  question: MatQuestionItem,
  nextStatus: QuestionLifecycleStatus
): MatQuestionItem {
  const allowed = ALLOWED_LIFECYCLE_TRANSITIONS[question.lifecycleStatus];
  if (!allowed.includes(nextStatus)) {
    return question;
  }
  return { ...question, lifecycleStatus: nextStatus };
}

export function isQuestionEligibleForDelivery(question: MatQuestionItem): boolean {
  return question.validationStatus === 'approved' && question.lifecycleStatus === 'available';
}

export function sanitizeDifficulty(raw: unknown): MatDifficultyLevel {
  const n = Math.round(Number(raw));
  if (n <= 1) return 1;
  if (n === 2) return 2;
  if (n === 3) return 3;
  if (n === 4) return 4;
  return 5;
}
