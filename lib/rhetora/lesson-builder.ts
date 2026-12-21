import type {
  AttemptRecord,
  ExerciseType,
  LessonType,
  Passage,
  Question,
} from './types';
import { EXERCISE_TYPE_LABELS } from './curriculum';
import { buildGroupedLessonSession } from '@/lib/learning/orchestrator';
import type { OrderedQuestionGroup, RetentionScheduleItem } from '@/lib/learning/types';

export interface BuiltLesson {
  stage: 1 | 2 | 3 | 4;
  chapterId: string;
  lessonType: LessonType;
  passageById: Record<string, Passage>;
  questions: Question[];
  groups: OrderedQuestionGroup[];
  allowHints: boolean;
  xpBonus: number;
}

/**
 * Builds a deterministic, strictly grouped session ordered by:
 * Stage -> Chapter -> Competency -> Question Group -> Ordered Questions.
 * Never shuffles Question Groups or inner questions.
 */
export function buildLessonSession(
  chapterId: string,
  lessonType: LessonType,
  passages: Passage[],
  questions: Question[],
  preferredPassageId?: string,
  options?: {
    attempts?: AttemptRecord[];
    retentionSchedule?: RetentionScheduleItem[];
    learnerId?: string;
    preferredGroupId?: string;
  }
): BuiltLesson {
  const session = buildGroupedLessonSession({
    chapterId,
    lessonType,
    passages,
    questions,
    attempts: options?.attempts,
    retentionSchedule: options?.retentionSchedule,
    learnerId: options?.learnerId,
    preferredPassageId,
    preferredGroupId: options?.preferredGroupId,
  });

  return {
    stage: session.stage,
    chapterId: session.chapterId,
    lessonType: session.lessonType,
    passageById: session.passageById,
    questions: session.questions,
    groups: session.groups,
    allowHints: session.allowHints,
    xpBonus: session.xpBonus,
  };
}

export interface TimedMockQuestionGroup {
  id: string;
  passageId: string;
  passageTitle: string;
  sectionLabel: string;
  exerciseType: ExerciseType;
  exerciseTypeLabel: string;
  questions: Question[];
}

export interface TimedMockPack {
  title: string;
  timeLimitSeconds: number;
  passages: Passage[];
  questions: Question[];
  questionGroups: TimedMockQuestionGroup[];
  isFullExamLength: boolean;
}

/**
 * Builds a 3-passage IELTS-style timed simulation from distinct academic domains,
 * keeping each passage's questions organized into labeled deterministic Question Groups.
 */
export function buildTimedMockPack(
  passages: Passage[],
  questions: Question[],
  selectionSeed = 0
): TimedMockPack {
  const approvedPassages = passages.filter((p) => p.validationStatus === 'approved');
  const approvedQuestions = questions.filter((q) => q.validationStatus === 'approved');

  const usedDomains = new Set<string>();
  const chosenPassages: Passage[] = [];

  for (let i = 0; i < approvedPassages.length && chosenPassages.length < 3; i += 1) {
    const idx = (i + selectionSeed * 3) % approvedPassages.length;
    const candidate = approvedPassages[idx];
    if (usedDomains.has(candidate.domainId)) continue;
    const count = approvedQuestions.filter((q) => q.passageId === candidate.id).length;
    if (count < 6) continue;
    usedDomains.add(candidate.domainId);
    chosenPassages.push(candidate);
  }

  const questionGroups: TimedMockQuestionGroup[] = [];
  const chosenQuestions: Question[] = [];

  chosenPassages.forEach((passage, pIdx) => {
    const pQuestions = approvedQuestions
      .filter((q) => q.passageId === passage.id)
      .sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id));

    const typeBuckets = new Map<ExerciseType, Question[]>();
    for (const q of pQuestions) {
      const list = typeBuckets.get(q.type) ?? [];
      list.push(q);
      typeBuckets.set(q.type, list);
    }

    let gIdx = 0;
    for (const [exerciseType, groupQs] of typeBuckets.entries()) {
      gIdx += 1;
      const orderedGroupQs = [...groupQs].sort((a, b) => a.id.localeCompare(b.id));
      const letter = String.fromCharCode(64 + gIdx);
      questionGroups.push({
        id: `${passage.id}-sec-${gIdx}-${exerciseType}`,
        passageId: passage.id,
        passageTitle: passage.title,
        sectionLabel: `Passage ${pIdx + 1} · Bagian ${letter}`,
        exerciseType,
        exerciseTypeLabel: EXERCISE_TYPE_LABELS[exerciseType] ?? exerciseType,
        questions: orderedGroupQs,
      });
      chosenQuestions.push(...orderedGroupQs);
    }
  });

  // Target 40 minutes for 30 items or 60 minutes for 40+ items.
  const isFullExamLength = chosenQuestions.length >= 40;
  const timeLimitSeconds = isFullExamLength
    ? 60 * 60
    : Math.max(25, Math.round(chosenQuestions.length * 1.5)) * 60;

  return {
    title: `Simulasi IELTS-Style #${selectionSeed + 1}`,
    timeLimitSeconds,
    passages: chosenPassages,
    questions: chosenQuestions,
    questionGroups,
    isFullExamLength,
  };
}
