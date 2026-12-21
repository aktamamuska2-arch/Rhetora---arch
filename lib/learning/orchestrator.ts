import type { LessonType, Passage, Question } from '@/lib/rhetora/types';
import { getChapterById, LESSON_META } from '@/lib/rhetora/curriculum';
import {
  buildAllStageQuestionGroups,
  buildChapterQuestionGroups,
  hydrateOrderedQuestionGroups,
} from './question-groups';
import {
  getDueRetentionItems,
  getUpcomingRetentionItems,
} from './retention';
import { assessAllSkillMasteries } from './mastery';
import type {
  GroupedLessonSession,
  HybridLearningOverview,
  LearningIntent,
  OrchestrationContextInput,
  OrderedQuestionGroup,
  QuestionGroupDefinition,
  StageCurriculumContract,
} from './types';

/**
 * Deterministic Hybrid Learning Orchestrator.
 * Strictly organizes questions into ordered Question Groups:
 * Stage -> Chapter -> Competency -> Question Group -> Ordered Questions.
 * Never shuffles Question Groups or inner questions.
 */
export function buildGroupedLessonSession(params: {
  chapterId: string;
  lessonType: LessonType;
  passages: Passage[];
  questions: Question[];
  attempts?: OrchestrationContextInput['attempts'];
  retentionSchedule?: OrchestrationContextInput['retentionSchedule'];
  learnerId?: string;
  preferredPassageId?: string;
  preferredGroupId?: string;
}): GroupedLessonSession {
  const chapter = getChapterById(params.chapterId);
  const meta = LESSON_META[params.lessonType];
  const learnerId = params.learnerId ?? 'default_learner';
  const attempts = params.attempts ?? [];
  const retentionSchedule = params.retentionSchedule ?? [];

  const approvedPassages = params.passages.filter((p) => p.validationStatus === 'approved');
  const approvedQuestions = params.questions.filter((q) => q.validationStatus === 'approved');

  const passageById: Record<string, Passage> = {};
  for (const p of approvedPassages) {
    passageById[p.id] = p;
  }

  const chapterGroups: QuestionGroupDefinition[] = chapter
    ? buildChapterQuestionGroups(chapter, approvedQuestions, approvedPassages)
    : [];

  let selectedGroups: OrderedQuestionGroup[] = [];

  if (params.preferredGroupId) {
    const match = chapterGroups.filter((g) => g.id === params.preferredGroupId);
    selectedGroups = hydrateOrderedQuestionGroups(
      match,
      approvedQuestions,
      attempts,
      retentionSchedule,
      learnerId
    );
  } else if (chapterGroups.length > 0) {
    const hydrated = hydrateOrderedQuestionGroups(
      chapterGroups,
      approvedQuestions,
      attempts,
      retentionSchedule,
      learnerId
    );

    // Filter deterministically by lessonType without shuffling or blindly interleaving types
    if (params.lessonType === 'discover') {
      // Single coherent primary Question Group with enough items for Discover (sequential fallback if split)
      const sufficientPrimary = hydrated.find((g) => g.questions.length >= meta.targetItems);
      if (sufficientPrimary) {
        selectedGroups = [
          {
            ...sufficientPrimary,
            questions: sufficientPrimary.questions.slice(0, meta.targetItems),
          },
        ];
      } else {
        const picked: OrderedQuestionGroup[] = [];
        let total = 0;
        for (const grp of hydrated) {
          const take = grp.questions.slice(0, Math.max(1, meta.targetItems - total));
          if (take.length > 0) {
            picked.push({ ...grp, questions: take });
            total += take.length;
          }
          if (total >= meta.targetItems) break;
        }
        selectedGroups = picked;
      }
    } else if (params.lessonType === 'guided_practice') {
      // Focus sequentially on chapter's primary group (and second group if needed for >= 6 items)
      const picked: OrderedQuestionGroup[] = [];
      let total = 0;
      for (const grp of hydrated) {
        const take = grp.questions.slice(0, Math.max(1, meta.targetItems - total));
        if (take.length > 0) {
          picked.push({ ...grp, questions: take });
          total += take.length;
        }
        if (total >= meta.targetItems) break;
      }
      selectedGroups = picked;
    } else if (params.lessonType === 'mixed_drills') {
      // Sequential multi-group drills: NEVER interleave randomly; execute Group 1 -> Group 2 -> ...
      const targetPerGroup = Math.max(3, Math.ceil(meta.targetItems / Math.max(1, hydrated.length)));
      const slices = hydrated.map((grp) => ({
        grp,
        taken: grp.questions.slice(0, targetPerGroup),
      }));
      let total = slices.reduce((s, item) => s + item.taken.length, 0);
      // Top up remaining slots sequentially from groups that still have unused questions
      while (total < meta.targetItems) {
        let added = false;
        for (const item of slices) {
          if (total >= meta.targetItems) break;
          if (item.taken.length < item.grp.questions.length) {
            item.taken.push(item.grp.questions[item.taken.length]);
            total += 1;
            added = true;
          }
        }
        if (!added) break;
      }
      // Trim only if initial slices exceeded meta.targetItems
      const picked: OrderedQuestionGroup[] = [];
      let count = 0;
      for (const item of slices) {
        const take = item.taken.slice(0, Math.max(0, meta.targetItems - count));
        if (take.length > 0) {
          picked.push({ ...item.grp, questions: take });
          count += take.length;
        }
        if (count >= meta.targetItems) break;
      }
      selectedGroups = picked;
    } else {
      // mastery_challenge: higher difficulty ordered questions, grouped strictly by exerciseType
      const sortedGroups = hydrated.map((grp) => ({
        grp,
        sorted: [...grp.questions].sort(
          (a, b) =>
            b.difficulty - a.difficulty ||
            a.passageId.localeCompare(b.passageId) ||
            a.id.localeCompare(b.id)
        ),
        taken: [] as Question[],
      }));
      const targetPerGroup = Math.max(4, Math.ceil(meta.targetItems / Math.max(1, sortedGroups.length)));
      for (const item of sortedGroups) {
        item.taken = item.sorted.slice(0, targetPerGroup);
      }
      let total = sortedGroups.reduce((s, item) => s + item.taken.length, 0);
      while (total < meta.targetItems) {
        let added = false;
        for (const item of sortedGroups) {
          if (total >= meta.targetItems) break;
          if (item.taken.length < item.sorted.length) {
            item.taken.push(item.sorted[item.taken.length]);
            total += 1;
            added = true;
          }
        }
        if (!added) break;
      }
      const picked: OrderedQuestionGroup[] = [];
      let count = 0;
      for (const item of sortedGroups) {
        const take = item.taken.slice(0, Math.max(0, meta.targetItems - count));
        if (take.length > 0) {
          picked.push({ ...item.grp, questions: take });
          count += take.length;
        }
        if (count >= meta.targetItems) break;
      }
      selectedGroups = picked;
    }
  }

  // Optional passage filter while preserving group hierarchy
  if (params.preferredPassageId && passageById[params.preferredPassageId]) {
    const filtered = selectedGroups
      .map((g) => ({
        ...g,
        questions: g.questions.filter((q) => q.passageId === params.preferredPassageId),
      }))
      .filter((g) => g.questions.length > 0);
    if (filtered.length > 0) {
      selectedGroups = filtered;
    }
  }

  const orderedQuestions = selectedGroups.flatMap((g) => g.questions);

  return {
    stage: chapter?.stage ?? 1,
    chapterId: params.chapterId,
    lessonType: params.lessonType,
    groups: selectedGroups,
    questions: orderedQuestions,
    passageById,
    allowHints: meta.allowHints,
    xpBonus: meta.xpBonus,
    orderingRule: 'stage_chapter_competency_group_sequence',
  };
}

