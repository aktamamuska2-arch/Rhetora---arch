'use client';

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  GitBranch,
  Lock,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useRhetora } from '@/components/AppContext';
import {
  CANONICAL_COMPETENCY_GRAPH,
  buildCanonicalIntegrationCandidate,
  evaluateProposalGovernance,
  getCanonicalEntity,
  getRelationshipsForEntity,
  isReadyForMaintainerIntegration,
  runDiagnosticCycle,
  type AssessmentDimensionKind,
  type CanonicalEntity,
  type CompetencyEstimateStatus,
  type GraphEntityType,
  type InterventionOutcome,
  type OrchestrationCycleResult,
  type OverlapClassification,
  type ProposalKind,
  type ProposalOrigin,
  type ProposalStatus,
  type ReviewAuthority,
} from '@/lib/graph';

type SubView = 'canonical' | 'diagnostic' | 'proposals';

const ENTITY_TYPE_LABELS: Record<GraphEntityType, string> = {
  domain: 'Domain',
  assessment_dimension: 'Dimensi Asesmen',
  competency: 'Kompetensi',
  indicator: 'Indikator',
  error_pattern: 'Pola Error',
  intervention: 'Intervensi',
};

const DIMENSION_KIND_META: Record<
  AssessmentDimensionKind,
  { label: string; className: string; note: string }
> = {
  official_ielts_rubric: {
    label: 'Kriteria Resmi IELTS',
    className: 'text-sky-400 border-sky-500/40',
    note: 'Kriteria rubrik resmi IELTS Writing. Task Achievement khusus Task 1 dan Task Response khusus Task 2.',
  },
  official_outcome: {
    label: 'Hasil Resmi IELTS',
    className: 'text-emerald-400 border-emerald-500/40',
    note: 'Skor mentah Reading (0–40) dan estimasi band — bukan rubrik analitik empat kriteria.',
  },
  internal_diagnostic: {
    label: 'Diagnostik Internal Rhetora',
    className: 'text-amber-400 border-amber-500/40',
    note: 'Konstruk diagnostik internal Rhetora untuk melacak presisi membaca. Bukan kriteria rubrik resmi IELTS.',
  },
};

const STATUS_META: Record<
  CompetencyEstimateStatus,
  { label: string; className: string }
> = {
  insufficient_evidence: {
    label: 'Bukti belum cukup',
    className: 'text-[var(--ink-muted)] border-[var(--border)]',
  },
  weak: {
    label: 'Lemah',
    className: 'text-rose-400 border-rose-500/40',
  },
  inconsistent: {
    label: 'Tidak konsisten',
    className: 'text-amber-400 border-amber-500/40',
  },
  developing: {
    label: 'Berkembang',
    className: 'text-sky-400 border-sky-500/40',
  },
  improving: {
    label: 'Membaik',
    className: 'text-[var(--accent)] border-[var(--accent)]/40',
  },
  cross_context_consistent: {
    label: 'Konsisten lintas konteks',
    className: 'text-cyan-300 border-cyan-500/40',
  },
  transfer_verified: {
    label: 'Transfer terverifikasi',
    className: 'text-emerald-400 border-emerald-500/40',
  },
};

const INTERVENTION_OUTCOME_META: Record<
  InterventionOutcome,
  { label: string; className: string }
> = {
  pending: { label: 'Menunggu bukti baru', className: 'text-[var(--ink-muted)] border-[var(--border)]' },
  no_gain: { label: 'Belum ada peningkatan', className: 'text-rose-400 border-rose-500/40' },
  immediate_gain: { label: 'Kenaikan awal', className: 'text-sky-400 border-sky-500/40' },
  sustained_gain: { label: 'Peningkatan konsisten', className: 'text-[var(--accent)] border-[var(--accent)]/40' },
  cross_context_consistent: { label: 'Konsisten lintas konteks', className: 'text-cyan-300 border-cyan-500/40' },
  transfer_verified: { label: 'Transfer terverifikasi', className: 'text-emerald-400 border-emerald-500/40' },
};

const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  proposed: 'Diajukan',
  under_validation: 'Sedang divalidasi',
  provisionally_supported: 'Didukung sementara',
  validated: 'Tervalidasi (Kandidat)',
  rejected: 'Ditolak',
  inconclusive: 'Belum konklusif',
};

const PROPOSAL_ORIGIN_LABELS: Record<ProposalOrigin, string> = {
  user_submission: 'Pengajuan Pengguna / Kurator',
  generative_llm: 'Usulan Model Generatif',
  system_discovery: 'Temuan Sistem Otomatis',
};

const OVERLAP_LABELS: Record<OverlapClassification, { label: string; className: string }> = {
  none: { label: 'Tidak tumpang tindih', className: 'text-emerald-400' },
  related_distinct: { label: 'Terkait namun berbeda', className: 'text-sky-400' },
  potential_overlap: { label: 'Potensi tumpang tindih (perlu kurator)', className: 'text-amber-400' },
  exact_duplicate: { label: 'Duplikat eksak', className: 'text-rose-400' },
};

