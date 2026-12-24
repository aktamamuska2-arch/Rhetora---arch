import {
  COMPETENCY_META,
  CORE_COMPETENCIES,
  DEFAULT_MATRICULATION_CONFIG,
  ERROR_GUIDANCE_ID,
  LEGACY_TO_NEW_COMPETENCY,
  type MatriculationConfig,
} from './config';
import { isQuestionEligibleForDelivery, normalizeMatText } from './validation';
import type {
  CompetencyId,
  FluencyProfile,
  FluencyTrend,
  LegacyCompetencyId,
  LongitudinalLearnerMemory,
  MatActiveSession,
  MatAttemptRecord,
  MatCompetencyProfile,
  MatCycleProfileSnapshot,
  MatCycleRecord,
  MatCycleReport,
  MatDifficultyLevel,
  MatErrorCategory,
  MatMasteryStatus,
  MatQuestionItem,
  MatQuestionType,
  MatSessionSection,
  MatriculationFeedback,
  PracticeAllocationBucket,
  QuestionGenerationBlueprint,
  RecurringWeaknessPattern,
} from './types';

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : Math.round(sorted[mid]);
}

export function normalizeCompetencyId(raw: string): CompetencyId {
  if ((CORE_COMPETENCIES as string[]).includes(raw)) {
    return raw as CompetencyId;
  }
  if (raw in LEGACY_TO_NEW_COMPETENCY) {
    return LEGACY_TO_NEW_COMPETENCY[raw as LegacyCompetencyId];
  }
  return 'VOC_COL';
}

export function createInitialCompetencyProfile(competencyId: CompetencyId): MatCompetencyProfile {
  return {
    competencyId,
    currentDifficulty: 1,
    masteryStatus: 'Learning',
    accuracyPercent: null,
    validAttemptsCount: 0,
    distinctFormats: [],
    distinctContexts: [],
    accuracyTrend: [],
    medianResponseTimeMs: null,
    fluency: {
      medianResponseTimeMs: null,
      baselineMedianMs: null,
      recentMedianMs: null,
      trend: 'insufficient_data',
      consistencyScore: null,
      accuracyByFormat: {},
      medianByDifficulty: {},
    },
    consecutiveCorrect: 0,
    errorPatterns: {},
    weakConceptIds: [],
    retentionStatus: 'none',
    retentionCheck: null,
    promotionProbe: null,
    masteryHistory: [],
    lastReviewedAt: null,
  };
}

export function createAllInitialCompetencies(): Record<CompetencyId, MatCompetencyProfile> {
  return {
    VOC_COL: createInitialCompetencyProfile('VOC_COL'),
    GRAMMAR: createInitialCompetencyProfile('GRAMMAR'),
    PARAPHRASE: createInitialCompetencyProfile('PARAPHRASE'),
    COHESION: createInitialCompetencyProfile('COHESION'),
    MAIN_IDEA: createInitialCompetencyProfile('MAIN_IDEA'),
    SCAN_EVIDENCE: createInitialCompetencyProfile('SCAN_EVIDENCE'),
    INFERENCE_CRIT: createInitialCompetencyProfile('INFERENCE_CRIT'),
    APPLIED_COMM: createInitialCompetencyProfile('APPLIED_COMM'),
  };
}

export function createInitialCycle(
  userId: string,
  cycleNumber = 1,
  nowIso = new Date().toISOString()
): MatCycleRecord {
  return {
    cycleId: `mat-cycle-${cycleNumber}-${Date.now()}`,
    userId,
    cycleNumber,
    cycleStatus: cycleNumber === 1 ? 'diagnostic_pending' : 'active',
    targetCompetencies: [...CORE_COMPETENCIES],
    startDate: nowIso,
    completionDate: null,
    baselineProfile: null,
    finalProfile: null,
    report: null,
  };
}

export function classifyMatError(question: MatQuestionItem, userAnswer: string): MatErrorCategory {
  if (!userAnswer.trim()) return 'incomplete_answer';
  if (question.commonErrorCategory) {
    return question.commonErrorCategory;
  }
  if (question.questionType === 'sentence_completion' && (!question.options || question.options.length === 0)) {
    return 'spelling_or_form';
  }
  switch (question.competencyId) {
    case 'VOC_COL':
      return question.questionType === 'collocation_matching'
        ? 'collocation_mismatch'
        : question.questionType === 'synonym_selection'
          ? 'false_synonym'
          : 'nuance_confusion';
    case 'GRAMMAR':
      return 'grammar_agreement';
    case 'PARAPHRASE':
      return 'nuance_confusion';
    case 'COHESION':
      return question.questionType === 'reference_tracking'
        ? 'reference_ambiguity'
        : 'cohesion_mismatch';
    case 'MAIN_IDEA':
    case 'SCAN_EVIDENCE':
      return 'context_missed';
    case 'INFERENCE_CRIT':
      return 'overgeneralization';
    case 'APPLIED_COMM':
      return 'register_mismatch';
    default:
      return 'distractor_trap';
  }
}

export function evaluateMatriculationAnswer(
  question: MatQuestionItem,
  rawAnswer: string
): {
  correct: boolean;
  errorCategory?: MatErrorCategory;
  userAnswerDisplay: string;
  correctAnswerDisplay: string;
  distractorNoteId?: string;
} {
  const trimmed = rawAnswer.trim();
  if (question.options && question.options.length > 0) {
    const selectedId = trimmed.toUpperCase();
    const correctId = question.correctAnswer.toUpperCase();
    const correct = selectedId === correctId;
    const selectedOpt = question.options.find((o) => o.id.toUpperCase() === selectedId);
    const correctOpt = question.options.find((o) => o.id.toUpperCase() === correctId);
    return {
      correct,
      errorCategory: correct ? undefined : classifyMatError(question, selectedId),
      userAnswerDisplay: selectedOpt ? `${selectedOpt.id}. ${selectedOpt.text}` : trimmed || '—',
      correctAnswerDisplay: correctOpt ? `${correctOpt.id}. ${correctOpt.text}` : correctId,
      distractorNoteId: !correct ? question.distractorNotesId?.[selectedId] : undefined,
    };
  }

  // Controlled free-text normalization with explicit accepted variants
  const normUser = normalizeMatText(trimmed);
  const candidates = [question.correctAnswer, ...(question.acceptedAnswers ?? [])].map(
    normalizeMatText
  );
  const correct = normUser.length > 0 && candidates.includes(normUser);
  return {
    correct,
    errorCategory: correct ? undefined : classifyMatError(question, trimmed),
    userAnswerDisplay: trimmed || '—',
    correctAnswerDisplay: question.correctAnswer,
  };
}

