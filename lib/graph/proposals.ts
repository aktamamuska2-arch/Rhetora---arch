import { CANONICAL_COMPETENCY_GRAPH, CANONICAL_GRAPH_VERSION, getCanonicalEntity } from './canonical';
import type {
  GovernanceCheckItem,
  GovernanceCheckResult,
  GovernanceConfig,
  GraphEntityType,
  GraphProposal,
  ProposalKind,
  ProposalStatus,
  RelationshipType,
  ValidationOrigin,
} from './types';

export const DEFAULT_GOVERNANCE_CONFIG: GovernanceConfig = {
  minEvidenceRecords: 3,
  minDistinctContexts: 2,
  minConfidenceForValidation: 0.7,
  requireCounterevidenceReview: true,
  requireOperationalMeasure: true,
  requireResourceMapping: true,
};

const VALID_TRANSITIONS: Record<ProposalStatus, readonly ProposalStatus[]> = {
  proposed: ['under_validation', 'rejected', 'inconclusive'],
  under_validation: ['provisionally_supported', 'validated', 'rejected', 'inconclusive'],
  provisionally_supported: ['under_validation', 'validated', 'rejected', 'inconclusive'],
  validated: ['under_validation'], // requires re-review to revert
  rejected: ['under_validation'],
  inconclusive: ['under_validation', 'rejected'],
};

function tokenizeLabel(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );
}

/**
 * Finds potentially overlapping canonical entities by lexical token overlap.
 */
export function findPotentialOverlaps(label: string, description = ''): string[] {
  const tokens = tokenizeLabel(`${label} ${description}`);
  if (tokens.size === 0) return [];
  const overlaps: string[] = [];
  for (const entity of CANONICAL_COMPETENCY_GRAPH.entities) {
    const eTokens = tokenizeLabel(`${entity.label} ${entity.labelId}`);
    if (eTokens.size === 0) continue;
    let hits = 0;
    for (const t of tokens) {
      if (eTokens.has(t)) hits++;
    }
    const overlapRatio = hits / Math.min(tokens.size, eTokens.size);
    if (hits >= 2 || overlapRatio >= 0.75) {
      overlaps.push(entity.id);
    }
  }
  return overlaps;
}

/**
 * Evaluates all 8 governance checks before any proposal can become validated.
 * Uses configurable thresholds rather than arbitrary single-sample assumptions.
 */
