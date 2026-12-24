import { computeSemanticFingerprint } from '../validation';
import type {
  CompetencyId,
  ContextFamily,
  MatDifficultyLevel,
  MatErrorCategory,
  MatQuestionItem,
  MatQuestionType,
} from '../types';

export interface SeedDraft {
  id: string;
  concept: string;
  subskill: string;
  diff: MatDifficultyLevel;
  type: MatQuestionType;
  ctx: string;
  family: ContextFamily;
  domain: string;
  tags?: string[];
  stimulus?: string;
  expr?: string;
  prompt: string;
  opts?: [string, string, string, string];
  ans: string; // 'A'|'B'|'C'|'D' for MCQ, exact text for free-text completion
  acc?: string[];
  notes?: Partial<Record<'A' | 'B' | 'C' | 'D', string>>;
  exp: string;
  ex: string;
  errCat: MatErrorCategory;
  sec?: number;
  hint?: string;
  ref?: string;
}

const SEED_DATE = '2026-01-01T00:00:00.000Z';
const LETTERS = ['A', 'B', 'C', 'D'] as const;

function hashOffset(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 4;
}

export function buildSeedQuestions(comp: CompetencyId, drafts: SeedDraft[]): MatQuestionItem[] {
  return drafts.map((d) => {
    let options: { id: string; text: string }[] | undefined;
    let correctAnswer = d.ans;
    let distractorNotesId: Record<string, string> | undefined = d.notes as
      | Record<string, string>
      | undefined;

    if (d.opts && (d.ans === 'A' || d.ans === 'B' || d.ans === 'C' || d.ans === 'D')) {
      const shift = hashOffset(d.id);
      const ansIdx = LETTERS.indexOf(d.ans);
      const rotatedTexts = d.opts.map((_, idx) => d.opts![(idx - shift + 4) % 4]);
      options = rotatedTexts.map((text, idx) => ({ id: LETTERS[idx], text }));
      correctAnswer = LETTERS[(ansIdx + shift) % 4];
      if (d.notes) {
        const remapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(d.notes)) {
          const oldIdx = LETTERS.indexOf(k as (typeof LETTERS)[number]);
          if (oldIdx >= 0 && v) {
            remapped[LETTERS[(oldIdx + shift) % 4]] = v;
          }
        }
        distractorNotesId = remapped;
      }
    } else if (d.opts) {
      options = d.opts.map((text, idx) => ({ id: LETTERS[idx], text }));
    }

    const estimatedSeconds =
      d.sec ?? (d.diff <= 2 ? 20 : d.diff === 3 ? 28 : d.diff === 4 ? 35 : 42);

    return {
      questionId: d.id,
      conceptIds: [d.concept],
      competencyId: comp,
      subskill: d.subskill,
      difficultyLevel: d.diff,
      questionType: d.type,
      contextCategory: d.ctx,
      contextFamily: d.family,
      primaryDomain: d.domain,
      secondaryTags: d.tags,
      stimulus: d.stimulus,
      prompt: d.prompt,
      targetExpression: d.expr,
      options,
      correctAnswer,
      acceptedAnswers: d.acc,
      distractorNotesId,
      explanationId: d.exp,
      exampleEn: d.ex,
      testedConcept: d.concept,
      commonErrorCategory: d.errCat,
      estimatedSeconds,
      hintId: d.hint,
      factualReference: d.ref,
      semanticFingerprint: computeSemanticFingerprint({
        competencyId: comp,
        stimulus: d.stimulus,
        prompt: d.prompt,
        targetExpression: d.expr,
        correctAnswer,
      }),
      sourceType: 'curated_seed',
      lifecycleStatus: 'available',
      validationStatus: 'approved',
      createdAt: SEED_DATE,
    };
  });
}