/**
 * Generates unified Hybrid Learning Overview separating:
 * - Current Focus groups
 * - Consolidation groups
 * - Long-Term Retention (Due & Upcoming)
 * - 3 clear entry intentions: Read & Explore, Build a Skill, IELTS Practice
 */
export function buildHybridLearningOverview(
  input: OrchestrationContextInput
): HybridLearningOverview {
  const now = input.now ?? new Date();
  const stage = input.stage ?? 1;
  const stageChapters = input.chapters.filter((c) => c.stage === stage);
  const allDefs = buildAllStageQuestionGroups(stageChapters, input.questions, input.passages);
  const hydratedGroups = hydrateOrderedQuestionGroups(
    allDefs,
    input.questions,
    input.attempts,
    input.retentionSchedule,
    input.learnerId,
    now
  );

  const focusGroups = hydratedGroups.filter((g) => g.learnerState === 'focus');
  const consolidationGroups = hydratedGroups.filter((g) => g.learnerState === 'consolidation');
  const retentionDueItems = getDueRetentionItems(input.retentionSchedule, input.learnerId, now);
  const retentionUpcomingItems = getUpcomingRetentionItems(
    input.retentionSchedule,
    input.learnerId,
    now
  );

  const masteryAssessments = assessAllSkillMasteries(
    input.skills,
    input.attempts,
    input.retentionSchedule,
    input.learnerId,
    now
  );

  const primaryFocus = focusGroups[0] ?? hydratedGroups[0];
  const primaryConsolidation = consolidationGroups[0];

  const recommendedIntentActions: HybridLearningOverview['recommendedIntentActions'] = [
    {
      intent: 'read_explore',
      title: 'Read & Explore',
      subtitle: 'Baca teks akademik utuh tanpa gangguan, cek pemahaman global, & rekonstruksi makna.',
      href: '/practice?mode=extensive',
      targetLabel: 'Buka Baca Ekstensif',
    },
    {
      intent: 'build_skill',
      title: 'Build a Skill',
      subtitle: primaryFocus
        ? `Latihan terstruktur pada Ch. ${String(primaryFocus.definition.chapterNumber).padStart(2, '0')} (${primaryFocus.definition.skillLabel}).`
        : 'Bangun kompetensi inti lewat Question Group terurut.',
      href: primaryFocus
        ? `/lesson/${primaryFocus.definition.chapterId}/guided_practice`
        : '/path',
      targetLabel: primaryFocus
        ? `Fokus: ${primaryFocus.definition.skillLabel}`
        : 'Buka Jalur Belajar',
    },
    {
      intent: 'ielts_practice',
      title: 'IELTS Practice',
      subtitle:
        retentionDueItems.length > 0
          ? `${retentionDueItems.length} retensi jatuh tempo & simulasi terwaktu siap dijalankan.`
          : primaryConsolidation
            ? `Konsolidasi strategi (${primaryConsolidation.definition.skillLabel}) atau simulasi 3 passage.`
            : 'Latihan berwaktu bergaya IELTS Reading dengan bagian terstruktur.',
      href: retentionDueItems.length > 0 ? '/practice?mode=retention' : '/test',
      targetLabel:
        retentionDueItems.length > 0 ? 'Tinjau Retensi Jatuh Tempo' : 'Simulasi Tes Berwaktu',
    },
  ];

  return {
    learnerId: input.learnerId,
    stage,
    focusGroups,
    consolidationGroups,
    retentionDueItems,
    retentionUpcomingItems,
    recommendedIntentActions,
    masteryAssessments,
  };
}

/**
 * Reusable Stage II–IV onboarding helper proving stage-agnostic orchestrator compatibility.
 */
export function inspectStageContractReadiness(contract: StageCurriculumContract): {
  stage: 1 | 2 | 3 | 4;
  chapterCount: number;
  groupCount: number;
  questionCount: number;
  reusableEnginesReady: boolean;
} {
  const groups = buildAllStageQuestionGroups(
    contract.chapters,
    contract.questions,
    contract.passages
  );
  return {
    stage: contract.stage,
    chapterCount: contract.chapters.length,
    groupCount: groups.length,
    questionCount: contract.questions.filter((q) => q.validationStatus === 'approved').length,
    reusableEnginesReady: contract.chapters.every((c) => c.stage === contract.stage),
  };
}