export function evaluateProposalGovernance(
  proposal: GraphProposal,
  config: GovernanceConfig = DEFAULT_GOVERNANCE_CONFIG
): GovernanceCheckResult {
  const checks: GovernanceCheckItem[] = [];

  // 1. Duplicate / overlap check
  const exactDuplicateRel =
    proposal.kind === 'new_relationship' &&
    Boolean(proposal.fromId && proposal.toId && proposal.proposedRelationshipType) &&
    CANONICAL_COMPETENCY_GRAPH.relationships.some(
      (r) =>
        r.type === proposal.proposedRelationshipType &&
        r.fromId === proposal.fromId &&
        r.toId === proposal.toId
    );
  checks.push({
    id: 'no_exact_duplicate',
    label: 'Tidak duplikat dengan entitas/relasi kanonikal',
    passed: !exactDuplicateRel && proposal.overlappingEntityIds.length === 0,
    detail: exactDuplicateRel
      ? 'Relasi yang identik sudah ada di Canonical Graph.'
      : proposal.overlappingEntityIds.length > 0
        ? `Perlu tinjauan tumpang tindih dengan: ${proposal.overlappingEntityIds.join(', ')}.`
        : 'Tidak ditemukan duplikasi eksak.',
  });

  // 2. Operational definition clarity
  const hasClearDef = proposal.definition.trim().length >= 25;
  checks.push({
    id: 'clear_definition',
    label: 'Definisi operasional jelas',
    passed: hasClearDef,
    detail: hasClearDef
      ? 'Definisi memenuhi panjang minimum untuk tinjauan kurator.'
      : 'Definisi terlalu singkat (< 25 karakter) untuk menjelaskan batas konsep.',
  });

  // 3. Observability / measurability
  const hasMeasure =
    !config.requireOperationalMeasure || proposal.operationalMeasure.trim().length >= 15;
  checks.push({
    id: 'observable_measure',
    label: 'Dapat diamati atau diukur secara bermakna',
    passed: hasMeasure,
    detail: hasMeasure
      ? 'Cara pengamatan atau pengukuran tercantum.'
      : 'Belum mencantumkan bagaimana kompetensi/relasi ini diuji atau diamati.',
  });

  // 4. Multi-context evidence sufficiency
  const distinctCtxCount = new Set(proposal.distinctContexts.map((c) => c.trim()).filter(Boolean)).size;
  const enoughEvidence =
    proposal.supportingEvidenceIds.length >= config.minEvidenceRecords &&
    distinctCtxCount >= config.minDistinctContexts;
  checks.push({
    id: 'diverse_evidence',
    label: 'Bukti dari konteks belajar yang cukup beragam',
    passed: enoughEvidence,
    detail: `${proposal.supportingEvidenceIds.length}/${config.minEvidenceRecords} bukti · ${distinctCtxCount}/${config.minDistinctContexts} konteks berbeda.`,
  });

  // 5. Counterevidence considered
  const hasCounter =
    !config.requireCounterevidenceReview || proposal.counterevidenceNotes.length > 0;
  checks.push({
    id: 'counterevidence_reviewed',
    label: 'Alternatif penjelasan / kontra-bukti ditinjau',
    passed: hasCounter,
    detail: hasCounter
      ? `${proposal.counterevidenceNotes.length} catatan kontra-bukti atau alternatif tersedia.`
      : 'Belum menyertakan catatan kontra-bukti atau penjelasan alternatif.',
  });

  // 6. Ontology consistency
  let ontologyOk = true;
  let ontologyDetail = 'Konsisten dengan skema bertipe Canonical Graph.';
  if (proposal.kind === 'new_relationship') {
    if (!proposal.fromId || !proposal.toId || !proposal.proposedRelationshipType) {
      ontologyOk = false;
      ontologyDetail = 'Proposal relasi wajib mencantumkan fromId, toId, dan tipe relasi.';
    } else if (!getCanonicalEntity(proposal.fromId) || !getCanonicalEntity(proposal.toId)) {
      ontologyOk = false;
      ontologyDetail = 'Salah satu endpoint relasi belum ada di Canonical Graph.';
    }
  } else if (!proposal.proposedEntityType) {
    ontologyOk = false;
    ontologyDetail = 'Proposal entitas wajib mencantumkan tipe entitas.';
  }
  checks.push({
    id: 'ontology_consistency',
    label: 'Konsisten dengan ontologi yang ada',
    passed: ontologyOk,
    detail: ontologyDetail,
  });

  // 7. Pedagogical rationale
  const hasRationale = proposal.pedagogicalRationale.trim().length >= 20;
  checks.push({
    id: 'pedagogical_purpose',
    label: 'Tujuan pedagogis jelas',
    passed: hasRationale,
    detail: hasRationale
      ? 'Alasan pedagogis terdokumentasi.'
      : 'Alasan pedagogis masih terlalu singkat atau kosong.',
  });

  // 8. Confidence & mapping check
  const confidenceOk =
    typeof proposal.confidence !== 'number' ||
    proposal.confidence >= config.minConfidenceForValidation;
  const mappingOk =
    !config.requireResourceMapping ||
    proposal.kind === 'new_intervention_mapping' ||
    proposal.operationalMeasure.trim().length > 0;
  checks.push({
    id: 'confidence_and_mapping',
    label: 'Keyakinan memadai & siap dipetakan ke asesmen/sumber',
    passed: confidenceOk && mappingOk,
    detail: !confidenceOk
      ? `Confidence ${(proposal.confidence ?? 0).toFixed(2)} di bawah ambang ${config.minConfidenceForValidation.toFixed(2)}.`
      : 'Ambang keyakinan dan kesiapan pemetaan terpenuhi.',
  });

  const allPassed = checks.every((c) => c.passed);
  const criticalFail = !ontologyOk || exactDuplicateRel;
  let suggestedStatus: ProposalStatus = 'inconclusive';
  if (allPassed) {
    suggestedStatus = 'validated';
  } else if (criticalFail) {
    suggestedStatus = 'rejected';
  } else if (proposal.supportingEvidenceIds.length >= 1 && hasClearDef && hasRationale) {
    suggestedStatus = 'provisionally_supported';
  }

  return {
    eligibleForValidation: allPassed,
    suggestedStatus,
    checks,
  };
}