export function CompetencyGraphTab() {
  const {
    passages,
    questions,
    attempts,
    evidenceRecords,
    diagnosticGraph,
    latestDiagnosticCycle,
    graphProposals,
    submitGraphProposal,
    reviewGraphProposal,
    removeGraphProposal,
  } = useRhetora();

  const [subView, setSubView] = useState<SubView>('canonical');

  // Canonical Graph explorer state
  const [entityFilter, setEntityFilter] = useState<GraphEntityType | 'all'>('all');
  const [crossDomainOnly, setCrossDomainOnly] = useState(false);
  const [selectedEntityId, setSelectedEntityId] = useState<string>('dim:reading_precision');

  // Diagnostic orchestrator preview state (explicitly separated from live learner runs)
  const [diagTargetId, setDiagTargetId] = useState<string>('comp:paraphrase.recognition');
  const [simCycleResult, setSimCycleResult] = useState<OrchestrationCycleResult | null>(null);

  // Proposal Registry state — NO synthetic ev-sample-* placeholders
  const [propKind, setPropKind] = useState<ProposalKind>('new_indicator');
  const [propLabel, setPropLabel] = useState('');
  const [propRelatedCompId, setPropRelatedCompId] = useState<string>('comp:paraphrase.recognition');
  const [propOrigin, setPropOrigin] = useState<ProposalOrigin>('user_submission');
  const [propDefinition, setPropDefinition] = useState('');
  const [propMeasure, setPropMeasure] = useState('');
  const [propRationale, setPropRationale] = useState('');
  const [propSelectedEvidenceIds, setPropSelectedEvidenceIds] = useState<string[]>([]);
  const [propConfidenceInput, setPropConfidenceInput] = useState('');
  const [propCounterNote, setPropCounterNote] = useState('');
  const [reviewerLabel, setReviewerLabel] = useState('Kurator Lokal Rhetora');
  const [proposalFeedback, setProposalFeedback] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);

  const genuineEvidence = useMemo(
    () => evidenceRecords.filter((e) => !e.isSynthetic),
    [evidenceRecords]
  );

  const filteredEntities = useMemo(() => {
    return CANONICAL_COMPETENCY_GRAPH.entities.filter((e) => {
      if (entityFilter !== 'all' && e.type !== entityFilter) return false;
      if (crossDomainOnly && !e.crossDomain) return false;
      return true;
    });
  }, [entityFilter, crossDomainOnly]);

  const selectedEntity: CanonicalEntity | undefined = useMemo(
    () => getCanonicalEntity(selectedEntityId) ?? filteredEntities[0],
    [filteredEntities, selectedEntityId]
  );

  const selectedOutgoing = useMemo(
    () => (selectedEntity ? getRelationshipsForEntity(selectedEntity.id, 'outgoing') : []),
    [selectedEntity]
  );
  const selectedIncoming = useMemo(
    () => (selectedEntity ? getRelationshipsForEntity(selectedEntity.id, 'incoming') : []),
    [selectedEntity]
  );

  const competencyEntities = useMemo(
    () => CANONICAL_COMPETENCY_GRAPH.entities.filter((e) => e.type === 'competency'),
    []
  );

  const toggleEvidenceId = (id: string) => {
    setPropSelectedEvidenceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleRunSimulationCycle = () => {
    const targetEv = genuineEvidence.filter((e) => e.competencyId === diagTargetId);
    const signals = targetEv.slice(-3).map((ev) => ({
      source: ev.source,
      score: ev.score,
      uncertaintySource: ev.uncertaintySource,
      uncertaintyValue: ev.uncertaintyScore,
      rubricVersion: ev.rubricVersion,
    }));

    const res = runDiagnosticCycle({
      targetCompetencyId: diagTargetId,
      currentDiagnosticGraph: diagnosticGraph,
      allEvidence: genuineEvidence,
      signals,
      availableQuestions: questions,
      availablePassages: passages,
      attemptedQuestionIds: attempts.map((a) => a.questionId),
      executionMode: 'lab_simulation',
      explicitTrigger: true,
    });
    setSimCycleResult(res);
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setProposalFeedback(null);
    if (!propLabel.trim()) {
      setProposalFeedback({ kind: 'error', text: 'Nama usulan wajib diisi.' });
      return;
    }

    let parsedConfidence: number | undefined;
    if (propConfidenceInput.trim() !== '') {
      const num = Number(propConfidenceInput.trim());
      if (Number.isNaN(num)) {
        setProposalFeedback({
          kind: 'error',
          text: 'Nilai confidence harus berupa angka 0–1 (atau kosongkan agar berstatus belum tersedia).',
        });
        return;
      }
      parsedConfidence = num;
    }

    const counterNotes = propCounterNote.trim() ? [propCounterNote.trim()] : [];

    await submitGraphProposal({
      kind: propKind,
      proposedLabel: propLabel,
      proposedEntityType:
        propKind === 'new_competency'
          ? 'competency'
          : propKind === 'new_indicator'
            ? 'indicator'
            : propKind === 'new_error_pattern'
              ? 'error_pattern'
              : 'intervention',
      relatedCompetencyId: propRelatedCompId || undefined,
      definition: propDefinition,
      operationalMeasure: propMeasure,
      pedagogicalRationale: propRationale,
      supportingEvidenceIds: propSelectedEvidenceIds,
      counterevidenceNotes: counterNotes,
      confidence: parsedConfidence,
      confidenceSource: parsedConfidence !== undefined ? 'heuristic_app' : undefined,
      source: propOrigin,
    });

    setPropLabel('');
    setPropDefinition('');
    setPropMeasure('');
    setPropRationale('');
    setPropSelectedEvidenceIds([]);
    setPropConfidenceInput('');
    setPropCounterNote('');
    setProposalFeedback({
      kind: 'ok',
      text: 'Proposal tersimpan di Registry (mengacu ke bukti nyata tersimpan & belum mengubah Canonical Graph).',
    });
  };

  const handleTransition = async (id: string, target: ProposalStatus) => {
    setProposalFeedback(null);
    const authority: ReviewAuthority =
      target === 'validated' || target === 'rejected' || target === 'provisionally_supported'
        ? 'human_curator'
        : 'automated_governance';
    const res = await reviewGraphProposal(
      id,
      target,
      `Ditinjau melalui Proposal Registry V1.3.`,
      {
        authority,
        reviewerLabel: reviewerLabel.trim() || 'Kurator Lokal Rhetora',
      }
    );
    if (!res.ok) {
      setProposalFeedback({ kind: 'error', text: res.error ?? 'Transisi ditolak tata kelola.' });
    } else {
      setProposalFeedback({
        kind: 'ok',
        text: `Status proposal diperbarui ke "${PROPOSAL_STATUS_LABELS[target]}".`,
      });
    }
  };

  const handleDownloadCandidate = (proposalId: string) => {
    const proposal = graphProposals.find((p) => p.id === proposalId);
    if (!proposal) return;
    const json = buildCanonicalIntegrationCandidate(proposal, evidenceRecords);
    if (!json) {
      setProposalFeedback({
        kind: 'error',
        text: 'Proposal belum siap diekspor sebagai kandidat integrasi maintainer.',
      });
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rhetora-canonical-candidate-${proposal.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const observedCount = Object.keys(diagnosticGraph.competencyStates).length;
  const activeEvidenceForProposalComp = useMemo(
    () =>
      propRelatedCompId
        ? genuineEvidence.filter((e) => e.competencyId === propRelatedCompId)
        : genuineEvidence,
    [genuineEvidence, propRelatedCompId]
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Compact stats + subview switcher */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--ink-muted)] font-mono-num">
          <span className="whitespace-nowrap">
            Canonical:{' '}
            <strong className="text-[var(--ink)]">
              v{CANONICAL_COMPETENCY_GRAPH.version} · {CANONICAL_COMPETENCY_GRAPH.entities.length} entitas ·{' '}
              {CANONICAL_COMPETENCY_GRAPH.relationships.length} relasi
            </strong>
          </span>
          <span className="whitespace-nowrap">
            Bukti Nyata: <strong className="text-[var(--ink)]">{genuineEvidence.length}</strong>
          </span>
          <span className="whitespace-nowrap">
            Teramati: <strong className="text-[var(--ink)]">{observedCount}</strong>
          </span>
          <span className="whitespace-nowrap">
            Intervensi: <strong className="text-[var(--ink)]">{diagnosticGraph.interventions.length}</strong>
          </span>
          <span className="whitespace-nowrap">
            Proposal: <strong className="text-[var(--ink)]">{graphProposals.length}</strong>
          </span>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] self-start shrink-0">
          {(
            [
              ['canonical', 'Canonical Graph'],
              ['diagnostic', 'Learner Diagnostic'],
              ['proposals', 'Proposal Registry'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubView(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                subView === key
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. CANONICAL GRAPH (Read-Only, Immutable, v1.1.0 IELTS-Accurate Taxonomy) */}
      {subView === 'canonical' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>
                <strong>Canonical Graph v{CANONICAL_COMPETENCY_GRAPH.version} bersifat read-only &amp; frozen di runtime.</strong>{' '}
                Aktivitas pelajar maupun proposal tervalidasi tidak pernah memutasi ontologi secara otomatis.
              </span>
            </span>
            <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ink)]">
              <input
                type="checkbox"
                checked={crossDomainOnly}
                onChange={(e) => setCrossDomainOnly(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Hanya lintas domain (Reading + Writing)</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                'all',
                'domain',
                'assessment_dimension',
                'competency',
                'indicator',
                'error_pattern',
                'intervention',
              ] as const
            ).map((typeKey) => (
              <button
                key={typeKey}
                type="button"
                onClick={() => setEntityFilter(typeKey)}
                className={`px-2.5 py-1 rounded text-xs border transition-colors ${
                  entityFilter === typeKey
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent)]/10'
                    : 'border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {typeKey === 'all' ? 'Semua' : ENTITY_TYPE_LABELS[typeKey]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 flex flex-col gap-1.5 max-h-[540px] overflow-y-auto pr-1">
              {filteredEntities.map((entity) => {
                const active = selectedEntity?.id === entity.id;
                const dimMeta = entity.dimensionKind
                  ? DIMENSION_KIND_META[entity.dimensionKind]
                  : null;
                return (
                  <button
                    key={entity.id}
                    type="button"
                    onClick={() => setSelectedEntityId(entity.id)}
                    className={`w-full text-left rounded-lg border px-3.5 py-2.5 transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--surface)]'
                        : 'border-[var(--border)] bg-[var(--surface)]/50 hover:bg-[var(--surface)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--ink)]">{entity.labelId}</span>
                      <span className="text-[10px] font-mono-num text-[var(--ink-muted)] whitespace-nowrap">
                        {ENTITY_TYPE_LABELS[entity.type]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-[var(--ink-muted)] font-mono-num">
                      <span className="truncate">{entity.id}</span>
                      {entity.crossDomain && (
                        <span className="text-[var(--accent)] whitespace-nowrap">· Lintas domain</span>
                      )}
                      {dimMeta && (
                        <span className={`whitespace-nowrap ${dimMeta.className.split(' ')[0]}`}>
                          · {dimMeta.label}
                        </span>
                      )}
                      {entity.writingTaskScope && entity.writingTaskScope.length > 0 && (
                        <span className="text-[var(--ink-secondary)] whitespace-nowrap">
                          · {entity.writingTaskScope.map((t) => (t === 'task_1' ? 'Task 1' : 'Task 2')).join(' & ')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-4">
              {selectedEntity ? (
                <>
                  <div className="border-b border-[var(--border)] pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-mono-num text-[var(--accent)]">
                        {selectedEntity.id} · v{selectedEntity.version}
                      </span>
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        {ENTITY_TYPE_LABELS[selectedEntity.type]}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-semibold text-[var(--ink)]">
                      {selectedEntity.labelId}
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">{selectedEntity.label}</p>
                    <p className="text-sm text-[var(--ink-secondary)] mt-2 leading-relaxed">
                      {selectedEntity.description}
                    </p>

                    {selectedEntity.dimensionKind && (
                      <div
                        className={`mt-3 rounded-lg border px-3 py-2 text-xs ${DIMENSION_KIND_META[selectedEntity.dimensionKind].className} bg-[var(--surface-muted)]/40`}
                      >
                        <div className="font-medium flex flex-wrap items-center gap-2">
                          <span>{DIMENSION_KIND_META[selectedEntity.dimensionKind].label}</span>
                          {selectedEntity.writingTaskScope && selectedEntity.writingTaskScope.length > 0 && (
                            <span className="font-mono-num text-[11px] opacity-90">
                              [{selectedEntity.writingTaskScope.map((t) => (t === 'task_1' ? 'Task 1' : 'Task 2')).join(', ')}]
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[var(--ink-secondary)]">
                          {DIMENSION_KIND_META[selectedEntity.dimensionKind].note}
                        </p>
                      </div>
                    )}

                    {selectedEntity.crossDomain && (
                      <p className="mt-3 text-xs text-[var(--accent)] border-l-2 border-[var(--accent)]/60 pl-3">
                        Entitas bersama untuk {selectedEntity.domainIds.join(' + ')} tanpa duplikasi node.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <h4 className="text-xs font-medium text-[var(--ink)] mb-2">
                        Relasi keluar ({selectedOutgoing.length})
                      </h4>
                      {selectedOutgoing.length === 0 ? (
                        <p className="text-xs text-[var(--ink-muted)]">Tidak ada relasi keluar.</p>
                      ) : (
                        <div className="flex flex-col gap-2">
                          {selectedOutgoing.map((r) => {
                            const target = getCanonicalEntity(r.toId);
                            return (
                              <div
                                key={r.id}
                                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-1.5 font-mono-num">
                                  <span className="text-[var(--accent)]">{r.type}</span>
                                  <ArrowRight className="w-3 h-3 text-[var(--ink-muted)]" />
                                  <button
                                    type="button"
                                    onClick={() => setSelectedEntityId(r.toId)}
                                    className="text-[var(--ink)] hover:underline font-sans font-medium"
                                  >
                                    {target?.labelId ?? r.toId}
                                  </button>
                                  {r.isHypothesisOnly && (
                                    <span className="text-amber-400 font-sans ml-auto">
                                      Hipotesis diagnostik (bukan kausalitas pasti)
                                    </span>
                                  )}
                                </div>
                                <p className="text-[var(--ink-secondary)] mt-1">{r.rationale}</p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="text-xs font-medium text-[var(--ink)] mb-2">
                        Relasi masuk ({selectedIncoming.length})
                      </h4>
                      {selectedIncoming.length === 0 ? (
                        <p className="text-xs text-[var(--ink-muted)]">Tidak ada relasi masuk.</p>
                      ) : (
                        <div className="flex flex-col gap-2">
                          {selectedIncoming.map((r) => {
                            const src = getCanonicalEntity(r.fromId);
                            return (
                              <div
                                key={r.id}
                                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-1.5 font-mono-num">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedEntityId(r.fromId)}
                                    className="text-[var(--ink)] hover:underline font-sans font-medium"
                                  >
                                    {src?.labelId ?? r.fromId}
                                  </button>
                                  <ArrowRight className="w-3 h-3 text-[var(--ink-muted)]" />
                                  <span className="text-[var(--accent)]">{r.type}</span>
                                  {r.isHypothesisOnly && (
                                    <span className="text-amber-400 font-sans ml-auto">
                                      Hipotesis saja
                                    </span>
                                  )}
                                </div>
                                <p className="text-[var(--ink-secondary)] mt-1">{r.rationale}</p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* 2. LEARNER DIAGNOSTIC GRAPH (Isolated + Live vs Simulation separation) */}
      {subView === 'diagnostic' && (
        <div className="flex flex-col gap-6">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border)]">
              <div>
                <h3 className="text-sm font-medium text-[var(--ink)]">
                  Status Kompetensi Pelajar (Terisolasi dari Canonical Graph)
                </h3>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Memisahkan tegas <em>konsisten lintas konteks</em> (tanpa intervensi) dari <em>transfer terverifikasi</em> (setelah intervensi &amp; baseline).
                </p>
              </div>
              <Link to="/practice" className="text-xs text-[var(--accent)] hover:underline whitespace-nowrap">
                Tambah bukti di Bank Soal →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Kompetensi</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium">Estimasi</th>
                    <th className="py-2.5 px-4 font-medium">Observasi / Konteks</th>
                    <th className="py-2.5 px-4 font-medium">Riwayat / Ketidakpastian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {competencyEntities.map((comp) => {
                    const st = diagnosticGraph.competencyStates[comp.id];
                    const statusKey = st?.status ?? 'insufficient_evidence';
                    const meta = STATUS_META[statusKey];
                    return (
                      <tr key={comp.id} className="hover:bg-[var(--surface-muted)]/40">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[var(--ink)]">{comp.labelId}</div>
                          <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                            {comp.id}
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] whitespace-nowrap ${meta.className}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono-num text-[var(--ink)]">
                          {st?.estimate !== null && st?.estimate !== undefined
                            ? `${Math.round(st.estimate * 100)}%`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-4 font-mono-num text-[var(--ink-secondary)]">
                          {st ? `${st.observationCount} · ${st.distinctContexts.length} konteks` : '0 · 0 konteks'}
                        </td>
                        <td className="py-2.5 px-4 font-mono-num text-[var(--ink-muted)]">
                          <div>
                            {st?.uncertaintySource ?? 'insufficient_data'}
                            {st?.uncertaintyLevel !== null && st?.uncertaintyLevel !== undefined
                              ? ` (${st.uncertaintyLevel.toFixed(2)})`
                              : ''}
                          </div>
                          {st && st.history.length > 0 && (
                            <div className="text-[10px] opacity-80">
                              {st.history.length} snapshot tersimpan
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Intervention Outcomes */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3">
            <h3 className="text-sm font-medium text-[var(--ink)]">
              Riwayat Intervensi &amp; Evaluasi Transfer ({diagnosticGraph.interventions.length})
            </h3>
            {diagnosticGraph.interventions.length === 0 ? (
              <p className="text-xs text-[var(--ink-secondary)]">
                Belum ada intervensi aktif. Mulai latihan terarah dari panel diagnosis di{' '}
                <Link to="/practice" className="text-[var(--accent)] hover:underline">
                  Bank Soal
                </Link>{' '}
                untuk melacak dampak sebelum/sesudah dan transfer lintas konteks.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {diagnosticGraph.interventions.map((rec) => {
                  const outcomeMeta = INTERVENTION_OUTCOME_META[rec.outcome];
                  const compLabel = getCanonicalEntity(rec.competencyId)?.labelId ?? rec.competencyId;
                  return (
                    <div
                      key={rec.id}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3.5 text-xs flex flex-col gap-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-[var(--ink)]">{rec.strategy}</span>
                        <span className={`px-2 py-0.5 rounded border text-[10px] ${outcomeMeta.className}`}>
                          {outcomeMeta.label}
                        </span>
                      </div>
                      <div className="text-[var(--ink-secondary)]">{compLabel}</div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono-num text-[11px] text-[var(--ink-muted)]">
                        <span>
                          Sebelum: {typeof rec.beforeEstimate === 'number' ? `${Math.round(rec.beforeEstimate * 100)}%` : '—'}
                        </span>
                        <span>
                          Sesudah: {typeof rec.afterEstimate === 'number' ? `${Math.round(rec.afterEstimate * 100)}%` : '—'}
                        </span>
                        <span>Bukti pasca: {rec.postEvidenceIds?.length ?? 0}</span>
                        {rec.transferContextDomain && (
                          <span className="text-emerald-400">Transfer: {rec.transferContextDomain}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Competing Root-Cause Hypotheses */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[var(--accent)]" />
              <h3 className="text-sm font-medium text-[var(--ink)]">
                Hipotesis Akar Masalah Kompetitif ({diagnosticGraph.hypotheses.length})
              </h3>
            </div>
            {diagnosticGraph.hypotheses.length === 0 ? (
              <p className="text-xs text-[var(--ink-secondary)]">
                Belum ada hipotesis aktif. Hipotesis muncul otomatis ketika kompetensi berstatus <strong>lemah</strong> atau <strong>tidak konsisten</strong> dari bukti latihan nyata (dibatasi maks. 4 hipotesis terinformatif per kompetensi).
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {diagnosticGraph.hypotheses.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3.5 text-xs flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-amber-400">{h.status}</span>
                      <span className="font-mono-num text-[var(--ink-muted)]">
                        {h.uncertaintySource} · u={h.uncertaintyLevel.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-[var(--ink)] leading-relaxed">{h.summary}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono-num text-[11px] text-[var(--ink-muted)]">
                      <span>Pendukung: {h.supportingEvidenceIds.length}</span>
                      <span>Kontra-bukti: {h.contradictingEvidenceIds.length}</span>
                      <span>Alternatif: {h.alternativeHypothesisIds.length}</span>
                    </div>
                    <p className="text-[var(--ink-secondary)]">{h.recommendedDiagnosticAction}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Learner Run vs Lab Simulation Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Live learner activity */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-[var(--ink)]">
                  Aktivitas Pelajar Nyata
                </h3>
                <span className="font-mono-num text-[10px] text-emerald-400 border border-emerald-500/40 rounded px-2 py-0.5">
                  live_learner_activity
                </span>
              </div>
              {!latestDiagnosticCycle ? (
                <p className="text-xs text-[var(--ink-secondary)]">
                  Belum ada siklus diagnosis yang dijalankan dari latihan Reading nyata. Buka{' '}
                  <Link to="/practice" className="text-[var(--accent)] hover:underline">
                    Bank Soal
                  </Link>{' '}
                  dan klik <strong>Diagnosis Mendalam</strong> setelah menjawab soal untuk melihat jejak eksekusi nyata di sini.
                </p>
              ) : (
                <CycleSummaryBlock cycle={latestDiagnosticCycle} />
              )}
            </div>

            {/* Lab Simulation Preview */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-[var(--ink)]">
                  Simulasi Preview Lab
                </h3>
                <span className="font-mono-num text-[10px] text-amber-400 border border-amber-500/40 rounded px-2 py-0.5">
                  lab_simulation
                </span>
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                Menjalankan orkestrator deterministik terbatas tanpa memanggil LLM/Decision 2 maupun menyimpan perubahan ke state belajar.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={diagTargetId}
                  onChange={(e) => setDiagTargetId(e.target.value)}
                  className="flex-1 min-w-[180px] rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
                >
                  {competencyEntities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.labelId}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleRunSimulationCycle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-ink,#071316)] text-xs font-medium hover:opacity-90 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  Uji Simulasi
                </button>
              </div>
              {simCycleResult && <CycleSummaryBlock cycle={simCycleResult} />}
            </div>
          </div>
        </div>
      )}

      {/* 3. PROPOSAL REGISTRY (Verified Real Evidence Governance) */}
      {subView === 'proposals' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateProposal}
            className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3 self-start"
          >
            <h3 className="text-sm font-medium text-[var(--ink)] flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[var(--accent)]" />
              Ajukan Proposal Ekspansi
            </h3>
            <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
              Seluruh bukti wajib dipilih dari <strong>EvidenceRecord nyata tersimpan</strong> (non-sintetis). Nilai <em>confidence</em> kosong tidak akan lolos otomatis.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[var(--ink-secondary)]">Jenis Proposal</label>
                <select
                  value={propKind}
                  onChange={(e) => setPropKind(e.target.value as ProposalKind)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
                >
                  <option value="new_indicator">Indikator Baru</option>
                  <option value="new_competency">Kompetensi Baru</option>
                  <option value="new_error_pattern">Pola Error Baru</option>
                  <option value="new_intervention_mapping">Pemetaan Intervensi Baru</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[var(--ink-secondary)]">Asal Usulan</label>
                <select
                  value={propOrigin}
                  onChange={(e) => setPropOrigin(e.target.value as ProposalOrigin)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
                >
                  <option value="user_submission">Pengajuan Pengguna</option>
                  <option value="generative_llm">Model Generatif</option>
                  <option value="system_discovery">Temuan Sistem</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--ink-secondary)]">Kompetensi Terkait</label>
              <select
                value={propRelatedCompId}
                onChange={(e) => {
                  setPropRelatedCompId(e.target.value);
                  setPropSelectedEvidenceIds([]);
                }}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
              >
                {competencyEntities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.labelId}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--ink-secondary)]">Label Usulan</label>
              <input
                value={propLabel}
                onChange={(e) => setPropLabel(e.target.value)}
                placeholder="Mis. Deteksi hedging modal bertingkat"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--ink-secondary)]">Definisi Operasional</label>
              <textarea
                rows={2}
                value={propDefinition}
                onChange={(e) => setPropDefinition(e.target.value)}
                placeholder="Jelaskan batas konsep secara spesifik (min. 25 karakter)..."
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--ink-secondary)]">Cara Pengamatan / Pengukuran</label>
              <input
                value={propMeasure}
                onChange={(e) => setPropMeasure(e.target.value)}
                placeholder="Bagaimana hal ini diukur dari jawaban siswa?"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--ink-secondary)]">Alasan Pedagogis</label>
              <input
                value={propRationale}
                onChange={(e) => setPropRationale(e.target.value)}
                placeholder="Mengapa ini penting bagi pembelajaran Reading/Writing?"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--ink-secondary)]">
                Pilih Bukti Nyata Tersimpan ({propSelectedEvidenceIds.length} dipilih)
              </label>
              {activeEvidenceForProposalComp.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-[11px] text-[var(--ink-muted)]">
                  Belum ada EvidenceRecord nyata untuk kompetensi ini. Selesaikan soal terkait di{' '}
                  <Link to="/practice" className="text-[var(--accent)] hover:underline">
                    Bank Soal
                  </Link>{' '}
                  — placeholder sintetis tidak lagi diizinkan.
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 divide-y divide-[var(--border)]">
                  {activeEvidenceForProposalComp.map((ev) => (
                    <label
                      key={ev.id}
                      className="flex items-start gap-2 px-2.5 py-1.5 text-[11px] cursor-pointer hover:bg-[var(--surface-muted)]"
                    >
                      <input
                        type="checkbox"
                        checked={propSelectedEvidenceIds.includes(ev.id)}
                        onChange={() => toggleEvidenceId(ev.id)}
                        className="mt-0.5 accent-[var(--accent)]"
                      />
                      <div className="min-w-0">
                        <div className="font-mono-num text-[var(--ink)] truncate">
                          {ev.id} · skor {Math.round(ev.score * 100)}%
                        </div>
                        <div className="text-[var(--ink-muted)]">
                          konteks: {ev.contextDomain} · {ev.source}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[var(--ink-secondary)]">
                  Confidence Eksplisit (0–1, opsional)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min={0}
                  max={1}
                  value={propConfidenceInput}
                  onChange={(e) => setPropConfidenceInput(e.target.value)}
                  placeholder="Kosong = ditolak gate"
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)] font-mono-num"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[var(--ink-secondary)]">Label Reviewer</label>
                <input
                  value={reviewerLabel}
                  onChange={(e) => setReviewerLabel(e.target.value)}
                  placeholder="Kurator Lokal"
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--ink-secondary)]">Tinjauan Kontra-bukti</label>
              <input
                value={propCounterNote}
                onChange={(e) => setPropCounterNote(e.target.value)}
                placeholder="Penjelasan alternatif yang telah dibandingkan..."
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
              />
            </div>

            <button
              type="submit"
              className="mt-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-ink,#071316)] text-xs font-medium hover:opacity-90"
            >
              Simpan ke Proposal Registry
            </button>

            {proposalFeedback && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  proposalFeedback.kind === 'ok'
                    ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/5'
                    : 'border-rose-500/40 text-rose-400 bg-rose-500/5'
                }`}
              >
                {proposalFeedback.text}
              </div>
            )}
          </form>

          <div className="lg:col-span-7 flex flex-col gap-4">
            {graphProposals.length === 0 ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--ink-secondary)] flex flex-col items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-[var(--accent)] opacity-80" />
                <p>
                  Belum ada proposal ekspansi. Ajukan usulan menggunakan bukti nyata untuk menguji 8 pemeriksaan tata kelola sebelum menghasilkan kandidat integrasi maintainer.
                </p>
              </div>
            ) : (
              graphProposals.map((p) => {
                const gov = evaluateProposalGovernance(p, evidenceRecords);
                const passedCount = gov.checks.filter((c) => c.passed).length;
                const readyCandidate = isReadyForMaintainerIntegration(p, evidenceRecords);
                const overlapMeta = OVERLAP_LABELS[gov.overlapClassification];

                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
                          <span className="text-[var(--accent)]">
                            {PROPOSAL_STATUS_LABELS[p.status]}
                          </span>
                          <span className="text-[var(--ink-muted)]">·</span>
                          <span className="text-[var(--ink-muted)]">
                            {passedCount}/8 cek lolos
                          </span>
                          <span className="text-[var(--ink-muted)]">·</span>
                          <span className={overlapMeta.className}>{overlapMeta.label}</span>
                        </div>
                        <h4 className="text-sm font-medium text-[var(--ink)] mt-0.5">
                          {p.proposedLabel}
                        </h4>
                        <p className="text-xs text-[var(--ink-secondary)] mt-1">{p.definition}</p>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1.5 text-[10px] font-mono-num text-[var(--ink-muted)]">
                          <span>Asal: {PROPOSAL_ORIGIN_LABELS[p.source] ?? p.source}</span>
                          <span>Confidence: {gov.confidenceStatus}</span>
                          <span>
                            Bukti sah: {gov.verifiedEvidence.verifiedIds.length} (
                            {gov.verifiedEvidence.derivedContexts.length} konteks)
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeGraphProposal(p.id)}
                        title="Hapus proposal"
                        className="p-1.5 rounded text-[var(--ink-muted)] hover:text-rose-400 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                      {gov.checks.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-start gap-1.5 rounded border border-[var(--border)] px-2.5 py-1.5"
                        >
                          {c.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="text-[var(--ink)]">{c.label}</div>
                            <div className="text-[var(--ink-muted)]">{c.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {p.reviewProvenance && p.reviewProvenance.length > 0 && (
                      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 px-3 py-2 text-[11px] flex flex-col gap-1">
                        <div className="font-medium text-[var(--ink-secondary)]">
                          Jejak Tinjauan Independen
                        </div>
                        {p.reviewProvenance.map((rev, idx) => (
                          <div key={`${rev.timestamp}-${idx}`} className="font-mono-num text-[var(--ink-muted)]">
                            {rev.reviewerLabel} ({rev.authority}) → {rev.decision} · {rev.reason}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]">
                      {p.status === 'proposed' && (
                        <button
                          type="button"
                          onClick={() => handleTransition(p.id, 'under_validation')}
                          className="px-2.5 py-1 rounded border border-[var(--border)] text-xs text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                        >
                          Mulai Validasi
                        </button>
                      )}
                      {(p.status === 'under_validation' || p.status === 'provisionally_supported') && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleTransition(p.id, 'provisionally_supported')}
                            className="px-2.5 py-1 rounded border border-[var(--border)] text-xs text-amber-400 hover:bg-[var(--surface-muted)]"
                          >
                            Dukung Sementara
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTransition(p.id, 'validated')}
                            className="px-2.5 py-1 rounded border border-[var(--accent)]/50 text-xs text-[var(--accent)] hover:bg-[var(--accent)]/10"
                          >
                            Validasi (Uji Gate)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTransition(p.id, 'rejected')}
                            className="px-2.5 py-1 rounded border border-rose-500/40 text-xs text-rose-400 hover:bg-rose-500/10"
                          >
                            Tolak
                          </button>
                        </>
                      )}
                      {p.status === 'rejected' && (
                        <button
                          type="button"
                          onClick={() => handleTransition(p.id, 'under_validation')}
                          className="px-2.5 py-1 rounded border border-[var(--border)] text-xs text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                        >
                          Tinjau Ulang
                        </button>
                      )}
                      {readyCandidate && (
                        <button
                          type="button"
                          onClick={() => handleDownloadCandidate(p.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-emerald-500/50 text-xs text-emerald-400 hover:bg-emerald-500/10"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Unduh Kandidat JSON (Maintainer)
                        </button>
                      )}
                      {!gov.eligibleForValidation && (
                        <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-amber-400">
                          <AlertTriangle className="w-3 h-3" />
                          Belum siap jadi kandidat integrasi
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CycleSummaryBlock({ cycle }: { cycle: OrchestrationCycleResult }) {
  return (
    <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--border)]">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-2.5">
          <div className="text-[var(--ink-muted)] text-[11px]">Status Akhir</div>
          <div className="font-mono-num text-[var(--ink)] mt-0.5 font-medium">
            {cycle.finalStage}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-2.5">
          <div className="text-[var(--ink-muted)] text-[11px]">Retrieval</div>
          <div className="font-mono-num text-[var(--ink)] mt-0.5 font-medium truncate">
            {cycle.interventionPlan?.retrievalDecision?.modeUsed ?? '—'}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-2.5">
          <div className="text-[var(--ink-muted)] text-[11px]">Tier Intervensi</div>
          <div className="font-mono-num text-[var(--accent)] mt-0.5 font-medium truncate">
            {cycle.interventionPlan?.selectionTier ?? '—'}
          </div>
        </div>
      </div>

      {cycle.degradedProviders.length > 0 && (
        <p className="text-[11px] text-amber-400">
          Degradasi aman: {cycle.degradedProviders.join(', ')} tidak tersedia.
        </p>
      )}

      <ol className="flex flex-col gap-1 text-[11px]">
        {cycle.trace.map((step, i) => (
          <li
            key={`${step.stage}-${i}`}
            className="flex flex-wrap items-baseline gap-1.5 rounded border border-[var(--border)] px-2.5 py-1"
          >
            <span className="font-mono-num text-[var(--ink-muted)]">{i + 1}.</span>
            <span className="font-mono-num text-[var(--ink)]">{step.stage}</span>
            <span
              className={`font-mono-num text-[10px] ${
                step.status === 'ok'
                  ? 'text-emerald-400'
                  : step.status === 'degraded'
                    ? 'text-amber-400'
                    : 'text-[var(--ink-muted)]'
              }`}
            >
              [{step.status}]
            </span>
            <span className="text-[var(--ink-secondary)]">{step.detail}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
