import type {
  AssessmentSignal,
  ReconciliationResult,
  UncertaintySource,
  ValidationOrigin,
} from './types';

const SOURCE_WEIGHTS: Record<ValidationOrigin, number> = {
  deterministic_evaluator: 1.0,
  human_review: 0.95,
  decision_model: 0.72,
  generative_llm: 0.45,
  curriculum_canonical: 0.35,
  user_submission: 0.5,
  system_discovery: 0.4,
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Reconciles multiple assessment signals (deterministic rules, Decision 2 probability
 * distribution, LLM diagnostics, historical/human evidence) WITHOUT silently overwriting
 * disagreements or fabricating confidence values.
 */
export function reconcileAssessmentSignals(
  competencyId: string,
  signals: AssessmentSignal[]
): ReconciliationResult {
  const now = new Date().toISOString();

  if (signals.length === 0) {
    return {
      competencyId,
      reconciledScore: null,
      agreement: 'insufficient_signals',
      disagreementRange: 0,
      requiresFollowup: true,
      dominantSource: null,
      signals: [],
      uncertaintySummary: {
        source: 'insufficient_data',
        level: null,
        explanation: 'Belum ada sinyal evaluasi untuk direkonsiliasi.',
      },
      flags: ['no_signals'],
      reconciledAt: now,
    };
  }

  const normalizedSignals = signals.map((s) => ({
    ...s,
    score: clamp01(s.score),
  }));

  let weightedSum = 0;
  let totalWeight = 0;
  let dominantSource: ValidationOrigin = normalizedSignals[0].source;
  let maxWeight = -1;

  for (const s of normalizedSignals) {
    const w = SOURCE_WEIGHTS[s.source] ?? 0.5;
    weightedSum += s.score * w;
    totalWeight += w;
    if (w > maxWeight) {
      maxWeight = w;
      dominantSource = s.source;
    }
  }

  const reconciledScore = Number((weightedSum / totalWeight).toFixed(4));
  const scores = normalizedSignals.map((s) => s.score);
  const disagreementRange =
    scores.length >= 2 ? Number((Math.max(...scores) - Math.min(...scores)).toFixed(4)) : 0;

  const flags: string[] = [];
  if (normalizedSignals.length === 1) flags.push('single_source_signal');

  const modelSignals = normalizedSignals.filter((s) => s.source === 'decision_model');
  const deterministicSignals = normalizedSignals.filter((s) => s.source === 'deterministic_evaluator');
  const llmSignals = normalizedSignals.filter((s) => s.source === 'generative_llm');

  if (deterministicSignals.length > 0 && modelSignals.length > 0) {
    const detAvg = deterministicSignals.reduce((a, b) => a + b.score, 0) / deterministicSignals.length;
    const modAvg = modelSignals.reduce((a, b) => a + b.score, 0) / modelSignals.length;
    if (Math.abs(detAvg - modAvg) >= 0.3) {
      flags.push('deterministic_vs_decision_conflict');
    }
  }
  if (deterministicSignals.length > 0 && llmSignals.length > 0) {
    const detAvg = deterministicSignals.reduce((a, b) => a + b.score, 0) / deterministicSignals.length;
    const llmAvg = llmSignals.reduce((a, b) => a + b.score, 0) / llmSignals.length;
    if (Math.abs(detAvg - llmAvg) >= 0.3) {
      flags.push('deterministic_vs_llm_conflict');
    }
  }

  let agreement: ReconciliationResult['agreement'] = 'consistent';
  if (disagreementRange >= 0.3) {
    agreement = 'conflicting';
    flags.push('high_inter_source_disagreement');
  } else if (disagreementRange >= 0.15) {
    agreement = 'mild_variance';
    flags.push('moderate_inter_source_variance');
  }

  // Strictly preserve uncertainty source — never pretend a heuristic spread is model-provided.
  const providedModelUncertainties = normalizedSignals
    .filter((s) => s.uncertaintySource === 'model_provided' && typeof s.uncertaintyValue === 'number')
    .map((s) => clamp01(s.uncertaintyValue as number));

  let uncertaintySource: UncertaintySource;
  let uncertaintyLevel: number | null;
  let explanation: string;

  if (providedModelUncertainties.length > 0 && agreement !== 'conflicting') {
    uncertaintySource = 'model_provided';
    uncertaintyLevel = Number(
      (
        providedModelUncertainties.reduce((a, b) => a + b, 0) /
        providedModelUncertainties.length
      ).toFixed(4)
    );
    explanation = 'Ketidakpastian berasal langsung dari distribusi probabilitas model.';
  } else if (
    normalizedSignals.length === 1 &&
    normalizedSignals[0].uncertaintySource === 'deterministic'
  ) {
    uncertaintySource = 'deterministic';
    uncertaintyLevel = 0;
    explanation = 'Evaluasi deterministik tunggal tanpa sinyal model probabilistik.';
  } else {
    uncertaintySource = 'heuristic_app';
    uncertaintyLevel = Number(clamp01(Math.max(disagreementRange, normalizedSignals.length === 1 ? 0.35 : 0.1)).toFixed(4));
    explanation =
      agreement === 'conflicting'
        ? 'Terjadi konflik antar sinyal evaluasi; rentang selisih dipakai sebagai estimasi ketidakpastian heuristik aplikasi.'
        : 'Estimasi ketidakpastian dihitung secara heuristik dari variasi antar sumber sinyal.';
  }

  const requiresFollowup =
    agreement === 'conflicting' ||
    (uncertaintyLevel !== null && uncertaintyLevel >= 0.35) ||
    flags.includes('deterministic_vs_decision_conflict');

  return {
    competencyId,
    reconciledScore,
    agreement,
    disagreementRange,
    requiresFollowup,
    dominantSource,
    signals: normalizedSignals,
    uncertaintySummary: {
      source: uncertaintySource,
      level: uncertaintyLevel,
      explanation,
    },
    flags,
    reconciledAt: now,
  };
}