export function computeProcessingFluency(attempts: MatAttemptRecord[]): FluencyProfile {
  const valid = attempts.filter((a) => !a.invalidated && a.responseTimeMs > 0);
  const times = valid.map((a) => a.responseTimeMs);
  const medianResponseTimeMs = computeMedian(times);

  let baselineMedianMs: number | null = null;
  let recentMedianMs: number | null = null;
  let trend: FluencyTrend = 'insufficient_data';

  if (valid.length >= 6) {
    const split = Math.floor(valid.length / 2);
    baselineMedianMs = computeMedian(valid.slice(0, split).map((a) => a.responseTimeMs));
    recentMedianMs = computeMedian(valid.slice(split).map((a) => a.responseTimeMs));
    if (baselineMedianMs && recentMedianMs) {
      const ratio = recentMedianMs / baselineMedianMs;
      if (ratio <= 0.88) trend = 'improving';
      else if (ratio >= 1.15) trend = 'slowing';
      else trend = 'steady';
    }
  } else if (valid.length >= 3) {
    baselineMedianMs = computeMedian(valid.slice(0, 2).map((a) => a.responseTimeMs));
    recentMedianMs = computeMedian(valid.slice(-2).map((a) => a.responseTimeMs));
    trend = 'steady';
  }

  let consistencyScore: number | null = null;
  if (times.length >= 3 && medianResponseTimeMs && medianResponseTimeMs > 0) {
    const deviations = times.map((t) => Math.abs(t - medianResponseTimeMs));
    const mad = computeMedian(deviations) ?? 0;
    consistencyScore = Math.max(0, Math.min(100, Math.round((1 - mad / medianResponseTimeMs) * 100)));
  }

  const accuracyByFormat: FluencyProfile['accuracyByFormat'] = {};
  for (const a of valid) {
    const bucket = accuracyByFormat[a.questionType] ?? { correct: 0, total: 0, accuracy: 0 };
    bucket.total += 1;
    if (a.correctness) bucket.correct += 1;
    bucket.accuracy = Math.round((bucket.correct / bucket.total) * 100);
    accuracyByFormat[a.questionType] = bucket;
  }

  const byDiff: Partial<Record<MatDifficultyLevel, number[]>> = {};
  for (const a of valid) {
    const arr = byDiff[a.difficultyLevel] ?? [];
    arr.push(a.responseTimeMs);
    byDiff[a.difficultyLevel] = arr;
  }
  const medianByDifficulty: FluencyProfile['medianByDifficulty'] = {};
  for (const [lvl, arr] of Object.entries(byDiff)) {
    const med = computeMedian(arr);
    if (med !== null) {
      medianByDifficulty[Number(lvl) as MatDifficultyLevel] = med;
    }
  }

  return {
    medianResponseTimeMs,
    baselineMedianMs,
    recentMedianMs,
    trend,
    consistencyScore,
    accuracyByFormat,
    medianByDifficulty,
  };
}

export function getDeliveredQuestionIdsForUser(
  attempts: MatAttemptRecord[],
  userId: string
): Set<string> {
  const delivered = new Set<string>();
  for (const a of attempts) {
    if (a.userId === userId) {
      delivered.add(a.questionId);
    }
  }
  return delivered;
}

export function getUnusedApprovedQuestions(
  pool: MatQuestionItem[],
  deliveredIds: Set<string>,
  competencyId?: CompetencyId,
  difficultyLevel?: MatDifficultyLevel
): MatQuestionItem[] {
  return pool.filter((q) => {
    if (!isQuestionEligibleForDelivery(q)) return false;
    if (deliveredIds.has(q.questionId)) return false;
    if (competencyId && q.competencyId !== competencyId) return false;
    if (difficultyLevel && q.difficultyLevel !== difficultyLevel) return false;
    return true;
  });
}

export function computeCompetencyMasteryStatus(input: {
  validAttempts: MatAttemptRecord[];
  currentProfile: MatCompetencyProfile;
  unusedAvailableCount: number;
  config?: MatriculationConfig;
  nowMs?: number;
}): {
  status: MatMasteryStatus;
  accuracyPercent: number | null;
  distinctFormats: MatQuestionType[];
  distinctContexts: string[];
  meetsProvisional: boolean;
} {
  const cfg = input.config ?? DEFAULT_MATRICULATION_CONFIG;
  const nowMs = input.nowMs ?? Date.now();
  const valid = input.validAttempts.filter((a) => !a.invalidated);

  // Deduplicate by questionId (strict unique sample)
  const uniqueMap = new Map<string, MatAttemptRecord>();
  for (const a of valid) {
    if (!uniqueMap.has(a.questionId)) uniqueMap.set(a.questionId, a);
  }
  const uniqueAttempts = Array.from(uniqueMap.values());

  const total = uniqueAttempts.length;
  const correctCount = uniqueAttempts.filter((a) => a.correctness).length;
  const accuracyPercent = total > 0 ? Math.round((correctCount / total) * 100) : null;
  const distinctFormats = Array.from(new Set(uniqueAttempts.map((a) => a.questionType)));
  const distinctContexts = Array.from(new Set(uniqueAttempts.map((a) => a.contextCategory)));

  const meetsProvisional =
    total >= cfg.provisionalMinValidSamples &&
    (accuracyPercent ?? 0) >= cfg.provisionalAccuracyThreshold &&
    distinctFormats.length >= cfg.provisionalMinFormats &&
    distinctContexts.length >= cfg.provisionalMinContexts;

  // Never mistake an empty/exhausted pool for mastery!
  if (
    !meetsProvisional &&
    total < cfg.provisionalMinValidSamples &&
    input.unusedAvailableCount === 0
  ) {
    return {
      status: 'Insufficient Item Coverage',
      accuracyPercent,
      distinctFormats,
      distinctContexts,
      meetsProvisional: false,
    };
  }

  // Confirmed Mastery holds once delayed retention check passed.
  if (input.currentProfile.retentionStatus === 'passed') {
    return {
      status: 'Confirmed Mastery',
      accuracyPercent,
      distinctFormats,
      distinctContexts,
      meetsProvisional: true,
    };
  }

  if (meetsProvisional) {
    const dueMs = input.currentProfile.retentionCheck
      ? Date.parse(input.currentProfile.retentionCheck.dueAt)
      : NaN;
    if (
      input.currentProfile.retentionStatus === 'due' ||
      (input.currentProfile.retentionStatus === 'scheduled' && !Number.isNaN(dueMs) && nowMs >= dueMs)
    ) {
      return {
        status: 'Retention Review',
        accuracyPercent,
        distinctFormats,
        distinctContexts,
        meetsProvisional: true,
      };
    }
    return {
      status: 'Provisional Mastery',
      accuracyPercent,
      distinctFormats,
      distinctContexts,
      meetsProvisional: true,
    };
  }

  if (total >= 3 && (accuracyPercent ?? 0) >= 55) {
    return {
      status: 'Developing',
      accuracyPercent,
      distinctFormats,
      distinctContexts,
      meetsProvisional: false,
    };
  }

  return {
    status: 'Learning',
    accuracyPercent,
    distinctFormats,
    distinctContexts,
    meetsProvisional: false,
  };
}

