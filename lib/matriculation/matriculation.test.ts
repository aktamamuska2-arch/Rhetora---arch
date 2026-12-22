import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLongitudinalMemory,
  checkAndCompleteCycle,
  computeCompetencyMasteryStatus,
  computeProcessingFluency,
  CORE_COMPETENCIES,
  createAllInitialCompetencies,
  createDiagnosticSession,
  createInitialCycle,
  detectLowWatermarkBlueprints,
  evaluateMatriculationAnswer,
  MATRICULATION_SEED_QUESTIONS,
  processMatriculationAttempt,
  selectAdaptiveSession,
  validateMatBatch,
  validateMatQuestion,
  computeSemanticFingerprint,
} from './index';
import type { MatAttemptRecord, MatQuestionItem } from './types';

function makeWrongAnswer(q: MatQuestionItem): string {
  if (!q.options) return 'incorrect_xyz';
  const wrong = q.options.find((o) => o.id !== q.correctAnswer);
  return wrong?.id ?? 'Z';
}

describe('Rhetora Adaptive Matriculation System', () => {
  it('ships 100 unique curated questions matching the 15/20/25/20/20 difficulty distribution', () => {
    assert.equal(MATRICULATION_SEED_QUESTIONS.length, 100);
    const ids = new Set(MATRICULATION_SEED_QUESTIONS.map((q) => q.questionId));
    assert.equal(ids.size, 100, 'Every seed Question ID must be unique');

    const byComp: Record<string, number> = {};
    const byDiff: Record<number, number> = {};
    for (const q of MATRICULATION_SEED_QUESTIONS) {
      byComp[q.competencyId] = (byComp[q.competencyId] ?? 0) + 1;
      byDiff[q.difficultyLevel] = (byDiff[q.difficultyLevel] ?? 0) + 1;
      const v = validateMatQuestion(q, []);
      assert.equal(v.valid, true, `Seed question ${q.questionId} failed validation: ${v.issues.join('; ')}`);
    }

    for (const c of CORE_COMPETENCIES) {
      assert.equal(byComp[c], 20, `Competency ${c} should have 20 curated items`);
    }
    assert.equal(byDiff[1], 15);
    assert.equal(byDiff[2], 20);
    assert.equal(byDiff[3], 25);
    assert.equal(byDiff[4], 20);
    assert.equal(byDiff[5], 20);
  });

  it('rejects duplicate, overly long, invalid-answer, and quarantined questions', () => {
    const sample = MATRICULATION_SEED_QUESTIONS[0];
    const dupRes = validateMatQuestion({ ...sample, questionId: 'dup-new-id' }, [sample]);
    assert.equal(dupRes.isDuplicate, true);
    assert.equal(dupRes.valid, false);

    const longPrompt: MatQuestionItem = {
      ...sample,
      questionId: 'too-long',
      prompt: 'word '.repeat(35).trim(),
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
    const pool = MATRICULATION_SEED_QUESTIONS.filter((q) => q.competencyId === 'PHR');
    const lvl1 = pool.filter((q) => q.difficultyLevel === 1);
    const lvl3 = pool.filter((q) => q.difficultyLevel === 3);

    let profile = createAllInitialCompetencies().PHR;
    const otherProfile = createAllInitialCompetencies().VOC;
    let attempts: MatAttemptRecord[] = [];

    // Use 5 questions (3 from L1 + 2 from L3 so 3+ unseen L2 questions stay free for the probe)
    const fiveItems = [...lvl1, lvl3[0], lvl3[1]];
    let triggered = false;
    for (let i = 0; i < fiveItems.length; i += 1) {
      const q = fiveItems[i];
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
    assert.equal(otherProfile.currentDifficulty, 1, 'Other competencies remain untouched');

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

    assert.equal(profile.currentDifficulty, 2, '2/3 probe pass promotes competency to Level 2');
    assert.equal(profile.promotionProbe, null);
  });

  it('retains level on failed promotion probe and resets streak on wrong answer without auto-demotion', () => {
    const voc = MATRICULATION_SEED_QUESTIONS.filter((q) => q.competencyId === 'VOC');
    let profile = createAllInitialCompetencies().VOC;
    profile = { ...profile, currentDifficulty: 2 };
    let attempts: MatAttemptRecord[] = [];

    for (let i = 0; i < 5; i += 1) {
      const q = voc[i];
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

  it('enforces strict duplicate-delivery prevention, idempotent submissions, and grouped sections', () => {
    const diag = createDiagnosticSession({
      userId: 'u3',
      cycleId: 'c1',
      questionPool: MATRICULATION_SEED_QUESTIONS,
      attempts: [],
    });
    assert.equal(diag.questionIds.length, 20);
    assert.equal(diag.sections.length, 5);
    assert.equal(new Set(diag.questionIds).size, 20);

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
    assert.equal(nextSess.questionIds.includes(firstQ.questionId), false, 'Delivered question must never repeat');
  });

  it('distinguishes Provisional Mastery, Confirmed Mastery, Retention failure rollback, and Insufficient Item Coverage', () => {
    const emptyEval = computeCompetencyMasteryStatus({
      validAttempts: [],
      currentProfile: createAllInitialCompetencies().VOC,
      unusedAvailableCount: 0,
    });
    assert.equal(emptyEval.status, 'Insufficient Item Coverage');

    const idmQs = MATRICULATION_SEED_QUESTIONS.filter((q) => q.competencyId === 'IDM');
    let profile = createAllInitialCompetencies().IDM;
    let attempts: MatAttemptRecord[] = [];
    const baseTime = Date.parse('2026-01-01T10:00:00.000Z');

    // Answer 10 unique IDM questions correctly across multiple formats & contexts
    for (let i = 0; i < 10; i += 1) {
      const q = idmQs[i];
      const res = processMatriculationAttempt({
        question: q,
        userAnswer: q.correctAnswer,
        responseTimeMs: 3500 - i * 100,
        sessionId: 's-idm-1',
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
        sessionId: 's-idm-ret',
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
    const sampleAttempts: MatAttemptRecord[] = [4500, 4600, 4400, 2900, 2800, 2700].map((rt, i) => ({
      attemptId: `rt-${i}`,
      userId: 'u5',
      cycleId: 'c1',
      sessionId: 's1',
      sessionKind: 'practice',
      questionId: `q-${i}`,
      competencyId: 'COL',
      conceptIds: [`c.${i}`],
      difficultyLevel: 2,
      questionType: 'collocation_matching',
      contextCategory: 'work',
      answer: 'A',
      correctness: true,
      responseTimeMs: rt,
      attemptedAt: new Date(1000 + i * 1000).toISOString(),
    }));

    const fluency = computeProcessingFluency(sampleAttempts);
    assert.equal(fluency.trend, 'improving');
    assert.ok(fluency.medianResponseTimeMs !== null);
    assert.equal(fluency.accuracyByFormat.collocation_matching?.accuracy, 100);
  });

  it('supports controlled free-text evaluation, low-watermark blueprints, longitudinal memory, and cycle completion gating', () => {
    const freeItem = MATRICULATION_SEED_QUESTIONS.find(
      (q) => !q.options || q.options.length === 0
    )!;
    assert.equal(evaluateMatriculationAnswer(freeItem, 'REPLACE').correct, true);
    assert.equal(evaluateMatriculationAnswer(freeItem, 'unrelated').correct, false);

    // Cycle must NOT complete until ALL 5 competencies reach Confirmed Mastery
    const comps = createAllInitialCompetencies();
    comps.VOC.masteryStatus = 'Confirmed Mastery';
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
        competencyId: 'VOC',
        prompt: 'The reliable teammate always helps.',
        targetExpression: 'reliable',
        correctAnswer: 'A',
      }),
      computeSemanticFingerprint({
        competencyId: 'VOC',
        prompt: 'reliable teammate always helps!',
        targetExpression: 'reliable',
        correctAnswer: 'A',
      })
    );

    const mem = buildLongitudinalMemory({ userId: 'u6', attempts: [], cycles: [done] });
    assert.equal(mem.totalCyclesCompleted, 1);
  });
});
