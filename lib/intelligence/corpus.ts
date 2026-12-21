import {
  EXERCISE_TYPE_LABELS,
  getDomainById,
  SKILL_LABELS,
  STAGE_1_CHAPTERS,
} from '@/lib/rhetora/curriculum';
import { ERROR_CATEGORY_LABELS } from '@/lib/rhetora/adaptive';
import type { Passage, Question } from '@/lib/rhetora/types';
import type { IndexableDocument } from './types';

/**
 * Builds the educational resource corpus for semantic indexing.
 * Intentionally excludes user profile data, XP, streaks, and attempt history.
 */
export function buildRhetoraCorpus(
  passages: Passage[],
  questions: Question[],
  options: { includeQuestions?: boolean; maxQuestions?: number } = {}
): IndexableDocument[] {
  const docs: IndexableDocument[] = [];
  const includeQuestions = options.includeQuestions ?? true;

  // 1. Academic reading passages
  for (const p of passages) {
    if (p.validationStatus !== 'approved') continue;
    const dom = getDomainById(p.domainId);
    const fullText = p.paragraphs.map((para) => `[${para.label}] ${para.text}`).join(' ');
    docs.push({
      id: `passage:${p.id}`,
      kind: 'passage',
      title: p.title,
      text: `${p.subtitle}. Domain: ${dom.nameEn} (${dom.nameId}). Subtopic: ${p.subtopic}. CEFR: ${p.cefrTarget}. ${fullText}`,
      metadata: {
        domainId: p.domainId,
        cefrTarget: p.cefrTarget,
        difficulty: p.difficulty,
        passageId: p.id,
        sourceType: p.sourceType,
      },
    });
  }

  // 2. Chapter descriptions & learning objectives
  for (const ch of STAGE_1_CHAPTERS) {
    docs.push({
      id: `chapter:${ch.id}`,
      kind: 'chapter',
      title: `Chapter ${ch.number}: ${ch.title}`,
      text: `${ch.subtitleId}. ${ch.descriptionId}. Objectives: ${ch.objectives.join('; ')}. Skills: ${ch.skillIds.join(', ')}.`,
      metadata: {
        chapterId: ch.id,
        cefrTarget: ch.targetCefr,
        difficulty: ch.estimatedDifficulty,
      },
    });

    ch.objectives.forEach((obj, idx) => {
      docs.push({
        id: `objective:${ch.id}:${idx + 1}`,
        kind: 'objective',
        title: `Objective — Ch. ${ch.number} ${ch.title}`,
        text: obj,
        metadata: {
          chapterId: ch.id,
          cefrTarget: ch.targetCefr,
        },
      });
    });

    ch.discoverCards.forEach((card, idx) => {
      docs.push({
        id: `explanation:${ch.id}:discover:${idx + 1}`,
        kind: 'explanation',
        title: card.title,
        text: `${card.summary} Example: ${card.exampleText} Annotation: ${card.annotation} Tip: ${card.tip}`,
        metadata: {
          chapterId: ch.id,
          cefrTarget: ch.targetCefr,
        },
      });
    });
  }

  // 3. Skill taxonomy descriptions
  for (const [skillId, label] of Object.entries(SKILL_LABELS)) {
    const ch = STAGE_1_CHAPTERS.find((c) => c.skillIds.includes(skillId));
    docs.push({
      id: `skill:${skillId}`,
      kind: 'skill',
      title: `Skill: ${label}`,
      text: `Academic reading skill "${label}" (${skillId}). Related chapter: ${ch ? ch.title : 'Stage I'}. ${ch ? ch.descriptionId : ''}`,
      metadata: {
        skillId,
        chapterId: ch?.id,
        cefrTarget: ch?.targetCefr,
      },
    });
  }

  // 4. Error category descriptions
  for (const [errId, label] of Object.entries(ERROR_CATEGORY_LABELS)) {
    docs.push({
      id: `error_category:${errId}`,
      kind: 'error_category',
      title: `Error Pattern: ${label}`,
      text: `Recurring learner error category (${errId}): ${label}. Use targeted evidence-based reading exercises to resolve this misconception.`,
      metadata: {},
    });
  }

  // 5. Reading questions & explanations (optional cap for fast initial indexing)
  if (includeQuestions) {
    const approved = questions.filter((q) => q.validationStatus === 'approved');
    const slice = options.maxQuestions ? approved.slice(0, options.maxQuestions) : approved;
    for (const q of slice) {
      const passage = passages.find((p) => p.id === q.passageId);
      const optsText =
        'options' in q && Array.isArray(q.options)
          ? q.options.map((o) => `${o.id}: ${o.text}`).join(' | ')
          : '';
      docs.push({
        id: `question:${q.id}`,
        kind: 'question',
        title: `${EXERCISE_TYPE_LABELS[q.type]} — ${q.skillLabel}`,
        text: `${q.prompt} ${optsText} Evidence [${q.evidenceParagraph}]: "${q.evidenceQuote}". Explanation: ${q.explanationId}`,
        metadata: {
          chapterId: q.chapterId,
          domainId: passage?.domainId,
          skillId: q.skillId,
          questionType: q.type,
          cefrTarget: q.cefrTarget,
          difficulty: q.difficulty,
          passageId: q.passageId,
          sourceType: q.sourceType,
        },
      });
    }
  }

  return docs;
}
