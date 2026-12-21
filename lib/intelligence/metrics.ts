export interface BinaryClassificationObservation {
  id: string;
  expectedPositive: boolean; // ground-truth human label
  predictedProbability: number; // model P(positive) in [0, 1]
  latencyMs?: number;
  inputTokens?: number;
}

export interface DecisionBenchmarkMetrics {
  sampleCount: number;
  threshold: number;
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  falseAcceptanceRate: number | null; // FP / (FP + TN)
  falseRejectionRate: number | null; // FN / (FN + TP)
  brierScore: number | null; // mean squared calibration error (lower is better)
  avgLatencyMs: number | null;
  totalInputTokens: number | null;
  confusionMatrix: { tp: number; tn: number; fp: number; fn: number };
}

export function computeDecisionMetrics(
  observations: BinaryClassificationObservation[],
  threshold = 0.5
): DecisionBenchmarkMetrics {
  if (observations.length === 0) {
    return {
      sampleCount: 0,
      threshold,
      accuracy: null,
      precision: null,
      recall: null,
      f1: null,
      falseAcceptanceRate: null,
      falseRejectionRate: null,
      brierScore: null,
      avgLatencyMs: null,
      totalInputTokens: null,
      confusionMatrix: { tp: 0, tn: 0, fp: 0, fn: 0 },
    };
  }

  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;
  let brierSum = 0;
  let latencySum = 0;
  let latencyCount = 0;
  let tokenSum = 0;
  let hasTokens = false;

  for (const obs of observations) {
    const predPos = obs.predictedProbability >= threshold;
    const actualPos = obs.expectedPositive;
    if (predPos && actualPos) tp++;
    else if (!predPos && !actualPos) tn++;
    else if (predPos && !actualPos) fp++;
    else fn++;

    const y = actualPos ? 1 : 0;
    const diff = obs.predictedProbability - y;
    brierSum += diff * diff;

    if (typeof obs.latencyMs === 'number') {
      latencySum += obs.latencyMs;
      latencyCount++;
    }
    if (typeof obs.inputTokens === 'number') {
      tokenSum += obs.inputTokens;
      hasTokens = true;
    }
  }

  const n = observations.length;
  const accuracy = (tp + tn) / n;
  const precision = tp + fp > 0 ? tp / (tp + fp) : null;
  const recall = tp + fn > 0 ? tp / (tp + fn) : null;
  const f1 =
    precision !== null && recall !== null && precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : null;
  const falseAcceptanceRate = fp + tn > 0 ? fp / (fp + tn) : null;
  const falseRejectionRate = fn + tp > 0 ? fn / (fn + tp) : null;
  const brierScore = brierSum / n;

  return {
    sampleCount: n,
    threshold,
    accuracy,
    precision,
    recall,
    f1,
    falseAcceptanceRate,
    falseRejectionRate,
    brierScore,
    avgLatencyMs: latencyCount > 0 ? latencySum / latencyCount : null,
    totalInputTokens: hasTokens ? tokenSum : null,
    confusionMatrix: { tp, tn, fp, fn },
  };
}

export interface RetrievalQueryObservation {
  queryId: string;
  relevantIds: string[]; // ground truth IDs
  retrievedIds: string[]; // ordered by rank
  latencyMs?: number;
}

export interface RetrievalBenchmarkMetrics {
  queryCount: number;
  k: number;
  precisionAtK: number | null;
  recallAtK: number | null;
  mrr: number | null;
  ndcgAtK: number | null;
  avgLatencyMs: number | null;
}

function dcg(relevance: number[]): number {
  let score = 0;
  for (let i = 0; i < relevance.length; i++) {
    score += relevance[i] / Math.log2(i + 2);
  }
  return score;
}

export function computeRetrievalMetrics(
  observations: RetrievalQueryObservation[],
  k = 5
): RetrievalBenchmarkMetrics {
  if (observations.length === 0) {
    return {
      queryCount: 0,
      k,
      precisionAtK: null,
      recallAtK: null,
      mrr: null,
      ndcgAtK: null,
      avgLatencyMs: null,
    };
  }

  let pSum = 0;
  let rSum = 0;
  let rrSum = 0;
  let ndcgSum = 0;
  let latencySum = 0;
  let latencyCount = 0;

  for (const obs of observations) {
    const relSet = new Set(obs.relevantIds);
    const topK = obs.retrievedIds.slice(0, k);
    const hits = topK.filter((id) => relSet.has(id)).length;

    pSum += hits / k;
    rSum += relSet.size > 0 ? hits / relSet.size : 0;

    let rr = 0;
    for (let i = 0; i < obs.retrievedIds.length; i++) {
      if (relSet.has(obs.retrievedIds[i])) {
        rr = 1 / (i + 1);
        break;
      }
    }
    rrSum += rr;

    const gains = topK.map((id) => (relSet.has(id) ? 1 : 0));
    const idealLen = Math.min(k, relSet.size);
    const ideal = Array.from({ length: idealLen }, () => 1);
    const idcg = dcg(ideal);
    ndcgSum += idcg > 0 ? dcg(gains) / idcg : 0;

    if (typeof obs.latencyMs === 'number') {
      latencySum += obs.latencyMs;
      latencyCount++;
    }
  }

  const n = observations.length;
  return {
    queryCount: n,
    k,
    precisionAtK: pSum / n,
    recallAtK: rSum / n,
    mrr: rrSum / n,
    ndcgAtK: ndcgSum / n,
    avgLatencyMs: latencyCount > 0 ? latencySum / latencyCount : null,
  };
}