export interface CreateProposalInput {
  kind: ProposalKind;
  proposedLabel: string;
  proposedEntityType?: GraphEntityType;
  proposedRelationshipType?: RelationshipType;
  fromId?: string;
  toId?: string;
  definition: string;
  operationalMeasure: string;
  pedagogicalRationale: string;
  supportingEvidenceIds: string[];
  distinctContexts: string[];
  counterevidenceNotes?: string[];
  uncertaintyNotes?: string;
  confidence?: number;
  source: ValidationOrigin;
}

export function createGraphProposal(input: CreateProposalInput): GraphProposal {
  const now = new Date().toISOString();
  const overlappingEntityIds =
    input.kind === 'new_relationship'
      ? []
      : findPotentialOverlaps(input.proposedLabel, input.definition);

  return {
    id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: input.kind,
    proposedLabel: input.proposedLabel.trim(),
    proposedEntityType: input.proposedEntityType,
    proposedRelationshipType: input.proposedRelationshipType,
    fromId: input.fromId,
    toId: input.toId,
    definition: input.definition.trim(),
    operationalMeasure: input.operationalMeasure.trim(),
    pedagogicalRationale: input.pedagogicalRationale.trim(),
    supportingEvidenceIds: [...new Set(input.supportingEvidenceIds)],
    distinctContexts: [...new Set(input.distinctContexts)],
    counterevidenceNotes: input.counterevidenceNotes ?? [],
    overlappingEntityIds,
    uncertaintyNotes:
      input.uncertaintyNotes?.trim() ||
      'Proposal ini masih berupa hipotesis; belum mengubah Canonical Competency Graph.',
    confidence: input.confidence,
    status: 'proposed',
    source: input.source,
    applicableGraphVersion: CANONICAL_GRAPH_VERSION,
    statusHistory: [
      {
        from: null,
        to: 'proposed',
        reason: `Diajukan oleh ${input.source}.`,
        timestamp: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Transitions a proposal through its governed lifecycle.
 * Blocks promotion to `validated` unless all governance checks pass.
 */
export function transitionProposalStatus(
  proposal: GraphProposal,
  targetStatus: ProposalStatus,
  reason: string,
  config: GovernanceConfig = DEFAULT_GOVERNANCE_CONFIG
): { ok: boolean; proposal: GraphProposal; error?: string; checks?: GovernanceCheckResult } {
  if (!VALID_TRANSITIONS[proposal.status].includes(targetStatus)) {
    return {
      ok: false,
      proposal,
      error: `Transisi status tidak diizinkan dari "${proposal.status}" ke "${targetStatus}".`,
    };
  }

  const governance = evaluateProposalGovernance(proposal, config);
  if (targetStatus === 'validated' && !governance.eligibleForValidation) {
    return {
      ok: false,
      proposal,
      error:
        'Proposal belum memenuhi seluruh 8 pemeriksaan tata kelola untuk status validated.',
      checks: governance,
    };
  }

  const now = new Date().toISOString();
  return {
    ok: true,
    proposal: {
      ...proposal,
      status: targetStatus,
      statusHistory: [
        ...proposal.statusHistory,
        {
          from: proposal.status,
          to: targetStatus,
          reason,
          timestamp: now,
        },
      ],
      updatedAt: now,
    },
    checks: governance,
  };
}

export function canPromoteToCanonical(
  proposal: GraphProposal,
  config: GovernanceConfig = DEFAULT_GOVERNANCE_CONFIG
): boolean {
  return (
    proposal.status === 'validated' &&
    proposal.applicableGraphVersion === CANONICAL_GRAPH_VERSION &&
    evaluateProposalGovernance(proposal, config).eligibleForValidation
  );
}
