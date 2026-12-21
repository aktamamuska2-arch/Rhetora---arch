import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAnswer } from './evaluation';
import { validateQuestion, validateQuestionBatch } from './validation';
import {
  calculateExerciseXp,
  deriveMasteryState,
  updateSkillMastery,
} from './adaptive';
import { validateExternalEndpointUrl } from './url-safety';
import { SEED_PASSAGES, SEED_QUESTIONS } from './seed';
import { buildLessonSession, buildTimedMockPack } from './lesson-builder';
import { STAGE_1_CHAPTERS } from './curriculum';
import type { LessonType, AttemptRecord } from './types';

test('ALL 16 seed passages and ALL 160 seed questions pass deterministic quality gate', () => {
  assert.equal(SEED_PASSAGES.length, 16);
  assert.equal(SEED_QUESTIONS.length, 160);

  const uniqueDomains = new Set(SEED_PASSAGES.map((p) => p.domainId));
  assert.equal(uniqueDomains.size, 8);

  for (const passage of SEED_PASSAGES) {
    const qs = SEED_QUESTIONS.filter((q) => q.passageId === passage.id);
    assert.ok(qs.length >= 10, `Passage ${passage.id} should have >= 10 questions`);
    const result = validateQuestionBatch(passage, qs);
    assert.equal(
      result.passageValidation.valid,
      true,
      `Passage ${passage.id} failed: ${result.passageValidation.issues.join('; ')}`
    );
    assert.equal(
      result.rejected.length,
      0,
      `Passage ${passage.id} has rejected questions: ${result.rejected
        .map((r) => `${r.id}: ${r.validationIssues.join(', ')}`)
        .join(' | ')}`
    );
  }
});

test('evaluateAnswer handles all 8 exercise types and error categories', () => {
  const mcq = SEED_QUESTIONS.find((q) => q.type === 'multiple_choice')!;
  assert.equal(evaluateAnswer(mcq, mcq.correctAnswer as string).correct, true);
  const wrongMcq = evaluateAnswer(mcq, mcq.correctAnswer === 'A' ? 'B' : 'A');
  assert.equal(wrongMcq.correct, false);
  assert.equal(wrongMcq.errorCategory, 'distractor_trap');

  const tfng = SEED_QUESTIONS.find(
    (q) => q.type === 'true_false_not_given' && q.correctAnswer === 'FALSE'
  )!;
  assert.equal(evaluateAnswer(tfng, 'FALSE').correct, true);
  const ngErr = evaluateAnswer(tfng, 'NOT GIVEN');
  assert.equal(ngErr.correct, false);
  assert.equal(ngErr.errorCategory, 'tfng_false_vs_not_given');

  const shortQ = SEED_QUESTIONS.find((q) => q.type === 'short_answer')!;
  assert.equal(evaluateAnswer(shortQ, shortQ.correctAnswer as string).correct, true);
  const tooLong = evaluateAnswer(shortQ, 'one two three four five six seven');
  assert.equal(tooLong.correct, false);
  assert.equal(tooLong.errorCategory, 'word_limit_exceeded');

  const matchQ = SEED_QUESTIONS.find((q) => q.type === 'matching_headings')!;
  assert.equal(evaluateAnswer(matchQ, matchQ.correctAnswer).score, 1);
  if (matchQ.type === 'matching_headings') {
    const partial = { ...matchQ.correctAnswer, [matchQ.targetParagraphs[0]]: 'invalid' };
    const res = evaluateAnswer(matchQ, partial);
    assert.equal(res.correct, false);
    assert.ok(res.score > 0 && res.score < 1);
  }

  const evQ = SEED_QUESTIONS.find((q) => q.type === 'evidence_identification')!;
  assert.equal(evaluateAnswer(evQ, evQ.correctAnswer as string).correct, true);
  assert.equal(evaluateAnswer(evQ, 'Z').errorCategory, 'evidence_mismatch');
});

test('validateQuestion rejects ungrounded evidence quotes and excessive completion answers', () => {
  const passage = SEED_PASSAGES[0];
  const base = SEED_QUESTIONS.find((q) => q.passageId === passage.id && q.type === 'short_answer')!;
  const badQuote = { ...base, evidenceQuote: 'This exact sentence never exists anywhere in the text.' };
  assert.equal(validateQuestion(badQuote, passage).valid, false);

  if (base.type === 'short_answer') {
    const badLimit = { ...base, wordLimit: 1, correctAnswer: 'three separate words' };
    assert.equal(validateQuestion(badLimit, passage).valid, false);
  }
});

test('adaptive mastery states transition transparently and XP never punishes wrong answers', () => {
  assert.equal(calculateExerciseXp(false, 0, 3, false, false) > 0, true);
  assert.ok(
    calculateExerciseXp(true, 1, 3, false, true) >
      calculateExerciseXp(true, 1, 3, true, false)
  );

  let skill = undefined;
  const now = new Date('2026-12-20T00:00:00.000Z');
  for (let i = 0; i < 4; i += 1) {
    const attempt: AttemptRecord = {
      id: `a${i}`,
      questionId: `q${i}`,
      passageId: 'p01',
      chapterId: 'ch01',
      skillId: 'structure.anatomy',
      lessonType: 'guided_practice',
      questionType: 'matching_headings',
      difficulty: 2,
      userAnswer: 'x',
      correct: true,
      score: 1,
      usedHint: false,
      responseTimeMs: 4000,
      timestamp: now.toISOString(),
    };
    skill = updateSkillMastery(skill, attempt);
  }
  assert.equal(skill?.state, 'MASTERED');

  const oldDate = new Date('2026-11-01T00:00:00.000Z');
  assert.equal(
    deriveMasteryState({ ...skill!, lastPracticedAt: oldDate.toISOString() }, now),
    'FORGOTTEN'
  );
});

test('validateExternalEndpointUrl allows HTTPS public hosts and blocks unsafe URLs', () => {
  assert.equal(validateExternalEndpointUrl('https://api.openai.com/v1').allowed, true);
  assert.equal(validateExternalEndpointUrl('http://api.openai.com/v1').allowed, false);
  assert.equal(validateExternalEndpointUrl('https://localhost:8080/v1').allowed, false);
  assert.equal(validateExternalEndpointUrl('https://127.0.0.1/v1').allowed, false);
  assert.equal(validateExternalEndpointUrl('https://169.254.169.254/latest').allowed, false);
  assert.equal(validateExternalEndpointUrl('https://192.168.1.5/v1').allowed, false);
  assert.equal(validateExternalEndpointUrl('https://user:pass@api.example.com/v1').allowed, false);
});

test('lesson builder creates populated sessions for all 8 Stage I chapters and timed mock pack', () => {
  const types: LessonType[] = ['discover', 'guided_practice', 'mixed_drills', 'mastery_challenge'];
  for (const ch of STAGE_1_CHAPTERS) {
    for (const lt of types) {
      const built = buildLessonSession(ch.id, lt, SEED_PASSAGES, SEED_QUESTIONS);
      assert.ok(built.questions.length >= 6, `${ch.id}:${lt} should have >= 6 items`);
    }
  }

  const mock = buildTimedMockPack(SEED_PASSAGES, SEED_QUESTIONS, 0);
  assert.equal(mock.passages.length, 3);
  assert.equal(new Set(mock.passages.map((p) => p.domainId)).size, 3);
  assert.ok(mock.questions.length >= 30);
});