export function buildRollingAccuracyTrend(attempts: MatAttemptRecord[], windowSize = 5): number[] {
  const valid = attempts.filter((a) => !a.invalidated);
  if (valid.length === 0) return [];
  const trend: number[] = [];
  for (let i = 0; i < valid.length; i += 1) {
    const slice = valid.slice(Math.max(0, i - windowSize + 1), i + 1);
    const pct = Math.round((slice.filter((a) => a.correctness).length / slice.length) * 100);
    trend.push(pct);
  }
  return trend.slice(-12);
}

export function processMatriculationAttempt(input: {
  question: MatQuestionItem;
  userAnswer: string;
  responseTimeMs: number;
  sessionId: string;
  sessionKind: MatActiveSession['sessionKind'];
  bucket?: PracticeAllocationBucket;
  userId: string;
  cycleId: string;
  existingAttempts: MatAttemptRecord[];
  currentProfile: MatCompetencyProfile;
  questionPool: MatQuestionItem[];
  config?: MatriculationConfig;
  nowIso?: string;
}): {
  attempt: MatAttemptRecord;
  updatedProfile: MatCompetencyProfile;
  feedback: MatriculationFeedback;
  isDuplicateSubmission: boolean;
} {
  const cfg = input.config ?? DEFAULT_MATRICULATION_CONFIG;
  const nowIso = input.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  const duplicate = input.existingAttempts.find(
    (a) =>
      a.userId === input.userId &&
      a.sessionId === input.sessionId &&
      a.questionId === input.question.questionId
  );
  if (duplicate) {
    const evalDup = evaluateMatriculationAnswer(input.question, duplicate.answer);
    return {
      attempt: duplicate,
      updatedProfile: input.currentProfile,
      isDuplicateSubmission: true,
      feedback: {
        correct: duplicate.correctness,
        correctAnswerDisplay: evalDup.correctAnswerDisplay,
        userAnswerDisplay: evalDup.userAnswerDisplay,
        explanationId: input.question.explanationId,
        distractorNoteId: evalDup.distractorNoteId,
        exampleEn: input.question.exampleEn,
        errorCategory: duplicate.errorCategory,
        errorGuidanceId: duplicate.errorCategory
          ? ERROR_GUIDANCE_ID[duplicate.errorCategory]
          : undefined,
      },
    };
  }

  const evalRes = evaluateMatriculationAnswer(input.question, input.userAnswer);
  const safeRt = Math.max(0, Math.round(Number(input.responseTimeMs) || 0));

  const isProbeAttempt =
    input.sessionKind === 'probe' ||
    Boolean(
      input.currentProfile.promotionProbe?.active &&
        input.currentProfile.promotionProbe.questionIds.includes(input.question.questionId)
    );
  const isRetentionAttempt =
    input.sessionKind === 'retention' ||
    Boolean(
      input.currentProfile.retentionCheck &&
        input.currentProfile.retentionCheck.questionIds.includes(input.question.questionId)
    );

  const attempt: MatAttemptRecord = {
    attemptId: `mat-att-${input.sessionId}-${input.question.questionId}`,
    userId: input.userId,
    cycleId: input.cycleId,
    sessionId: input.sessionId,
    sessionKind: input.sessionKind,
    bucket: input.bucket,
    questionId: input.question.questionId,
    competencyId: input.question.competencyId,
    conceptIds: [...input.question.conceptIds],
    difficultyLevel: input.question.difficultyLevel,
    questionType: input.question.questionType,
    contextCategory: input.question.contextCategory,
    answer: input.userAnswer.trim(),
    correctness: evalRes.correct,
    responseTimeMs: safeRt,
    errorCategory: evalRes.errorCategory,
    attemptedAt: nowIso,
    isProbeAttempt,
    isRetentionAttempt,
    invalidated: input.question.lifecycleStatus === 'quarantined',
  };

  const allCompAttempts = [
    ...input.existingAttempts.filter(
      (a) => a.userId === input.userId && a.competencyId === input.question.competencyId
    ),
    attempt,
  ];
  const deliveredAfter = getDeliveredQuestionIdsForUser(
    [...input.existingAttempts, attempt],
    input.userId
  );

  let currentDifficulty = input.currentProfile.currentDifficulty;
  let consecutiveCorrect = input.currentProfile.consecutiveCorrect;
  let promotionProbe = input.currentProfile.promotionProbe
    ? { ...input.currentProfile.promotionProbe }
    : null;
  let retentionStatus = input.currentProfile.retentionStatus;
  let retentionCheck = input.currentProfile.retentionCheck
    ? { ...input.currentProfile.retentionCheck }
    : null;

  let probeTriggered = false;
  let probeOutcome: MatriculationFeedback['probeOutcome'];
  let promotedTo: MatDifficultyLevel | undefined;
  let retentionOutcome: MatriculationFeedback['retentionOutcome'];

  const errorPatterns = { ...input.currentProfile.errorPatterns };
  const weakConceptSet = new Set(input.currentProfile.weakConceptIds);

  if (!attempt.invalidated) {
    if (evalRes.correct) {
      consecutiveCorrect += 1;
      for (const cid of attempt.conceptIds) {
        const recentConcept = allCompAttempts.filter(
          (a) => !a.invalidated && a.conceptIds.includes(cid)
        );
        const lastTwo = recentConcept.slice(-2);
        if (lastTwo.length >= 2 && lastTwo.every((a) => a.correctness)) {
          weakConceptSet.delete(cid);
        }
      }
    } else {
      consecutiveCorrect = 0;
      if (evalRes.errorCategory) {
        errorPatterns[evalRes.errorCategory] = (errorPatterns[evalRes.errorCategory] ?? 0) + 1;
      }
      for (const cid of attempt.conceptIds) {
        weakConceptSet.add(cid);
      }
    }

    if (isProbeAttempt && promotionProbe?.active) {
      if (!promotionProbe.answeredIds.includes(attempt.questionId)) {
        promotionProbe.answeredIds = [...promotionProbe.answeredIds, attempt.questionId];
        if (evalRes.correct) promotionProbe.correctCount += 1;
      }
      if (promotionProbe.answeredIds.length >= cfg.probeQuestionCount) {
        if (promotionProbe.correctCount >= cfg.probePassRequired) {
          currentDifficulty = promotionProbe.targetDifficulty;
          promotedTo = currentDifficulty;
          probeOutcome = 'passed';
        } else {
          probeOutcome = 'failed';
        }
        consecutiveCorrect = 0;
        promotionProbe = null;
      } else {
        probeOutcome = 'in_progress';
      }
    } else if (
      evalRes.correct &&
      consecutiveCorrect >= cfg.promotionStreakRequired &&
      currentDifficulty < 5 &&
      !promotionProbe?.active
    ) {
      const nextDiff = Math.min(5, currentDifficulty + 1) as MatDifficultyLevel;
      const probeCandidates = getUnusedApprovedQuestions(
        input.questionPool,
        deliveredAfter,
        input.question.competencyId,
        nextDiff
      ).slice(0, cfg.probeQuestionCount);

      if (probeCandidates.length >= cfg.probeQuestionCount) {
        promotionProbe = {
          active: true,
          targetDifficulty: nextDiff,
          questionIds: probeCandidates.map((q) => q.questionId),
          answeredIds: [],
          correctCount: 0,
          startedAt: nowIso,
        };
        probeTriggered = true;
      }
    }

    if (isRetentionAttempt && retentionCheck) {
      if (!retentionCheck.answeredIds.includes(attempt.questionId)) {
        retentionCheck.answeredIds = [...retentionCheck.answeredIds, attempt.questionId];
        if (evalRes.correct) retentionCheck.correctCount += 1;
      }
      if (retentionCheck.answeredIds.length >= retentionCheck.questionIds.length) {
        const retAcc = (retentionCheck.correctCount / retentionCheck.questionIds.length) * 100;
        if (retAcc >= cfg.retentionAccuracyThreshold) {
          retentionStatus = 'passed';
          retentionCheck.lastOutcome = 'passed';
          retentionOutcome = 'passed';
        } else {
          retentionStatus = 'failed';
          retentionCheck.lastOutcome = 'failed';
          retentionOutcome = 'failed';
          retentionCheck = null;
        }
      }
    }
  }

  const unusedForComp = getUnusedApprovedQuestions(
    input.questionPool,
    deliveredAfter,
    input.question.competencyId
  );

  const interimProfile: MatCompetencyProfile = {
    ...input.currentProfile,
    currentDifficulty,
    consecutiveCorrect,
    promotionProbe,
    retentionStatus,
    retentionCheck,
    errorPatterns,
    weakConceptIds: Array.from(weakConceptSet),
  };

  const masteryEval = computeCompetencyMasteryStatus({
    validAttempts: allCompAttempts,
    currentProfile: interimProfile,
    unusedAvailableCount: unusedForComp.length,
    config: cfg,
    nowMs,
  });

  let nextStatus = masteryEval.status;
  if (
    masteryEval.meetsProvisional &&
    retentionStatus !== 'passed' &&
    retentionStatus !== 'scheduled' &&
    retentionStatus !== 'due'
  ) {
    const retentionPool = unusedForComp.slice(0, cfg.retentionQuestionCount);
    if (retentionPool.length >= cfg.retentionQuestionCount) {
      retentionStatus = 'scheduled';
      retentionCheck = {
        scheduledAt: nowIso,
        dueAt: new Date(nowMs + cfg.retentionDelayMs).toISOString(),
        questionIds: retentionPool.map((q) => q.questionId),
        answeredIds: [],
        correctCount: 0,
      };
    }
  }

  if (retentionOutcome === 'failed') {
    nextStatus = 'Developing';
  }

  const fluency = computeProcessingFluency(allCompAttempts);
  const masteryHistory = [...input.currentProfile.masteryHistory];
  let masteryChangedTo: MatMasteryStatus | undefined;
  if (nextStatus !== input.currentProfile.masteryStatus) {
    masteryChangedTo = nextStatus;
    masteryHistory.push({
      status: nextStatus,
      difficulty: currentDifficulty,
      accuracy: masteryEval.accuracyPercent,
      recordedAt: nowIso,
      note:
        retentionOutcome === 'failed'
          ? 'Cek retensi belum mencapai ambang; kembali ke penguatan tanpa menghapus riwayat.'
          : promotedTo
            ? `Naik ke Level ${promotedTo} setelah lulus probe promosi.`
            : `Status berubah ke ${nextStatus}.`,
    });
  }

  const updatedProfile: MatCompetencyProfile = {
    ...interimProfile,
    masteryStatus: nextStatus,
    accuracyPercent: masteryEval.accuracyPercent,
    validAttemptsCount: allCompAttempts.filter((a) => !a.invalidated).length,
    distinctFormats: masteryEval.distinctFormats,
    distinctContexts: masteryEval.distinctContexts,
    accuracyTrend: buildRollingAccuracyTrend(allCompAttempts),
    medianResponseTimeMs: fluency.medianResponseTimeMs,
    fluency,
    retentionStatus,
    retentionCheck,
    masteryHistory,
    lastReviewedAt: nowIso,
  };

  return {
    attempt,
    updatedProfile,
    isDuplicateSubmission: false,
    feedback: {
      correct: evalRes.correct,
      correctAnswerDisplay: evalRes.correctAnswerDisplay,
      userAnswerDisplay: evalRes.userAnswerDisplay,
      explanationId: input.question.explanationId,
      distractorNoteId: evalRes.distractorNoteId,
      exampleEn: input.question.exampleEn,
      errorCategory: evalRes.errorCategory,
      errorGuidanceId: evalRes.errorCategory
        ? ERROR_GUIDANCE_ID[evalRes.errorCategory]
        : undefined,
      probeTriggered,
      probeOutcome,
      promotedTo,
      masteryChangedTo,
      retentionOutcome,
    },
  };
}

