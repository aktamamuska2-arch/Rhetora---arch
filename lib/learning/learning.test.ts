import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGE_1_QUESTION_GROUPS,
  assessAllSkillMasteries,
  backfillRetentionFromAttempts,
  buildAdaptiveRemediation,
  buildAllStageQuestionGroups,
  buildExtensiveReadingPack,
  buildGroupedLessonSession,
  buildHybridLearningOverview,
  buildIntensiveAnnotationGuide,
  buildReconstructionPrompt,
  buildTransferCheckPack,
  deriveLearnerGroupState,
  evaluateReconstructionDeterministic,
  evaluateSkillEvidenceMastery,
  evaluateStructuredAttempt,
  getDueRetentionItems,
  inspectStageContractReadiness,
  updateRetentionScheduleItem,
} from './index.ts';
import { STAGE_1_CHAPTERS } from '../rhetora/curriculum.ts';
import { SEED_PASSAGES, SEED_QUESTIONS } from '../rhetora/seed/index.ts';
import { buildLessonSession, buildTimedMockPack } from '../rhetora/lesson-builder.ts';
import type { AttemptRecord, ChapterDefinition, Passage, Question } from '../rhetora/types.ts';

function makeAttempt(overrides: Partial<AttemptRecord> = {}): AttemptRecord {
  return {
    id: overrides.id ?? `att-${Math.random().toString(36).slice(2, 7)}`,
    learnerId: overrides.learnerId ?? 'learner_a',
    groupId: overrides.groupId,
    questionId: overrides.questionId ?? 'q1',
    passageId: overrides.passageId ?? 'p01',
    chapterId: overrides.chapterId ?? 'ch01',
    skillId: overrides.skillId ?? 'structure.anatomy',
    lessonType: overrides.lessonType ?? 'guided_practice',
    questionType: overrides.questionType ?? 'matching_headings',
    difficulty: overrides.difficulty ?? 2,
    userAnswer: overrides.userAnswer ?? 'A',
    correct: overrides.correct ?? true,
    score: overrides.score ?? 1,
    usedHint: overrides.usedHint ?? false,
    assistanceUsed: overrides.assistanceUsed ?? overrides.usedHint ?? false,
    responseTimeMs: overrides.responseTimeMs ?? 5000,
    errorCategory: overrides.errorCategory,
    timestamp: overrides.timestamp ?? '2026-12-20T08:00:00.000Z',
  };
}

