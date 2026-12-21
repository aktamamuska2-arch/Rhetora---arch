import type {
  LessonType,
  Passage,
  Question,
} from './types';
import { getChapterById, LESSON_META } from './curriculum';

export interface BuiltLesson {
  chapterId: string;
  lessonType: LessonType;
  passageById: Record<string, Passage>;
  questions: Question[];
  allowHints: boolean;
  xpBonus: number;
}

/**
 * Selects a focused, non-repetitive 6-8 item lesson from the validated Question Bank,
 * prioritizing the chapter's own skills and domains while mixing adjacent skills for drills.
 */
export function buildLessonSession(
  chapterId: string,
  lessonType: LessonType,
  passages: Passage[],
  questions: Question[],
  preferredPassageId?: string
): BuiltLesson {
  const chapter = getChapterById(chapterId);
  const meta = LESSON_META[lessonType];
  const approvedPassages = passages.filter((p) => p.validationStatus === 'approved');
  const approvedQuestions = questions.filter((q) => q.validationStatus === 'approved');

  const passageById: Record<string, Passage> = {};
  for (const p of approvedPassages) {
    passageById[p.id] = p;
  }

  const targetCount = meta.targetItems;
  const chapterQuestions = approvedQuestions.filter((q) => q.chapterId === chapterId);
  const domainPassages = new Set(
    chapter
      ? approvedPassages
          .filter((p) => chapter.domainAffinity.includes(p.domainId))
          .map((p) => p.id)
      : []
  );

  let ordered: Question[] = [];

  if (preferredPassageId && passageById[preferredPassageId]) {
    ordered = approvedQuestions.filter((q) => q.passageId === preferredPassageId);
  } else if (lessonType === 'discover') {
    const primary = chapterQuestions.filter((q) => domainPassages.has(q.passageId));
    const secondary = chapterQuestions.filter((q) => !domainPassages.has(q.passageId));
    const extras = approvedQuestions.filter(
      (q) => q.chapterId !== chapterId && domainPassages.has(q.passageId)
    );
    ordered = [...primary, ...secondary, ...extras];
  } else if (lessonType === 'guided_practice') {
    const preferredTypes = new Set(chapter?.preferredTypes ?? []);
    const matchedType = chapterQuestions.filter((q) => preferredTypes.has(q.type));
    const otherChapter = chapterQuestions.filter((q) => !preferredTypes.has(q.type));
    const domainFill = approvedQuestions.filter(
      (q) => q.chapterId !== chapterId && domainPassages.has(q.passageId)
    );
    ordered = [...matchedType, ...otherChapter, ...domainFill];
  } else if (lessonType === 'mixed_drills') {
    // Interleave chapter questions with varied other Stage I questions for genuine transfer.
    const others = approvedQuestions.filter((q) => q.chapterId !== chapterId);
    const maxLen = Math.max(chapterQuestions.length, others.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (chapterQuestions[i]) ordered.push(chapterQuestions[i]);
      if (others[i]) ordered.push(others[i]);
    }
  } else {
    // mastery_challenge: prioritize difficulty >= 3 and non-affinity passages for new-context transfer.
    const harder = approvedQuestions
      .filter((q) => q.chapterId === chapterId && !domainPassages.has(q.passageId))
      .sort((a, b) => b.difficulty - a.difficulty);
    const harderFallback = approvedQuestions
      .filter((q) => !domainPassages.has(q.passageId) && q.difficulty >= 3)
      .sort((a, b) => b.difficulty - a.difficulty);
    const rest = [...approvedQuestions].sort((a, b) => b.difficulty - a.difficulty);
    ordered = [...harder, ...harderFallback, ...rest];
  }

  // Deduplicate while keeping order and limiting passage switches to stay comfortable.
  const seen = new Set<string>();
  const picked: Question[] = [];
  for (const q of ordered) {
    if (seen.has(q.id)) continue;
    if (!passageById[q.passageId]) continue;
    seen.add(q.id);
    picked.push(q);
    if (picked.length >= targetCount) break;
  }

  // Keep questions grouped by passage so the user reads smoothly rather than jumping wildly.
  const passageOrder: string[] = [];
  for (const q of picked) {
    if (!passageOrder.includes(q.passageId)) passageOrder.push(q.passageId);
  }
  picked.sort((a, b) => passageOrder.indexOf(a.passageId) - passageOrder.indexOf(b.passageId));

  return {
    chapterId,
    lessonType,
    passageById,
    questions: picked,
    allowHints: meta.allowHints,
    xpBonus: meta.xpBonus,
  };
}

export interface TimedMockPack {
  title: string;
  timeLimitSeconds: number;
  passages: Passage[];
  questions: Question[];
  isFullExamLength: boolean;
}

/**
 * Builds a 3-passage IELTS-style timed simulation from distinct academic domains.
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

  const chosenIds = new Set(chosenPassages.map((p) => p.id));
  const chosenQuestions = approvedQuestions
    .filter((q) => chosenIds.has(q.passageId))
    .sort(
      (a, b) =>
        chosenPassages.findIndex((p) => p.id === a.passageId) -
        chosenPassages.findIndex((p) => p.id === b.passageId)
    );

  // Target 40 minutes for 30 items or 60 minutes for 40+ items.
  const isFullExamLength = chosenQuestions.length >= 40;
  const timeLimitSeconds = isFullExamLength ? 60 * 60 : Math.max(25, Math.round(chosenQuestions.length * 1.5)) * 60;

  return {
    title: `Simulasi IELTS-Style #${selectionSeed + 1}`,
    timeLimitSeconds,
    passages: chosenPassages,
    questions: chosenQuestions,
    isFullExamLength,
  };
}