export function buildProfileSnapshot(
  competencies: Record<CompetencyId, MatCompetencyProfile>,
  nowIso = new Date().toISOString()
): MatCycleProfileSnapshot {
  const out = {} as MatCycleProfileSnapshot['competencies'];
  for (const id of CORE_COMPETENCIES) {
    const c = competencies[id] ?? createInitialCompetencyProfile(id);
    out[id] = {
      difficulty: c.currentDifficulty,
      masteryStatus: c.masteryStatus,
      accuracyPercent: c.accuracyPercent,
      medianResponseTimeMs: c.medianResponseTimeMs,
      validAttemptsCount: c.validAttemptsCount,
    };
  }
  return { capturedAt: nowIso, competencies: out };
}

export function createDiagnosticSession(input: {
  userId: string;
  cycleId: string;
  questionPool: MatQuestionItem[];
  attempts: MatAttemptRecord[];
  config?: MatriculationConfig;
  nowIso?: string;
}): MatActiveSession {
  const cfg = input.config ?? DEFAULT_MATRICULATION_CONFIG;
  const nowIso = input.nowIso ?? new Date().toISOString();
  const delivered = getDeliveredQuestionIdsForUser(input.attempts, input.userId);
  const perComp = Math.max(2, Math.floor(cfg.diagnosticTargetSize / CORE_COMPETENCIES.length));

  const sections: MatSessionSection[] = [];
  const questionIds: string[] = [];
  const bucketByQuestionId: Record<string, PracticeAllocationBucket> = {};

  for (const compId of CORE_COMPETENCIES) {
    const candidates = getUnusedApprovedQuestions(input.questionPool, delivered, compId);
    const picked: MatQuestionItem[] = [];
    const targetDiffs: MatDifficultyLevel[] = [1, 2, 3, 4, 5];
    for (const d of targetDiffs) {
      if (picked.length >= perComp) break;
      const match =
        candidates.find(
          (q) =>
            q.difficultyLevel === d &&
            !picked.some((p) => p.questionId === q.questionId) &&
            !picked.some((p) => p.questionType === q.questionType)
        ) ??
        candidates.find(
          (q) => q.difficultyLevel === d && !picked.some((p) => p.questionId === q.questionId)
        );
      if (match) picked.push(match);
    }
    for (const q of candidates) {
      if (picked.length >= perComp) break;
      if (!picked.some((p) => p.questionId === q.questionId)) picked.push(q);
    }

    if (picked.length > 0) {
      const ids = picked.map((q) => q.questionId);
      sections.push({
        competencyId: compId,
        title: `${COMPETENCY_META[compId].sectionLabel}: ${COMPETENCY_META[compId].nameEn}`,
        questionIds: ids,
      });
      for (const id of ids) {
        questionIds.push(id);
        bucketByQuestionId[id] = 'targeted';
      }
    }
  }

  return {
    sessionId: `mat-diag-${Date.now()}`,
    userId: input.userId,
    cycleId: input.cycleId,
    sessionKind: 'diagnostic',
    title: 'Diagnostik Awal Matrikulasi',
    sections,
    questionIds,
    bucketByQuestionId,
    currentIndex: 0,
    answeredAttemptIds: [],
    startedAt: nowIso,
    updatedAt: nowIso,
    completedAt: null,
    status: 'in_progress',
  };
}

