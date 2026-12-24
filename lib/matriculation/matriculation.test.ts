import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLongitudinalMemory,
  checkAndCompleteCycle,
  computeCompetencyMasteryStatus,
  computeProcessingFluency,
  computeSemanticFingerprint,
  CONTEXT_FAMILY_META,
  CORE_COMPETENCIES,
  createAllInitialCompetencies,
  createDiagnosticSession,
  createInitialCycle,
  detectLowWatermarkBlueprints,
  evaluateMatriculationAnswer,
  MATRICULATION_SEED_QUESTIONS,
  normalizeCompetencyId,
  processMatriculationAttempt,
  selectAdaptiveSession,
  validateMatBatch,
  validateMatQuestion,
} from './index';
import type { ContextFamily, MatAttemptRecord, MatQuestionItem } from './types';

function makeWrongAnswer(q: MatQuestionItem): string {
  if (!q.options) return 'incorrect_xyz';
  const wrong = q.options.find((o) => o.id !== q.correctAnswer);
  return wrong?.id ?? 'Z';
}

describe('Rhetora Adaptive Matriculation System (400-Item 8-Cluster Upgrade)', () => {
  it('ships exactly 400 unique approved micro-exercises balanced 8 clusters × 50 and 10 per L1–L5', () => {
    assert.equal(CORE_COMPETENCIES.length, 8);
    assert.equal(MATRICULATION_SEED_QUESTIONS.length, 400);

    const ids = new Set(MATRICULATION_SEED_QUESTIONS.map((q) => q.questionId));
    assert.equal(ids.size, 400, 'Every seed Question ID must be strictly unique');

    const byComp: Record<string, number> = {};
    const byCompDiff: Record<string, Record<number, number>> = {};
    const byDiff: Record<number, number> = {};
    const byFamily: Record<ContextFamily, number> = {
      natural_sciences: 0,
      tech_engineering_math: 0,
      social_humanities: 0,
      law_gov_econ_biz: 0,
      everyday_work_edu: 0,
    };
    const distinctDomains = new Set<string>();
    const missingDistractorNotes: string[] = [];

    for (const q of MATRICULATION_SEED_QUESTIONS) {
      byComp[q.competencyId] = (byComp[q.competencyId] ?? 0) + 1;
      byCompDiff[q.competencyId] ??= { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      byCompDiff[q.competencyId][q.difficultyLevel] += 1;
      byDiff[q.difficultyLevel] = (byDiff[q.difficultyLevel] ?? 0) + 1;
      byFamily[q.contextFamily] += 1;
      distinctDomains.add(q.primaryDomain);

      // Single-item structural, schema, linguistic & length validation
      const v = validateMatQuestion(q, []);
      assert.equal(
        v.valid,
        true,
        `Seed question ${q.questionId} failed validation: ${v.issues.join('; ')}`
      );

      // Full distractor-notes coverage check on every MCQ
      if (q.options && q.options.length === 4) {
        const wrongIds = q.options
          .filter((o) => o.id.toUpperCase() !== q.correctAnswer.toUpperCase())
          .map((o) => o.id);
        for (const wid of wrongIds) {
          if (!q.distractorNotesId?.[wid]?.trim()) {
            missingDistractorNotes.push(`${q.questionId}:${wid}`);
          }
        }
        // Anti-artifact check: never embed option letters like "Both A and B"
        for (const o of q.options) {
          assert.equal(
            /\b(both [A-D] and [A-D]|all of the above|none of the above)\b/i.test(o.text),
            false,
            `Option text in ${q.questionId} must remain rotation-safe: "${o.text}"`
          );
        }
      }
    }

    assert.equal(
      missingDistractorNotes.length,
      0,
      `Every MCQ distractor must have a specific Indonesian note: ${missingDistractorNotes.slice(0, 10).join(', ')}`
    );

    for (const c of CORE_COMPETENCIES) {
      assert.equal(byComp[c], 50, `Cluster ${c} must have 50 items`);
      for (const lvl of [1, 2, 3, 4, 5] as const) {
        assert.equal(byCompDiff[c][lvl], 10, `Cluster ${c} Level ${lvl} must have 10 items`);
      }
    }

    for (const lvl of [1, 2, 3, 4, 5] as const) {
      assert.equal(byDiff[lvl], 80, `Global Level ${lvl} must have 80 items`);
    }

    // Context-family distribution targets: 80 / 60 / 80 / 60 / 120
    assert.equal(byFamily.natural_sciences, CONTEXT_FAMILY_META.natural_sciences.targetCount);
    assert.equal(
      byFamily.tech_engineering_math,
      CONTEXT_FAMILY_META.tech_engineering_math.targetCount
    );
    assert.equal(byFamily.social_humanities, CONTEXT_FAMILY_META.social_humanities.targetCount);
    assert.equal(byFamily.law_gov_econ_biz, CONTEXT_FAMILY_META.law_gov_econ_biz.targetCount);
    assert.equal(byFamily.everyday_work_edu, CONTEXT_FAMILY_META.everyday_work_edu.targetCount);

    assert.ok(
      distinctDomains.size >= 25,
      `Expected >= 25 distinct primary domains across bank, got ${distinctDomains.size}`
    );

    // Full sequential 400-item near-duplicate & fingerprint audit via validateMatBatch
    const batchAudit = validateMatBatch(MATRICULATION_SEED_QUESTIONS, []);
    assert.equal(
      batchAudit.rejected.length,
      0,
      `Rejected seed items: ${batchAudit.rejected.map((r) => `${r.questionId}(${r.validationIssues?.join('|')})`).join(', ')}`
    );
    assert.equal(
      batchAudit.duplicates.length,
      0,
      `Duplicate/near-duplicate seed items: ${batchAudit.duplicates.map((d) => `${d.questionId}(${d.validationIssues?.join('|')})`).join(', ')}`
    );
    assert.equal(batchAudit.approved.length, 400);
  });

  it('rejects duplicate, overly long, invalid-answer, and quarantined questions', () => {
    const sample = MATRICULATION_SEED_QUESTIONS[0];
    const dupRes = validateMatQuestion({ ...sample, questionId: 'dup-new-id' }, [sample]);
    assert.equal(dupRes.isDuplicate, true);
    assert.equal(dupRes.valid, false);

    const longPrompt: MatQuestionItem = {
      ...sample,
      questionId: 'too-long',
      prompt: 'word '.repeat(45).trim(),
      semanticFingerprint: 'unique-long-fp',
    };
    const longRes = validateMatQuestion(longPrompt, []);
    assert.equal(longRes.checks.length, false);
    assert.equal(longRes.valid, false);

    const badAns: MatQuestionItem = {
      ...sample,
      questionId: 'bad-ans',
      prompt: 'Choose the closest antonym for careful in everyday speech.',
      targetExpression: 'careful',
      correctAnswer: 'Z',
      semanticFingerprint: 'unique-bad-fp',
    };
    assert.equal(validateMatQuestion(badAns, []).checks.answer, false);

    const batch = validateMatBatch([sample, badAns], [sample]);
    assert.equal(batch.approved.length, 0);
    assert.equal(batch.duplicates.length, 1);
    assert.equal(batch.rejected.length, 1);
  });

  it('triggers a 3-question promotion probe after 5 consecutive correct answers and promotes only at >= 2/3', () => {
    const pool = MATRICULATION_SEED_QUESTIONS.filter((q) => q.competencyId === 'APPLIED_COMM');
    const lvl1 = pool.filter((q) => q.difficultyLevel === 1).slice(0, 5);

    let profile = createAllInitialCompetencies().APPLIED_COMM;
    const otherProfile = createAllInitialCompetencies().VOC_COL;
    let attempts: MatAttemptRecord[] = [];

    let triggered = false;
    for (let i = 0; i < lvl1.length; i += 1) {
      const q = lvl1[i];
      const res = processMatriculationAttempt({
        question: q,
        userAnswer: q.correctAnswer,
        responseTimeMs: 2500,
        sessionId: 's1',
        sessionKind: 'practice',
        userId: 'u1',
        cycleId: 'c1',
        existingAttempts: attempts,
        currentProfile: profile,
        questionPool: MATRICULATION_SEED_QUESTIONS,
      });
      attempts = [...attempts, res.attempt];
      profile = res.updatedProfile;
      if (res.feedback.probeTriggered) triggered = true;
    }

    assert.equal(triggered, true, '5 consecutive correct answers must trigger promotion probe');
    assert.equal(profile.currentDifficulty, 1, 'Must NOT auto-promote before passing probe');
    assert.equal(profile.promotionProbe?.questionIds.length, 3);
    assert.equal(otherProfile.currentDifficulty, 1, 'Other clusters remain untouched');

    // Pass probe with 2/3 correct
    const probeQs = profile.promotionProbe!.questionIds.map(
      (id) => MATRICULATION_SEED_QUESTIONS.find((q) => q.questionId === id)!
    );
    for (let i = 0; i < probeQs.length; i += 1) {
      const q = probeQs[i];
      const ans = i < 2 ? q.correctAnswer : makeWrongAnswer(q);
      const res = processMatriculationAttempt({
        question: q,
        userAnswer: ans,
        responseTimeMs: 2800,
        sessionId: 's-probe',
        sessionKind: 'probe',
        userId: 'u1',
        cycleId: 'c1',
        existingAttempts: attempts,
        currentProfile: profile,
        questionPool: MATRICULATION_SEED_QUESTIONS,
      });
      attempts = [...attempts, res.attempt];
      profile = res.updatedProfile;
    }

    assert.equal(profile.currentDifficulty, 2, '2/3 probe pass promotes cluster to Level 2');
    assert.equal(profile.promotionProbe, null);
  });

  it('retains level on failed promotion probe and resets streak on wrong answer without auto-demotion', () => {
    const gram = MATRICULATION_SEED_QUESTIONS.filter((q) => q.competencyId === 'GRAMMAR');
    let profile = createAllInitialCompetencies().GRAMMAR;
    profile = { ...profile, currentDifficulty: 2 };
    let attempts: MatAttemptRecord[] = [];

    for (let i = 0; i < 5; i += 1) {
      const q = gram[i];
      const res = processMatriculationAttempt({
        question: q,
        userAnswer: q.correctAnswer,
        responseTimeMs: 3000,
        sessionId: 's-fail',
        sessionKind: 'practice',
        userId: 'u2',
        cycleId: 'c1',
        existingAttempts: attempts,
        currentProfile: profile,
        questionPool: MATRICULATION_SEED_QUESTIONS,
      });
      attempts = [...attempts, res.attempt];
      profile = res.updatedProfile;
    }
    assert.ok(profile.promotionProbe?.active);

    // Fail probe with 1/3
    const probeQs = profile.promotionProbe!.questionIds.map(
      (id) => MATRICULATION_SEED_QUESTIONS.find((q) => q.questionId === id)!
    );
    for (let i = 0; i < probeQs.length; i += 1) {
      const q = probeQs[i];
      const ans = i === 0 ? q.correctAnswer : makeWrongAnswer(q);
      const res = processMatriculationAttempt({
        question: q,
        userAnswer: ans,
        responseTimeMs: 3200,
        sessionId: 's-probe-fail',
        sessionKind: 'probe',
        userId: 'u2',
        cycleId: 'c1',
        existingAttempts: attempts,
        currentProfile: profile,
        questionPool: MATRICULATION_SEED_QUESTIONS,
      });
      attempts = [...attempts, res.attempt];
      profile = res.updatedProfile;
    }

    assert.equal(profile.currentDifficulty, 2, 'Failed probe keeps current difficulty level');
    assert.equal(profile.consecutiveCorrect, 0, 'Wrong answer resets consecutive streak');
  });

  it('enforces 24-item diagnostic across 8 clusters, idempotent submissions, and non-repeating sessions', () => {
    const diag = createDiagnosticSession({
      userId: 'u3',
      cycleId: 'c1',
      questionPool: MATRICULATION_SEED_QUESTIONS,
      attempts: [],
    });
    assert.equal(diag.questionIds.length, 24);
    assert.equal(diag.sections.length, 8);
    assert.equal(new Set(diag.questionIds).size, 24);

    // Record first answer twice — idempotency must block duplicate
    const firstQ = MATRICULATION_SEED_QUESTIONS.find((q) => q.questionId === diag.questionIds[0])!;
    const p0 = createAllInitialCompetencies()[firstQ.competencyId];
    const r1 = processMatriculationAttempt({
      question: firstQ,
      userAnswer: firstQ.correctAnswer,
      responseTimeMs: 2100,
      sessionId: diag.sessionId,
      sessionKind: 'diagnostic',
      userId: 'u3',
      cycleId: 'c1',
      existingAttempts: [],
      currentProfile: p0,
      questionPool: MATRICULATION_SEED_QUESTIONS,
    });
    const r2 = processMatriculationAttempt({
      question: firstQ,
      userAnswer: firstQ.correctAnswer,
      responseTimeMs: 9999,
      sessionId: diag.sessionId,
      sessionKind: 'diagnostic',
      userId: 'u3',
      cycleId: 'c1',
      existingAttempts: [r1.attempt],
      currentProfile: r1.updatedProfile,
      questionPool: MATRICULATION_SEED_QUESTIONS,
    });
    assert.equal(r2.isDuplicateSubmission, true);

    const nextSess = selectAdaptiveSession({
      userId: 'u3',
      cycleId: 'c1',
      questionPool: MATRICULATION_SEED_QUESTIONS,
      attempts: [r1.attempt],
      competencies: {
        ...createAllInitialCompetencies(),
        [firstQ.competencyId]: r1.updatedProfile,
      },
    });
    assert.equal(
      nextSess.questionIds.includes(firstQ.questionId),
      false,
      'Delivered question must never repeat'
    );
  });

  it('distinguishes Provisional Mastery, Confirmed Mastery, and Insufficient Item Coverage', () => {
    const emptyEval = computeCompetencyMasteryStatus({
      validAttempts: [],
      currentProfile: createAllInitialCompetencies().VOC_COL,
      unusedAvailableCount: 0,
    });
    assert.equal(emptyEval.status, 'Insufficient Item Coverage');

    const paraQs = MATRICULATION_SEED_QUESTIONS.filter((q) => q.competencyId === 'PARAPHRASE');
    let profile = createAllInitialCompetencies().PARAPHRASE;
    let attempts: MatAttemptRecord[] = [];
    const baseTime = Date.parse('2026-01-01T10:00:00.000Z');

    // Answer 10 unique PARAPHRASE questions correctly across >= 2 formats & contexts
    const multiFormatParaQs = [
      ...paraQs.slice(0, 9),
      paraQs.find((q) => q.questionType !== paraQs[0].questionType)!,
    ];
    for (let i = 0; i < multiFormatParaQs.length; i += 1) {
      const q = multiFormatParaQs[i];
      const res = processMatriculationAttempt({
        question: q,
        userAnswer: q.correctAnswer,
        responseTimeMs: 3500 - i * 100,
        sessionId: 's-para-1',
        sessionKind: 'practice',
        userId: 'u4',
        cycleId: 'c1',
        existingAttempts: attempts,
        currentProfile: profile,
        questionPool: MATRICULATION_SEED_QUESTIONS,
        nowIso: new Date(baseTime + i * 5000).toISOString(),
      });
      attempts = [...attempts, res.attempt];
      profile = res.updatedProfile;
    }

    assert.equal(profile.masteryStatus, 'Provisional Mastery');
    assert.equal(profile.retentionStatus, 'scheduled');
    assert.ok(profile.retentionCheck?.questionIds.length === 5);

    // Run delayed retention check after 48h and pass with 4/5 (80%)
    const retQs = profile.retentionCheck!.questionIds.map(
      (id) => MATRICULATION_SEED_QUESTIONS.find((q) => q.questionId === id)!
    );
    const laterMs = baseTime + 48 * 60 * 60 * 1000;
    for (let i = 0; i < retQs.length; i += 1) {
      const q = retQs[i];
      const ans = i < 4 ? q.correctAnswer : makeWrongAnswer(q);
      const res = processMatriculationAttempt({
        question: q,
        userAnswer: ans,
        responseTimeMs: 2200,
        sessionId: 's-para-ret',
        sessionKind: 'retention',
        userId: 'u4',
        cycleId: 'c1',
        existingAttempts: attempts,
        currentProfile: profile,
        questionPool: MATRICULATION_SEED_QUESTIONS,
        nowIso: new Date(laterMs + i * 3000).toISOString(),
      });
      attempts = [...attempts, res.attempt];
      profile = res.updatedProfile;
    }

    assert.equal(profile.masteryStatus, 'Confirmed Mastery');
    assert.equal(profile.retentionStatus, 'passed');
    assert.ok(profile.masteryHistory.length >= 2);
  });

  it('keeps processing fluency separate from accuracy and detects slow-to-fast improvement', () => {
    const sampleAttempts: MatAttemptRecord[] = [4500, 4600, 4400, 2900, 2800, 2700].map(
      (rt, i) => ({
        attemptId: `rt-${i}`,
        userId: 'u5',
        cycleId: 'c1',
        sessionId: 's1',
        sessionKind: 'practice',
        questionId: `q-${i}`,
        competencyId: 'VOC_COL',
        conceptIds: [`c.${i}`],
        difficultyLevel: 2,
        questionType: 'collocation_matching',
        contextCategory: 'work',
        answer: 'A',
        correctness: true,
        responseTimeMs: rt,
        attemptedAt: new Date(1000 + i * 1000).toISOString(),
      })
    );

    const fluency = computeProcessingFluency(sampleAttempts);
    assert.equal(fluency.trend, 'improving');
    assert.ok(fluency.medianResponseTimeMs !== null);
    assert.equal(fluency.accuracyByFormat.collocation_matching?.accuracy, 100);
  });

  it('supports free-text evaluation, legacy normalization, low-watermark detection, and 8-cluster cycle gating', () => {
    const freeItem = MATRICULATION_SEED_QUESTIONS.find(
      (q) => !q.options || q.options.length === 0
    )!;
    assert.equal(evaluateMatriculationAnswer(freeItem, 'REPLACE').correct, true);
    assert.equal(evaluateMatriculationAnswer(freeItem, 'unrelated').correct, false);

    assert.equal(normalizeCompetencyId('VOC'), 'VOC_COL');
    assert.equal(normalizeCompetencyId('COL'), 'VOC_COL');
    assert.equal(normalizeCompetencyId('IDM'), 'PARAPHRASE');
    assert.equal(normalizeCompetencyId('CTX'), 'INFERENCE_CRIT');
    assert.equal(normalizeCompetencyId('PHR'), 'APPLIED_COMM');
    assert.equal(normalizeCompetencyId('GRAMMAR'), 'GRAMMAR');

    // Cycle must NOT complete until ALL 8 clusters reach Confirmed Mastery
    const comps = createAllInitialCompetencies();
    comps.VOC_COL.masteryStatus = 'Confirmed Mastery';
    const cycle = createInitialCycle('u6', 1);
    const incomplete = checkAndCompleteCycle({ cycle, competencies: comps, attempts: [] });
    assert.notEqual(incomplete.cycleStatus, 'completed');

    for (const id of CORE_COMPETENCIES) {
      comps[id].masteryStatus = 'Confirmed Mastery';
      comps[id].retentionStatus = 'passed';
    }
    const done = checkAndCompleteCycle({ cycle, competencies: comps, attempts: [] });
    assert.equal(done.cycleStatus, 'completed');
    assert.ok(done.report !== null);
    assert.equal(done.report?.competencyDeltas.length, 8);

    // Low-watermark detects depleted pool cleanly
    const bps = detectLowWatermarkBlueprints({
      userId: 'u6',
      questionPool: MATRICULATION_SEED_QUESTIONS.slice(0, 2),
      attempts: [],
      competencies: createAllInitialCompetencies(),
    });
    assert.ok(bps.length > 0);

    // Semantic fingerprint determinism
    assert.equal(
      computeSemanticFingerprint({
        competencyId: 'VOC_COL',
        stimulus: 'Short team update on deadlines.',
        prompt: 'The reliable teammate always helps.',
        targetExpression: 'reliable',
        correctAnswer: 'A',
      }),
      computeSemanticFingerprint({
        competencyId: 'VOC_COL',
        stimulus: 'Short team update on deadlines!',
        prompt: 'reliable teammate always helps!',
        targetExpression: 'reliable',
        correctAnswer: 'A',
      })
    );

    const mem = buildLongitudinalMemory({ userId: 'u6', attempts: [], cycles: [done] });
    assert.equal(mem.totalCyclesCompleted, 1);
  });
});