describe('Rhetora Stage I Hybrid Learning Architecture', () => {
  it('organizes Question Groups deterministically with zero shuffling across runs', () => {
    assert.ok(STAGE_1_QUESTION_GROUPS.length >= 10);

    // Every Question Group must keep a single exerciseType and deterministic ordering
    const ch06Groups = STAGE_1_QUESTION_GROUPS.filter((g) => g.chapterId === 'ch06');
    assert.ok(ch06Groups.length >= 2);
    for (const grp of ch06Groups) {
      const qs = grp.questionIds
        .map((id) => SEED_QUESTIONS.find((q) => q.id === id)!)
        .filter(Boolean);
      assert.ok(qs.every((q) => q.type === grp.exerciseType));
    }

    // Repeated calls to buildLessonSession produce byte-for-byte identical question & group order
    const run1 = buildLessonSession('ch06', 'mixed_drills', SEED_PASSAGES, SEED_QUESTIONS);
    const run2 = buildLessonSession('ch06', 'mixed_drills', SEED_PASSAGES, SEED_QUESTIONS);
    assert.deepEqual(
      run1.questions.map((q) => q.id),
      run2.questions.map((q) => q.id)
    );
    assert.deepEqual(
      run1.groups.map((g) => g.definition.id),
      run2.groups.map((g) => g.definition.id)
    );

    // In mixed_drills, questions belonging to Group 1 always appear contiguously before Group 2
    if (run1.groups.length >= 2) {
      const g1Count = run1.groups[0].questions.length;
      const g1Ids = new Set(run1.groups[0].questions.map((q) => q.id));
      for (let i = 0; i < g1Count; i += 1) {
        assert.ok(g1Ids.has(run1.questions[i].id));
      }
      assert.ok(!g1Ids.has(run1.questions[g1Count].id));
    }

    // Timed Mock Pack organizes each passage into explicit labeled Question Groups
    const mock = buildTimedMockPack(SEED_PASSAGES, SEED_QUESTIONS, 0);
    assert.ok(mock.questionGroups.length >= 3);
    assert.equal(
      mock.questionGroups.reduce((s, g) => s + g.questions.length, 0),
      mock.questions.length
    );
  });

  it('isolates Focus, Consolidation, and Retention states cleanly per learnerId', () => {
    const targetGroup = STAGE_1_QUESTION_GROUPS.find((g) => g.chapterId === 'ch08')!;
    const groupQs = targetGroup.questionIds.slice(0, 4);

    // Learner A completes 4 unassisted correct items across 2 distinct passages -> retention
    const attemptsA: AttemptRecord[] = groupQs.map((qId, idx) => {
      const q = SEED_QUESTIONS.find((x) => x.id === qId)!;
      return makeAttempt({
        id: `att-a-${idx}`,
        learnerId: 'learner_a',
        groupId: targetGroup.id,
        questionId: q.id,
        passageId: q.passageId,
        chapterId: q.chapterId,
        skillId: q.skillId,
        correct: true,
        score: 1,
        usedHint: false,
        timestamp: `2026-12-20T0${idx + 1}:00:00.000Z`,
      });
    });

    // Learner B struggles on 2 items with hints -> focus
    const attemptsB: AttemptRecord[] = groupQs.slice(0, 2).map((qId, idx) => {
      const q = SEED_QUESTIONS.find((x) => x.id === qId)!;
      return makeAttempt({
        id: `att-b-${idx}`,
        learnerId: 'learner_b',
        groupId: targetGroup.id,
        questionId: q.id,
        passageId: q.passageId,
        chapterId: q.chapterId,
        skillId: q.skillId,
        correct: false,
        score: 0,
        usedHint: true,
        timestamp: `2026-12-20T0${idx + 1}:00:00.000Z`,
      });
    });

    const combinedAttempts = [...attemptsA, ...attemptsB];
    const now = new Date('2026-12-21T00:00:00.000Z');
    const stateA = deriveLearnerGroupState(targetGroup, combinedAttempts, [], 'learner_a', now);
    const stateB = deriveLearnerGroupState(targetGroup, combinedAttempts, [], 'learner_b', now);

    assert.equal(stateA.learningState, 'retention');
    assert.equal(stateB.learningState, 'focus');
    assert.notEqual(stateA.key, stateB.key);
  });

  it('schedules Spaced Long-Term Retention intervals dynamically and detects due items across reloads', () => {
    const day0 = new Date('2026-12-01T00:00:00.000Z');
    const step1 = updateRetentionScheduleItem(undefined, {
      learnerId: 'learner_a',
      skillId: 'paraphrase.recognition',
      chapterId: 'ch06',
      score: 1,
      correct: true,
      usedHint: false,
      practicedAt: day0,
    });
    assert.equal(step1.currentIntervalDays, 3); // progresses [1,3,7,14,30] from index 0 -> 1

    const day4 = new Date('2026-12-05T00:00:00.000Z');
    assert.equal(getDueRetentionItems([step1], 'learner_a', day4).length, 1);

    const step2 = updateRetentionScheduleItem(step1, {
      learnerId: 'learner_a',
      skillId: 'paraphrase.recognition',
      chapterId: 'ch06',
      score: 1,
      correct: true,
      usedHint: false,
      practicedAt: day4,
    });
    assert.equal(step2.currentIntervalDays, 7);

    // Struggle shortens interval back down toward 3 days
    const step3 = updateRetentionScheduleItem(step2, {
      learnerId: 'learner_a',
      skillId: 'paraphrase.recognition',
      chapterId: 'ch06',
      score: 0,
      correct: false,
      usedHint: true,
      practicedAt: new Date('2026-12-12T00:00:00.000Z'),
    });
    assert.equal(step3.currentIntervalDays, 3);
    assert.equal(step3.lastStatus, 'struggle');

    // Backfill legacy attempts preserves progress without overwriting newer schedule items
    const backfilled = backfillRetentionFromAttempts(
      [],
      [
        makeAttempt({
          learnerId: 'learner_a',
          skillId: 'vocab.context',
          chapterId: 'ch05',
          timestamp: '2026-12-10T00:00:00.000Z',
        }),
      ],
      'learner_a',
      new Date('2026-12-20T00:00:00.000Z')
    );
    assert.equal(backfilled.length, 1);
    assert.equal(backfilled[0].retentionStatus, 'due');
  });

  it('prevents premature mastery on 1 easy or single-passage question', () => {
    const singleAttempt = [
      makeAttempt({
        learnerId: 'learner_a',
        skillId: 'vocab.context',
        questionId: 'q-1',
        passageId: 'p01',
        correct: true,
        score: 1,
      }),
    ];
    const assessSingle = evaluateSkillEvidenceMastery(
      'vocab.context',
      'ch05',
      singleAttempt,
      [],
      'learner_a'
    );
    assert.equal(assessSingle.masteryReady, false);
    assert.equal(assessSingle.confidence, 'insufficient_evidence');

    // 4 correct unassisted items across >= 2 distinct passages -> masteryReady
    const multiPassageAttempts = [
      makeAttempt({ questionId: 'q-1', passageId: 'p01', skillId: 'vocab.context' }),
      makeAttempt({ questionId: 'q-2', passageId: 'p01', skillId: 'vocab.context' }),
      makeAttempt({ questionId: 'q-3', passageId: 'p02', skillId: 'vocab.context' }),
      makeAttempt({ questionId: 'q-4', passageId: 'p02', skillId: 'vocab.context' }),
    ];
    const assessMulti = evaluateSkillEvidenceMastery(
      'vocab.context',
      'ch05',
      multiPassageAttempts,
      [],
      'learner_a'
    );
    assert.equal(assessMulti.masteryReady, true);
    assert.equal(assessMulti.transferVerified, true);
    assert.equal(assessMulti.confidence, 'strong');
  });

  it('evaluates Comprehension Reconstruction paraphrased understanding without demanding verbatim wording', () => {
    const passage = SEED_PASSAGES[0];
    const pQuestions = SEED_QUESTIONS.filter((q) => q.passageId === passage.id);
    const prompt = buildReconstructionPrompt(passage, pQuestions, 'main_argument');

    // Paraphrased conceptual explanation touching passage concepts & logical connectors
    const keyWords = passage.paragraphs
      .map((p) => {
        const words = p.text
          .toLowerCase()
          .replace(/[^a-z\s]/g, '')
          .split(/\s+/)
          .filter((w) => w.length >= 6);
        return words.slice(0, 3).join(' ');
      })
      .join(' because ');

    const paraphrased = `The reading argues that ${keyWords}. However, evidence shows why multiple factors interact across sections rather than acting in isolation, which supports the final conclusion.`;
    const goodResult = evaluateReconstructionDeterministic(prompt, passage, paraphrased);
    assert.ok(goodResult.overallScore >= 0.6, `Expected >= 0.6, got ${goodResult.overallScore}`);
    assert.equal(goodResult.passed, true);

    const emptyOrShort = evaluateReconstructionDeterministic(prompt, passage, 'good text');
    assert.equal(emptyOrShort.passed, false);
    assert.ok(emptyOrShort.overallScore < 0.4);
  });

  it('enforces unseen passages in Transfer Assessment and prerequisite tracing in Adaptive Remediation', () => {
    const targetSkill = 'verification.fact_vs_claim';
    const matchingQs = SEED_QUESTIONS.filter((q) => q.skillId === targetSkill);
    const firstPassageId = matchingQs[0].passageId;

    const transfer = buildTransferCheckPack(
      targetSkill,
      SEED_PASSAGES,
      SEED_QUESTIONS,
      [makeAttempt({ passageId: firstPassageId, skillId: targetSkill })],
      'learner_a',
      4
    );
    assert.ok(transfer.transferQuestions.length > 0);
    assert.ok(
      transfer.transferQuestions.every((q) => q.passageId !== firstPassageId),
      'Transfer Check should select unseen passages rather than previously practiced passages'
    );

    const remediation = buildAdaptiveRemediation(
      targetSkill,
      STAGE_1_QUESTION_GROUPS,
      [makeAttempt({ skillId: targetSkill, correct: false, score: 0 })],
      'learner_a'
    );
    assert.ok(remediation.prerequisiteSkillIds.includes('evidence.selection'));
    assert.ok(remediation.prerequisiteGroups.length > 0);
  });

  it('exposes reusable engines, intensive/extensive helpers, and Stage II–IV compatibility contract', () => {
    const passage = SEED_PASSAGES[0];
    const intensive = buildIntensiveAnnotationGuide(passage);
    assert.equal(intensive.paragraphRoles.length, passage.paragraphs.length);

    const extensive = buildExtensiveReadingPack(passage, SEED_QUESTIONS);
    assert.ok(extensive.globalCheckQuestions.length >= 1);
    assert.ok(extensive.reflectionPrompts.length >= 2);

    const { criteria } = evaluateStructuredAttempt(SEED_QUESTIONS[0], 'invalid', true);
    assert.equal(criteria.assistanceUsage, 'hint_used');
    assert.equal(criteria.independentPerformance, false);

    // Stage II-IV contract compatibility check (without implementing Stage II-IV content)
    const mockStage2Chapter: ChapterDefinition = {
      ...STAGE_1_CHAPTERS[0],
      id: 'ch09',
      number: 9,
      stage: 2,
      title: 'Inference & Implication',
      prerequisiteChapterId: 'ch08',
    };
    const mockStage2Passage: Passage = { ...passage, id: 'p-stage2-mock' };
    const mockStage2Question: Question = {
      ...(SEED_QUESTIONS[0] as Question),
      id: 'q-stage2-mock',
      chapterId: 'ch09',
      passageId: 'p-stage2-mock',
    };
    const readiness = inspectStageContractReadiness({
      stage: 2,
      title: 'Stage II — Interpretation & Argument',
      targetCefr: 'B2+ → C1',
      chapters: [mockStage2Chapter],
      passages: [mockStage2Passage],
      questions: [mockStage2Question],
    });
    assert.equal(readiness.reusableEnginesReady, true);
    assert.equal(readiness.groupCount, 1);

    const overview = buildHybridLearningOverview({
      learnerId: 'learner_a',
      stage: 1,
      chapters: STAGE_1_CHAPTERS,
      passages: SEED_PASSAGES,
      questions: SEED_QUESTIONS,
      attempts: [],
      skills: [],
      retentionSchedule: [],
      reconstructions: [],
    });
    assert.equal(overview.recommendedIntentActions.length, 3);
    assert.ok(overview.focusGroups.length > 0);
  });
});