export function selectAdaptiveSession(input: {
  userId: string;
  cycleId: string;
  questionPool: MatQuestionItem[];
  attempts: MatAttemptRecord[];
  competencies: Record<CompetencyId, MatCompetencyProfile>;
  focusCompetencyId?: CompetencyId;
  sessionSize?: number;
  config?: MatriculationConfig;
  nowIso?: string;
}): MatActiveSession {
  const cfg = input.config ?? DEFAULT_MATRICULATION_CONFIG;
  const nowIso = input.nowIso ?? new Date().toISOString();
  const targetSize = input.sessionSize ?? cfg.defaultSessionSize;
  const delivered = getDeliveredQuestionIdsForUser(input.attempts, input.userId);
  const usedThisSession = new Set<string>();
  const bucketByQuestionId: Record<string, PracticeAllocationBucket> = {};
  const picked: MatQuestionItem[] = [];

  const pushUnique = (q: MatQuestionItem | undefined, bucket: PracticeAllocationBucket) => {
    if (!q || delivered.has(q.questionId) || usedThisSession.has(q.questionId)) return false;
    usedThisSession.add(q.questionId);
    picked.push(q);
    bucketByQuestionId[q.questionId] = bucket;
    return true;
  };

  const orderedComps = [...CORE_COMPETENCIES].sort((a, b) => {
    if (input.focusCompetencyId === a) return -1;
    if (input.focusCompetencyId === b) return 1;
    const pa = input.competencies[a];
    const pb = input.competencies[b];
    const doneA = pa.masteryStatus === 'Confirmed Mastery' ? 1 : 0;
    const doneB = pb.masteryStatus === 'Confirmed Mastery' ? 1 : 0;
    if (doneA !== doneB) return doneA - doneB;
    const accA = pa.accuracyPercent ?? -1;
    const accB = pb.accuracyPercent ?? -1;
    return accA - accB;
  });

  // Step 1: Respect any active Promotion Probe questions first
  for (const compId of orderedComps) {
    const probe = input.competencies[compId].promotionProbe;
    if (probe?.active) {
      for (const qid of probe.questionIds) {
        if (probe.answeredIds.includes(qid)) continue;
        const found = input.questionPool.find(
          (q) => q.questionId === qid && isQuestionEligibleForDelivery(q)
        );
        pushUnique(found, 'progression');
      }
    }
  }

  const targetedQuota = Math.round(targetSize * cfg.allocationRatios.targeted);
  const progressionQuota = Math.round(targetSize * cfg.allocationRatios.progression);
  const retentionQuota = Math.max(0, targetSize - targetedQuota - progressionQuota);

  const pickBest = (
    compId: CompetencyId,
    preferredDifficulty: MatDifficultyLevel,
    preferWeakConcept: boolean
  ): MatQuestionItem | undefined => {
    const candidates = getUnusedApprovedQuestions(input.questionPool, delivered, compId).filter(
      (q) => !usedThisSession.has(q.questionId)
    );
    if (candidates.length === 0) return undefined;
    const weakSet = new Set(input.competencies[compId].weakConceptIds);
    const seenFormats = new Set(picked.filter((p) => p.competencyId === compId).map((p) => p.questionType));
    const seenDomains = new Set(picked.filter((p) => p.competencyId === compId).map((p) => p.primaryDomain));
    const sorted = [...candidates].sort((a, b) => {
      const aWeak = preferWeakConcept && a.conceptIds.some((c) => weakSet.has(c)) ? 1 : 0;
      const bWeak = preferWeakConcept && b.conceptIds.some((c) => weakSet.has(c)) ? 1 : 0;
      if (aWeak !== bWeak) return bWeak - aWeak;
      const aDist = Math.abs(a.difficultyLevel - preferredDifficulty);
      const bDist = Math.abs(b.difficultyLevel - preferredDifficulty);
      if (aDist !== bDist) return aDist - bDist;
      // Encourage format & domain variety within a focused session
      const aNovel = (seenFormats.has(a.questionType) ? 0 : 1) + (seenDomains.has(a.primaryDomain) ? 0 : 1);
      const bNovel = (seenFormats.has(b.questionType) ? 0 : 1) + (seenDomains.has(b.primaryDomain) ? 0 : 1);
      if (aNovel !== bNovel) return bNovel - aNovel;
      return a.questionId.localeCompare(b.questionId);
    });
    return sorted[0];
  };

  // Step 2: Targeted practice (60%)
  let targetedAdded = 0;
  for (
    let round = 0;
    round < targetSize && targetedAdded < targetedQuota && picked.length < targetSize;
    round += 1
  ) {
    let addedInRound = false;
    for (const compId of orderedComps) {
      if (targetedAdded >= targetedQuota || picked.length >= targetSize) break;
      if (input.focusCompetencyId && compId !== input.focusCompetencyId) continue;
      const q = pickBest(compId, input.competencies[compId].currentDifficulty, true);
      if (pushUnique(q, 'targeted')) {
        targetedAdded += 1;
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  // Step 3: Progression (25%)
  let progAdded = 0;
  for (
    let round = 0;
    round < targetSize && progAdded < progressionQuota && picked.length < targetSize;
    round += 1
  ) {
    let addedInRound = false;
    for (const compId of orderedComps) {
      if (progAdded >= progressionQuota || picked.length >= targetSize) break;
      if (input.focusCompetencyId && compId !== input.focusCompetencyId) continue;
      const nextDiff = Math.min(5, input.competencies[compId].currentDifficulty + 1) as MatDifficultyLevel;
      const q = pickBest(compId, nextDiff, false);
      if (pushUnique(q, 'progression')) {
        progAdded += 1;
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  // Step 4: Retention (15%)
  let retAdded = 0;
  for (
    let round = 0;
    round < targetSize && retAdded < retentionQuota && picked.length < targetSize;
    round += 1
  ) {
    let addedInRound = false;
    for (const compId of orderedComps) {
      if (retAdded >= retentionQuota || picked.length >= targetSize) break;
      if (input.focusCompetencyId && compId !== input.focusCompetencyId) continue;
      const retDiff = Math.max(1, input.competencies[compId].currentDifficulty) as MatDifficultyLevel;
      const q = pickBest(compId, retDiff, false);
      if (pushUnique(q, 'retention')) {
        retAdded += 1;
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  // Step 5: Fill remaining capacity cleanly without repeating delivered questions
  for (const compId of orderedComps) {
    while (picked.length < targetSize) {
      const q = pickBest(compId, input.competencies[compId].currentDifficulty, false);
      if (!q) break;
      if (!pushUnique(q, 'targeted')) break;
    }
  }

  const sections: MatSessionSection[] = [];
  for (const compId of orderedComps) {
    const ids = picked.filter((q) => q.competencyId === compId).map((q) => q.questionId);
    if (ids.length > 0) {
      sections.push({
        competencyId: compId,
        title: `${COMPETENCY_META[compId].sectionLabel}: ${COMPETENCY_META[compId].nameEn}`,
        questionIds: ids,
      });
    }
  }

  const orderedQuestionIds = sections.flatMap((s) => s.questionIds);
  const title = input.focusCompetencyId
    ? `Latihan Fokus · ${COMPETENCY_META[input.focusCompetencyId].nameId}`
    : 'Sesi Adaptif Matrikulasi';

  return {
    sessionId: `mat-sess-${Date.now()}`,
    userId: input.userId,
    cycleId: input.cycleId,
    sessionKind: 'practice',
    title,
    sections,
    questionIds: orderedQuestionIds,
    bucketByQuestionId,
    currentIndex: 0,
    answeredAttemptIds: [],
    startedAt: nowIso,
    updatedAt: nowIso,
    completedAt: null,
    status: 'in_progress',
  };
}

export function createRetentionOrProbeSession(input: {
  userId: string;
  cycleId: string;
  competencyId: CompetencyId;
  kind: 'retention' | 'probe';
  profile: MatCompetencyProfile;
  questionPool: MatQuestionItem[];
  attempts: MatAttemptRecord[];
  config?: MatriculationConfig;
  nowIso?: string;
}): MatActiveSession | null {
  const cfg = input.config ?? DEFAULT_MATRICULATION_CONFIG;
  const nowIso = input.nowIso ?? new Date().toISOString();
  const delivered = getDeliveredQuestionIdsForUser(input.attempts, input.userId);
  const requiredIds =
    input.kind === 'probe'
      ? input.profile.promotionProbe?.questionIds ?? []
      : input.profile.retentionCheck?.questionIds ?? [];

  let selected = requiredIds
    .map((id) => input.questionPool.find((q) => q.questionId === id && isQuestionEligibleForDelivery(q)))
    .filter((q): q is MatQuestionItem => Boolean(q) && !delivered.has(q!.questionId));

  const targetCount = input.kind === 'probe' ? cfg.probeQuestionCount : cfg.retentionQuestionCount;
  if (selected.length < targetCount) {
    const targetDiff =
      input.kind === 'probe'
        ? (input.profile.promotionProbe?.targetDifficulty ??
            (Math.min(5, input.profile.currentDifficulty + 1) as MatDifficultyLevel))
        : input.profile.currentDifficulty;
    const extras = getUnusedApprovedQuestions(
      input.questionPool,
      delivered,
      input.competencyId,
      targetDiff
    ).filter((q) => !selected.some((s) => s.questionId === q.questionId));
    selected = [...selected, ...extras].slice(0, targetCount);
  }

  if (selected.length === 0) return null;

  const ids = selected.map((q) => q.questionId);
  const bucketByQuestionId: Record<string, PracticeAllocationBucket> = {};
  for (const id of ids) {
    bucketByQuestionId[id] = input.kind === 'probe' ? 'progression' : 'retention';
  }

  return {
    sessionId: `mat-${input.kind}-${Date.now()}`,
    userId: input.userId,
    cycleId: input.cycleId,
    sessionKind: input.kind,
    title:
      input.kind === 'probe'
        ? `Uji Promosi · ${COMPETENCY_META[input.competencyId].nameId}`
        : `Cek Retensi · ${COMPETENCY_META[input.competencyId].nameId}`,
    sections: [
      {
        competencyId: input.competencyId,
        title: `${COMPETENCY_META[input.competencyId].sectionLabel}: ${COMPETENCY_META[input.competencyId].nameEn}`,
        questionIds: ids,
      },
    ],
    questionIds: ids,
    bucketByQuestionId,
    currentIndex: 0,
    answeredAttemptIds: [],
    startedAt: nowIso,
    updatedAt: nowIso,
    completedAt: null,
    status: 'in_progress',
  };
}

const QUESTION_TYPES_BY_CLUSTER: Record<CompetencyId, MatQuestionType[]> = {
  VOC_COL: ['contextual_vocabulary', 'collocation_matching', 'synonym_selection', 'sentence_completion'],
  GRAMMAR: ['sentence_completion', 'error_identification', 'meaning_in_context', 'quick_response'],
  PARAPHRASE: ['paraphrase_selection', 'expression_recognition', 'meaning_in_context'],
  COHESION: ['reference_tracking', 'transition_choice', 'sentence_completion'],
  MAIN_IDEA: ['main_idea_heading', 'contextual_interpretation'],
  SCAN_EVIDENCE: ['evidence_locating', 'meaning_in_context'],
  INFERENCE_CRIT: ['contextual_interpretation', 'meaning_in_context', 'evidence_locating'],
  APPLIED_COMM: ['best_response', 'sentence_ordering', 'error_identification', 'expression_recognition'],
};

export function detectLowWatermarkBlueprints(input: {
  userId: string;
  questionPool: MatQuestionItem[];
  attempts: MatAttemptRecord[];
  competencies: Record<CompetencyId, MatCompetencyProfile>;
  learnerMemory?: LongitudinalLearnerMemory;
  config?: MatriculationConfig;
}): QuestionGenerationBlueprint[] {
  const cfg = input.config ?? DEFAULT_MATRICULATION_CONFIG;
  const delivered = getDeliveredQuestionIdsForUser(input.attempts, input.userId);
  const blueprints: QuestionGenerationBlueprint[] = [];

  for (const compId of CORE_COMPETENCIES) {
    const profile = input.competencies[compId] ?? createInitialCompetencyProfile(compId);
    const unused = getUnusedApprovedQuestions(input.questionPool, delivered, compId);
    const unusedAtLevel = unused.filter((q) => q.difficultyLevel === profile.currentDifficulty);

    if (unusedAtLevel.length < cfg.lowWatermarkThreshold || unused.length < cfg.lowWatermarkThreshold) {
      const targetConcepts =
        profile.weakConceptIds.length > 0
          ? profile.weakConceptIds.slice(0, 4)
          : [`${compId.toLowerCase()}.reinforce_${profile.currentDifficulty}`];
      const topError = Object.entries(profile.errorPatterns).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0];

      const reason = topError
        ? `Sisa soal Level ${profile.currentDifficulty} tinggal ${unusedAtLevel.length} (< ${cfg.lowWatermarkThreshold}); prioritas pola kesalahan ${topError}.`
        : `Sisa soal belum terpakai tinggal ${unused.length} (< ${cfg.lowWatermarkThreshold}).`;

      blueprints.push({
        competencyId: compId,
        conceptIds: targetConcepts,
        difficultyLevel: profile.currentDifficulty,
        questionTypes: QUESTION_TYPES_BY_CLUSTER[compId],
        learningObjective: COMPETENCY_META[compId].objectiveId,
        languageConfig: {
          questionLanguage: 'en',
          explanationLanguage: 'id',
          exampleLanguage: 'en',
        },
        maxPromptWords: cfg.maxPromptWordsOrdinary,
        contextCategories: ['science', 'tech', 'social', 'law', 'economics', 'daily', 'work'],
        excludedQuestionIds: Array.from(delivered).slice(-60),
        semanticExclusions: input.questionPool
          .filter((q) => q.competencyId === compId)
          .slice(-40)
          .map((q) => q.semanticFingerprint),
        batchSize: cfg.replenishmentBatchSize,
        reason,
      });
    }
  }

  return blueprints;
}

export function buildLongitudinalMemory(input: {
  userId: string;
  attempts: MatAttemptRecord[];
  cycles: MatCycleRecord[];
  nowIso?: string;
}): LongitudinalLearnerMemory {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const userAttempts = input.attempts.filter((a) => a.userId === input.userId && !a.invalidated);
  const delivered = getDeliveredQuestionIdsForUser(userAttempts, input.userId);
  const conceptPerformance: LongitudinalLearnerMemory['conceptPerformance'] = {};
  const errorMap = new Map<
    string,
    { competencyId: CompetencyId; errorCategory: MatErrorCategory; count: number; concepts: Set<string>; cycles: Set<string> }
  >();

  for (const a of userAttempts) {
    for (const cid of a.conceptIds) {
      const curr = conceptPerformance[cid] ?? { correct: 0, total: 0, lastAttemptAt: a.attemptedAt };
      curr.total += 1;
      if (a.correctness) curr.correct += 1;
      curr.lastAttemptAt = a.attemptedAt;
      conceptPerformance[cid] = curr;
    }

    if (!a.correctness && a.errorCategory) {
      const key = `${a.competencyId}:${a.errorCategory}`;
      const row = errorMap.get(key) ?? {
        competencyId: a.competencyId,
        errorCategory: a.errorCategory,
        count: 0,
        concepts: new Set<string>(),
        cycles: new Set<string>(),
      };
      row.count += 1;
      a.conceptIds.forEach((c) => row.concepts.add(c));
      row.cycles.add(a.cycleId);
      errorMap.set(key, row);
    }
  }

  const recurringWeaknesses: RecurringWeaknessPattern[] = Array.from(errorMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map((r) => ({
      competencyId: r.competencyId,
      errorCategory: r.errorCategory,
      count: r.count,
      conceptIds: Array.from(r.concepts).slice(0, 5),
      cyclesObserved: r.cycles.size,
    }));

  const completedCycles = input.cycles.filter((c) => c.cycleStatus === 'completed').length;
  const minimizedAiContextSummary =
    recurringWeaknesses.length > 0
      ? `Recurring focus areas (anonymized): ${recurringWeaknesses
          .slice(0, 3)
          .map((w) => `${w.competencyId}/${w.errorCategory}(${w.count})`)
          .join(', ')}.`
      : 'No recurring error patterns recorded yet.';

  return {
    userId: input.userId,
    updatedAt: nowIso,
    totalCyclesCompleted: completedCycles,
    totalUniqueQuestionsDelivered: delivered.size,
    recurringWeaknesses,
    conceptPerformance,
    minimizedAiContextSummary,
  };
}

export function buildCycleReport(input: {
  cycle: MatCycleRecord;
  competencies: Record<CompetencyId, MatCompetencyProfile>;
  attempts: MatAttemptRecord[];
  nowIso?: string;
}): MatCycleReport {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const cycleAttempts = input.attempts.filter(
    (a) => a.cycleId === input.cycle.cycleId && !a.invalidated
  );
  const overallAccuracy =
    cycleAttempts.length > 0
      ? Math.round((cycleAttempts.filter((a) => a.correctness).length / cycleAttempts.length) * 100)
      : 0;

  const competencyDeltas = CORE_COMPETENCIES.map((id) => {
    const base = input.cycle.baselineProfile?.competencies[id];
    const curr = input.competencies[id] ?? createInitialCompetencyProfile(id);
    return {
      competencyId: id,
      initialDifficulty: base?.difficulty ?? 1,
      finalDifficulty: curr.currentDifficulty,
      initialAccuracy: base?.accuracyPercent ?? null,
      finalAccuracy: curr.accuracyPercent,
      accuracyDelta:
        base?.accuracyPercent !== null &&
        base?.accuracyPercent !== undefined &&
        curr.accuracyPercent !== null
          ? curr.accuracyPercent - base.accuracyPercent
          : null,
      initialMedianMs: base?.medianResponseTimeMs ?? null,
      finalMedianMs: curr.medianResponseTimeMs,
      fluencyDeltaMs:
        base?.medianResponseTimeMs && curr.medianResponseTimeMs
          ? curr.medianResponseTimeMs - base.medianResponseTimeMs
          : null,
      retentionStatus: curr.retentionStatus,
    };
  });

  const sortedByAcc = [...CORE_COMPETENCIES].sort(
    (a, b) => (input.competencies[b].accuracyPercent ?? 0) - (input.competencies[a].accuracyPercent ?? 0)
  );
  const retentionDone = CORE_COMPETENCIES.filter(
    (id) =>
      input.competencies[id].retentionStatus === 'passed' ||
      input.competencies[id].retentionStatus === 'failed'
  );
  const retentionPassRate =
    retentionDone.length > 0
      ? Math.round(
          (retentionDone.filter((id) => input.competencies[id].retentionStatus === 'passed').length /
            retentionDone.length) *
            100
        )
      : null;

  return {
    cycleId: input.cycle.cycleId,
    completedAt: nowIso,
    totalAttempts: cycleAttempts.length,
    overallAccuracy,
    strongestCompetencies: sortedByAcc.slice(0, 2),
    developmentalOpportunities: sortedByAcc.slice(-2).reverse(),
    retentionPassRate,
    competencyDeltas,
    summaryNoteId: `Siklus ${input.cycle.cycleNumber} tuntas setelah seluruh 8 klaster kompetensi terkonfirmasi melalui cek retensi.`,
  };
}

export function checkAndCompleteCycle(input: {
  cycle: MatCycleRecord;
  competencies: Record<CompetencyId, MatCompetencyProfile>;
  attempts: MatAttemptRecord[];
  nowIso?: string;
}): MatCycleRecord {
  if (input.cycle.cycleStatus === 'completed') return input.cycle;
  const targets =
    input.cycle.targetCompetencies.length === CORE_COMPETENCIES.length
      ? input.cycle.targetCompetencies
      : CORE_COMPETENCIES;
  const allConfirmed = targets.every(
    (id) => input.competencies[id]?.masteryStatus === 'Confirmed Mastery'
  );
  if (!allConfirmed) return input.cycle;

  const nowIso = input.nowIso ?? new Date().toISOString();
  const finalProfile = buildProfileSnapshot(input.competencies, nowIso);
  const report = buildCycleReport({
    cycle: input.cycle,
    competencies: input.competencies,
    attempts: input.attempts,
    nowIso,
  });

  return {
    ...input.cycle,
    targetCompetencies: [...CORE_COMPETENCIES],
    cycleStatus: 'completed',
    completionDate: nowIso,
    finalProfile,
    report,
  };
}

export function isCycleEligibleForNext(cycle: MatCycleRecord): boolean {
  return cycle.cycleStatus === 'completed';
}
