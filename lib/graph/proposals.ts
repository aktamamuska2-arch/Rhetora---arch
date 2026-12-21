import { CANONICAL_COMPETENCY_GRAPH, CANONICAL_GRAPH_VERSION, getCanonicalEntity } from './canonical';
import type {
  ConfidenceStatus,
  EvidenceRecord,
  GovernanceCheckItem,
  GovernanceCheckResult,
  GovernanceConfig,
  GraphEntityType,
  GraphProposal,
  OverlapClassification,
  ProposalKind,
  ProposalOrigin,
  ProposalStatus,
  RelationshipType,
  ReviewAuthority,
  VerifiedEvidenceSummary,
} from './types';

export const DEFAULT_GOVERNANCE_CONFIG: GovernanceConfig = {
  minEvidenceRecords: 3,
  minDistinctContexts: 2,
  minConfidenceForValidation: 0.7,
  requireCounterevidenceReview: true,
  requireOperationalMeasure: true,
  requireResourceMapping: true,
  requireConfidenceScore: true,
  requireVerifiedEvidenceRecords: true,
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
 * Classifies lexical overlap honestly as:
 * - exact_duplicate
 * - potential_overlap (requires curator review, NOT automatic rejection)
 * - related_distinct
 * - none
 */
export function classifyEntityOverlap(
  label: string,
  description = '',
  kind: ProposalKind = 'new_competency',
  relSpec?: { fromId?: string; toId?: string; type?: RelationshipType }
): { classification: OverlapClassification; overlappingIds: string[] } {
  if (kind === 'new_relationship' && relSpec?.fromId && relSpec?.toId && relSpec?.type) {
    const exactRel = CANONICAL_COMPETENCY_GRAPH.relationships.find(
      (r) => r.type === relSpec.type && r.fromId === relSpec.fromId && r.toId === relSpec.toId
    );
    if (exactRel) {
      return { classification: 'exact_duplicate', overlappingIds: [exactRel.id] };
    }
    return { classification: 'none', overlappingIds: [] };
  }

  const normalizedLabel = label.trim().toLowerCase();
  const tokens = tokenizeLabel(`${label} ${description}`);
  if (!normalizedLabel || tokens.size === 0) {
    return { classification: 'none', overlappingIds: [] };
  }

  const exactIds: string[] = [];
  const potentialIds: string[] = [];
  const relatedIds: string[] = [];

  for (const entity of CANONICAL_COMPETENCY_GRAPH.entities) {
    if (
      entity.label.trim().toLowerCase() === normalizedLabel ||
      entity.labelId.trim().toLowerCase() === normalizedLabel
    ) {
      exactIds.push(entity.id);
      continue;
    }
    const eTokens = tokenizeLabel(`${entity.label} ${entity.labelId}`);
    if (eTokens.size === 0) continue;
    let hits = 0;
    for (const t of tokens) {
      if (eTokens.has(t)) hits++;
    }
    const overlapRatio = hits / Math.min(tokens.size, eTokens.size);
    if (overlapRatio >= 0.75 || hits >= 3) {
      potentialIds.push(entity.id);
    } else if (hits >= 2) {
      relatedIds.push(entity.id);
    }
  }

  if (exactIds.length > 0) {
    return { classification: 'exact_duplicate', overlappingIds: exactIds };
  }
  if (potentialIds.length > 0) {
    return { classification: 'potential_overlap', overlappingIds: potentialIds };
  }
  if (relatedIds.length > 0) {
    return { classification: 'related_distinct', overlappingIds: relatedIds };
  }
  return { classification: 'none', overlappingIds: [] };
}

/** Backwards-compatible helper returning overlapping entity IDs. */
export function findPotentialOverlaps(label: string, description = ''): string[] {
  return classifyEntityOverlap(label, description).overlappingIds;
}

/**
 * Verifies every proposal evidence reference against actual stored EvidenceRecord entries.
 * Synthetic fixtures are rejected from genuine governance counts.
 */
export function verifyProposalEvidence(
  proposal: Pick<
    GraphProposal,
    'supportingEvidenceIds' | 'kind' | 'fromId' | 'toId' | 'relatedCompetencyId'
  >,
  storedEvidence: readonly EvidenceRecord[]
): VerifiedEvidenceSummary {
  const byId = new Map(storedEvidence.map((e) => [e.id, e]));
  const uniqueRefs = [...new Set(proposal.supportingEvidenceIds.map((id) => id.trim()).filter(Boolean))];

  const allowedCompetencyIds = new Set<string>();
  if (proposal.relatedCompetencyId) allowedCompetencyIds.add(proposal.relatedCompetencyId);
  if (proposal.fromId && getCanonicalEntity(proposal.fromId)?.type === 'competency') {
    allowedCompetencyIds.add(proposal.fromId);
  }
  if (proposal.toId && getCanonicalEntity(proposal.toId)?.type === 'competency') {
    allowedCompetencyIds.add(proposal.toId);
  }

  const verifiedIds: string[] = [];
  const missingIds: string[] = [];
  const syntheticIds: string[] = [];
  const irrelevantIds: string[] = [];
  const derivedContexts = new Set<string>();

  for (const id of uniqueRefs) {
    const rec = byId.get(id);
    if (!rec) {
      missingIds.push(id);
      continue;
    }
    if (rec.isSynthetic) {
      syntheticIds.push(id);
      continue;
    }
    if (allowedCompetencyIds.size > 0 && !allowedCompetencyIds.has(rec.competencyId)) {
      irrelevantIds.push(id);
      continue;
    }
    verifiedIds.push(id);
    if (rec.contextDomain.trim()) {
      derivedContexts.add(rec.contextDomain.trim());
    }
  }

  return {
    verifiedIds,
    missingIds,
    syntheticIds,
    irrelevantIds,
    derivedContexts: [...derivedContexts],
  };
}

export function classifyProposalConfidence(
  confidence: number | undefined,
  minThreshold: number
): ConfidenceStatus {
  if (confidence === undefined || confidence === null) return 'missing';
  if (typeof confidence !== 'number' || Number.isNaN(confidence) || confidence < 0 || confidence > 1) {
    return 'invalid';
  }
  if (confidence < minThreshold) return 'below_threshold';
  return 'valid';
}

/**
 * Evaluates all 8 governance checks using VERIFIED stored evidence records.
 * Missing confidence NEVER auto-passes. Potential lexical overlap flags advisory
 * review rather than auto-rejecting genuinely distinct concepts.
 */
export function evaluateProposalGovernance(
  proposal: GraphProposal,
  storedEvidence: readonly EvidenceRecord[] = [],
  config: GovernanceConfig = DEFAULT_GOVERNANCE_CONFIG
): GovernanceCheckResult {
  const checks: GovernanceCheckItem[] = [];

  // 1. Overlap & duplicate screening (exact vs potential vs related)
  const overlap = classifyEntityOverlap(proposal.proposedLabel, proposal.definition, proposal.kind, {
    fromId: proposal.fromId,
    toId: proposal.toId,
    type: proposal.proposedRelationshipType,
  });
  const isExactDuplicate = overlap.classification === 'exact_duplicate';
  const hasPotentialOverlap = overlap.classification === 'potential_overlap';

  checks.push({
    id: 'no_exact_duplicate',
    label: 'Tidak duplikat eksak dengan ontologi kanonikal',
    passed: !isExactDuplicate && !hasPotentialOverlap,
    severity: isExactDuplicate ? 'blocking' : hasPotentialOverlap ? 'advisory' : 'blocking',
    detail: isExactDuplicate
      ? `Duplikat eksak ditemukan pada: ${overlap.overlappingIds.join(', ')}.`
      : hasPotentialOverlap
        ? `Potensi tumpang tindih (perlu tinjauan kurator, bukan penolakan otomatis): ${overlap.overlappingIds.join(', ')}.`
        : overlap.classification === 'related_distinct'
          ? `Terkait namun tampak berbeda dari: ${overlap.overlappingIds.join(', ')}.`
          : 'Tidak ditemukan duplikasi eksak maupun tumpang tindih tinggi.',
  });

  // 2. Operational definition clarity
  const hasClearDef = proposal.definition.trim().length >= 25;
  checks.push({
    id: 'clear_definition',
    label: 'Definisi operasional jelas',
    passed: hasClearDef,
    severity: 'blocking',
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
    severity: 'blocking',
    detail: hasMeasure
      ? 'Cara pengamatan atau pengukuran tercantum.'
      : 'Belum mencantumkan bagaimana kompetensi/relasi ini diuji atau diamati.',
  });

  // 4. Verified multi-context evidence sufficiency (STRICTLY from stored EvidenceRecords)
  const verifiedEvidence = verifyProposalEvidence(proposal, storedEvidence);
  const enoughEvidence = config.requireVerifiedEvidenceRecords
    ? verifiedEvidence.verifiedIds.length >= config.minEvidenceRecords &&
      verifiedEvidence.derivedContexts.length >= config.minDistinctContexts &&
      verifiedEvidence.missingIds.length === 0 &&
      verifiedEvidence.syntheticIds.length === 0 &&
      verifiedEvidence.irrelevantIds.length === 0
    : proposal.supportingEvidenceIds.length >= config.minEvidenceRecords;

  const evIssues: string[] = [];
  if (verifiedEvidence.missingIds.length > 0) {
    evIssues.push(`${verifiedEvidence.missingIds.length} ID tidak ditemukan di penyimpanan bukti`);
  }
  if (verifiedEvidence.syntheticIds.length > 0) {
    evIssues.push(`${verifiedEvidence.syntheticIds.length} bukti sintetis/demo ditolak`);
  }
  if (verifiedEvidence.irrelevantIds.length > 0) {
    evIssues.push(`${verifiedEvidence.irrelevantIds.length} bukti tidak relevan dengan kompetensi target`);
  }
  checks.push({
    id: 'diverse_evidence',
    label: 'Bukti nyata terverifikasi dari konteks belajar beragam',
    passed: enoughEvidence,
    severity: 'blocking',
    detail:
      `${verifiedEvidence.verifiedIds.length}/${config.minEvidenceRecords} bukti terverifikasi · ` +
      `${verifiedEvidence.derivedContexts.length}/${config.minDistinctContexts} konteks terverifikasi` +
      (evIssues.length > 0 ? ` (${evIssues.join('; ')}).` : '.'),
  });

  // 5. Counterevidence considered
  const hasCounter =
    !config.requireCounterevidenceReview || proposal.counterevidenceNotes.length > 0;
  checks.push({
    id: 'counterevidence_reviewed',
    label: 'Alternatif penjelasan / kontra-bukti ditinjau',
    passed: hasCounter,
    severity: 'blocking',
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
  } else if (proposal.relatedCompetencyId && !getCanonicalEntity(proposal.relatedCompetencyId)) {
    ontologyOk = false;
    ontologyDetail = `relatedCompetencyId "${proposal.relatedCompetencyId}" tidak ditemukan di Canonical Graph.`;
  }
  checks.push({
    id: 'ontology_consistency',
    label: 'Konsisten dengan ontologi yang ada',
    passed: ontologyOk,
    severity: 'blocking',
    detail: ontologyDetail,
  });

  // 7. Pedagogical rationale
  const hasRationale = proposal.pedagogicalRationale.trim().length >= 20;
  checks.push({
    id: 'pedagogical_purpose',
    label: 'Tujuan pedagogis jelas',
    passed: hasRationale,
    severity: 'blocking',
    detail: hasRationale
      ? 'Alasan pedagogis terdokumentasi.'
      : 'Alasan pedagogis masih terlalu singkat atau kosong.',
  });

  // 8. Explicit confidence & mapping check (missing confidence NEVER silently passes)
  const confidenceStatus = classifyProposalConfidence(
    proposal.confidence,
    config.minConfidenceForValidation
  );
  const confidenceOk = !config.requireConfidenceScore
    ? confidenceStatus === 'valid' || confidenceStatus === 'missing'
    : confidenceStatus === 'valid';
  const mappingOk =
    !config.requireResourceMapping ||
    proposal.kind === 'new_intervention_mapping' ||
    proposal.operationalMeasure.trim().length > 0;

  let confDetail = 'Ambang keyakinan dan kesiapan pemetaan terpenuhi.';
  if (confidenceStatus === 'missing') {
    confDetail = 'Nilai confidence belum disediakan — tidak boleh lolos otomatis tanpa bukti keyakinan eksplisit.';
  } else if (confidenceStatus === 'invalid') {
    confDetail = 'Nilai confidence tidak valid (harus angka dalam rentang 0–1).';
  } else if (confidenceStatus === 'below_threshold') {
    confDetail = `Confidence ${(proposal.confidence ?? 0).toFixed(2)} di bawah ambang ${config.minConfidenceForValidation.toFixed(2)}.`;
  } else if (!mappingOk) {
    confDetail = 'Pemetaan operasional asesmen/sumber belum memadai.';
  }
  checks.push({
    id: 'confidence_and_mapping',
    label: 'Keyakinan eksplisit memadai & siap dipetakan',
    passed: confidenceOk && mappingOk,
    severity: 'blocking',
    detail: confDetail,
  });

  const allPassed = checks.every((c) => c.passed);
  const criticalFail = !ontologyOk || isExactDuplicate;
  let suggestedStatus: ProposalStatus = 'inconclusive';
  if (allPassed) {
    suggestedStatus = 'validated';
  } else if (criticalFail) {
    suggestedStatus = 'rejected';
  } else if (
    verifiedEvidence.verifiedIds.length >= 1 &&
    hasClearDef &&
    hasRationale &&
    (confidenceStatus === 'valid' || confidenceStatus === 'missing')
  ) {
    suggestedStatus = 'provisionally_supported';
  }

  return {
    eligibleForValidation: allPassed,
    suggestedStatus,
    confidenceStatus,
    overlapClassification: overlap.classification,
    verifiedEvidence,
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
  relatedCompetencyId?: string;
  definition: string;
  operationalMeasure: string;
  pedagogicalRationale: string;
  supportingEvidenceIds: string[];
  counterevidenceNotes?: string[];
  uncertaintyNotes?: string;
  confidence?: number;
  confidenceSource?: GraphProposal['confidenceSource'];
  source: ProposalOrigin;
}

export function createGraphProposal(
  input: CreateProposalInput,
  storedEvidence: readonly EvidenceRecord[] = []
): GraphProposal {
  const now = new Date().toISOString();
  const overlap = classifyEntityOverlap(input.proposedLabel, input.definition, input.kind, {
    fromId: input.fromId,
    toId: input.toId,
    type: input.proposedRelationshipType,
  });
  const verified = verifyProposalEvidence(
    {
      supportingEvidenceIds: input.supportingEvidenceIds,
      kind: input.kind,
      fromId: input.fromId,
      toId: input.toId,
      relatedCompetencyId: input.relatedCompetencyId,
    },
    storedEvidence
  );

  return {
    id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: input.kind,
    proposedLabel: input.proposedLabel.trim(),
    proposedEntityType: input.proposedEntityType,
    proposedRelationshipType: input.proposedRelationshipType,
    fromId: input.fromId,
    toId: input.toId,
    relatedCompetencyId: input.relatedCompetencyId,
    definition: input.definition.trim(),
    operationalMeasure: input.operationalMeasure.trim(),
    pedagogicalRationale: input.pedagogicalRationale.trim(),
    supportingEvidenceIds: [...new Set(input.supportingEvidenceIds.map((id) => id.trim()).filter(Boolean))],
    // Distinct contexts are strictly derived from verified stored EvidenceRecords.
    distinctContexts: verified.derivedContexts,
    counterevidenceNotes: input.counterevidenceNotes ?? [],
    overlappingEntityIds: overlap.overlappingIds,
    overlapClassification: overlap.classification,
    uncertaintyNotes:
      input.uncertaintyNotes?.trim() ||
      'Proposal ini masih berupa hipotesis; status validated pun tidak memodifikasi Canonical Competency Graph secara otomatis.',
    confidence: input.confidence,
    confidenceSource:
      typeof input.confidence === 'number' ? (input.confidenceSource ?? 'heuristic_app') : undefined,
    status: 'proposed',
    source: input.source,
    reviewProvenance: [],
    applicableGraphVersion: CANONICAL_GRAPH_VERSION,
    statusHistory: [
      {
        from: null,
        to: 'proposed',
        reason: `Diajukan oleh ${input.source} (belum ditinjau reviewer independen).`,
        timestamp: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Transitions a proposal through its governed lifecycle while recording independent
 * review provenance. Blocks promotion to `validated` unless ALL 8 governance checks pass.
 */
export function transitionProposalStatus(
  proposal: GraphProposal,
  targetStatus: ProposalStatus,
  reason: string,
  storedEvidence: readonly EvidenceRecord[] = [],
  reviewMeta?: { authority: ReviewAuthority; reviewerLabel: string },
  config: GovernanceConfig = DEFAULT_GOVERNANCE_CONFIG
): { ok: boolean; proposal: GraphProposal; error?: string; checks?: GovernanceCheckResult } {
  if (!VALID_TRANSITIONS[proposal.status].includes(targetStatus)) {
    return {
      ok: false,
      proposal,
      error: `Transisi status tidak diizinkan dari "${proposal.status}" ke "${targetStatus}".`,
    };
  }

  const governance = evaluateProposalGovernance(proposal, storedEvidence, config);
  if (targetStatus === 'validated' && !governance.eligibleForValidation) {
    return {
      ok: false,
      proposal,
      error:
        'Proposal belum memenuhi seluruh 8 pemeriksaan tata kelola (bukti nyata terverifikasi, confidence eksplisit, definisi, kontra-bukti).',
      checks: governance,
    };
  }

  const now = new Date().toISOString();
  const authority: ReviewAuthority = reviewMeta?.authority ?? 'automated_governance';
  const reviewerLabel = reviewMeta?.reviewerLabel?.trim() || 'Pemeriksaan Tata Kelola Aplikasi';

  return {
    ok: true,
    proposal: {
      ...proposal,
      distinctContexts: governance.verifiedEvidence.derivedContexts,
      overlapClassification: governance.overlapClassification,
      overlappingEntityIds:
        governance.overlapClassification === 'none'
          ? []
          : proposal.overlappingEntityIds,
      status: targetStatus,
      reviewProvenance: [
        ...proposal.reviewProvenance,
        {
          authority,
          reviewerLabel,
          decision: targetStatus,
          reason,
          timestamp: now,
        },
      ],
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

/**
 * Checks whether a proposal is ready as an integration CANDIDATE for deliberate
 * maintainer source-code update (NEVER auto-mutates CANONICAL_COMPETENCY_GRAPH).
 */
export function isReadyForMaintainerIntegration(
  proposal: GraphProposal,
  storedEvidence: readonly EvidenceRecord[] = [],
  config: GovernanceConfig = DEFAULT_GOVERNANCE_CONFIG
): boolean {
  return (
    proposal.status === 'validated' &&
    proposal.applicableGraphVersion === CANONICAL_GRAPH_VERSION &&
    evaluateProposalGovernance(proposal, storedEvidence, config).eligibleForValidation
  );
}

/** Packages a validated proposal into an exportable JSON candidate artifact. */
export function buildCanonicalIntegrationCandidate(
  proposal: GraphProposal,
  storedEvidence: readonly EvidenceRecord[] = []
): string | null {
  if (!isReadyForMaintainerIntegration(proposal, storedEvidence)) return null;
  const gov = evaluateProposalGovernance(proposal, storedEvidence);
  return JSON.stringify(
    {
      schema: 'rhetora-canonical-integration-candidate/v1',
      note: 'Requires deliberate source-code PR, canonical version bump, and regression tests. Never auto-applied at runtime.',
      targetGraphVersion: CANONICAL_GRAPH_VERSION,
      proposalId: proposal.id,
      kind: proposal.kind,
      proposedLabel: proposal.proposedLabel,
      proposedEntityType: proposal.proposedEntityType,
      proposedRelationshipType: proposal.proposedRelationshipType,
      fromId: proposal.fromId,
      toId: proposal.toId,
      relatedCompetencyId: proposal.relatedCompetencyId,
      definition: proposal.definition,
      operationalMeasure: proposal.operationalMeasure,
      pedagogicalRationale: proposal.pedagogicalRationale,
      verifiedEvidenceIds: gov.verifiedEvidence.verifiedIds,
      verifiedContexts: gov.verifiedEvidence.derivedContexts,
      confidence: proposal.confidence,
      confidenceSource: proposal.confidenceSource,
      proposalOrigin: proposal.source,
      reviewProvenance: proposal.reviewProvenance,
      exportedAt: new Date().toISOString(),
    },
    null,
    2
  );
}
