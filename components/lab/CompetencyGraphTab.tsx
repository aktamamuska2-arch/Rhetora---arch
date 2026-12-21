'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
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
  canPromoteToCanonical,
  evaluateProposalGovernance,
  getCanonicalEntity,
  getRelationshipsForEntity,
  runDiagnosticCycle,
  type CanonicalEntity,
  type CompetencyEstimateStatus,
  type GraphEntityType,
  type OrchestrationCycleResult,
  type ProposalKind,
  type ProposalStatus,
} from '@/lib/graph';

type SubView = 'canonical' | 'diagnostic' | 'proposals';

const ENTITY_TYPE_LABELS: Record<GraphEntityType, string> = {
  domain: 'Domain',
  assessment_dimension: 'Dimensi Resmi',
  competency: 'Kompetensi',
  indicator: 'Indikator',
  error_pattern: 'Pola Error',
  intervention: 'Intervensi',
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
  transfer_verified: {
    label: 'Transfer terverifikasi',
    className: 'text-emerald-400 border-emerald-500/40',
  },
};

const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  proposed: 'Diajukan',
  under_validation: 'Sedang divalidasi',
  provisionally_supported: 'Didukung sementara',
  validated: 'Tervalidasi',
  rejected: 'Ditolak',
  inconclusive: 'Belum konklusif',
};

export function CompetencyGraphTab() {
  const {
    questions,
    attempts,
    evidenceRecords,
    diagnosticGraph,
    graphProposals,
    submitGraphProposal,
    reviewGraphProposal,
    removeGraphProposal,
  } = useRhetora();

  const [subView, setSubView] = useState<SubView>('canonical');

  // Canonical Graph explorer state
  const [entityFilter, setEntityFilter] = useState<GraphEntityType | 'all'>('all');
  const [crossDomainOnly, setCrossDomainOnly] = useState(false);
  const [selectedEntityId, setSelectedEntityId] = useState<string>('comp:paraphrase.recognition');

  // Diagnostic orchestrator preview state
  const [diagTargetId, setDiagTargetId] = useState<string>('comp:paraphrase.recognition');
  const [cycleResult, setCycleResult] = useState<OrchestrationCycleResult | null>(null);

  // Proposal Registry state
  const [propLabel, setPropLabel] = useState('');
  const [propKind, setPropKind] = useState<ProposalKind>('new_indicator');
  const [propDefinition, setPropDefinition] = useState('');
  const [propMeasure, setPropMeasure] = useState('');
  const [propRationale, setPropRationale] = useState('');
  const [propContexts, setPropContexts] = useState('environment');
  const [propEvidenceCount, setPropEvidenceCount] = useState(1);
  const [propCounterNote, setPropCounterNote] = useState('');
  const [proposalFeedback, setProposalFeedback] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);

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

  const handleRunCycle = () => {
    const targetEv = evidenceRecords.filter((e) => e.competencyId === diagTargetId);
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
      allEvidence: evidenceRecords,
      signals,
      availableQuestions: questions,
      attemptedQuestionIds: attempts.map((a) => a.questionId),
    });
    setCycleResult(res);
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setProposalFeedback(null);
    if (!propLabel.trim()) {
      setProposalFeedback({ kind: 'error', text: 'Nama usulan wajib diisi.' });
      return;
    }
    const contexts = propContexts
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const evIds = Array.from({ length: Math.max(0, propEvidenceCount) }, (_, i) => `ev-sample-${i + 1}`);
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
      definition: propDefinition,
      operationalMeasure: propMeasure,
      pedagogicalRationale: propRationale,
      supportingEvidenceIds: evIds,
      distinctContexts: contexts,
      counterevidenceNotes: counterNotes,
      source: 'human_review',
    });

    setPropLabel('');
    setPropDefinition('');
    setPropMeasure('');
    setPropRationale('');
    setPropCounterNote('');
    setProposalFeedback({
      kind: 'ok',
      text: 'Proposal tersimpan di Registry (belum mengubah Canonical Graph).',
    });
  };

  const handleFillStrongSample = () => {
    setPropKind('new_indicator');
    setPropLabel('Deteksi hedging modal bertingkat');
    setPropDefinition(
      'Kemampuan membedakan kepastian klaim saat penulis menggabungkan modal verb dan adverbia (mis. may arguably suggest).'
    );
    setPropMeasure(
      'Skor akurasi pada 3 soal TFNG/parafrase dengan frasa hedging majemuk di lintas topik akademik.'
    );
    setPropRationale(
      'Membantu siswa tidak menyamakan klaim tentatif dengan fakta mutlak pada teks akademik maupun esai Task 2.'
    );
    setPropContexts('environment, natural_sciences');
    setPropEvidenceCount(3);
    setPropCounterNote(
      'Telah dibandingkan dengan ind:distinguish_quantifier_shift; modal hedging memiliki mekanisme berbeda dari kuantifier numerik.'
    );
  };

  const handleTransition = async (id: string, target: ProposalStatus) => {
    setProposalFeedback(null);
    const res = await reviewGraphProposal(
      id,
      target,
      `Ditinjau melalui Proposal Registry pada lab V1.2.`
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

  const observedCount = Object.keys(diagnosticGraph.competencyStates).length;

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
            Bukti: <strong className="text-[var(--ink)]">{evidenceRecords.length}</strong>
          </span>
          <span className="whitespace-nowrap">
            Teramati: <strong className="text-[var(--ink)]">{observedCount}</strong>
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

      {/* 1. CANONICAL GRAPH (Read-Only, Immutable) */}
      {subView === 'canonical' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>
                <strong>Canonical Graph bersifat read-only &amp; frozen di runtime.</strong> Aktivitas pelajar maupun usulan AI tidak pernah mengubah ontologi ini secara otomatis.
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
            {(['all', 'domain', 'assessment_dimension', 'competency', 'indicator', 'error_pattern', 'intervention'] as const).map(
              (typeKey) => (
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
              )
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 flex flex-col gap-1.5 max-h-[520px] overflow-y-auto pr-1">
              {filteredEntities.map((entity) => {
                const active = selectedEntity?.id === entity.id;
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
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-[var(--ink-muted)] font-mono-num">
                      <span className="truncate">{entity.id}</span>
                      {entity.crossDomain && (
                        <span className="text-[var(--accent)] whitespace-nowrap">· Lintas domain</span>
                      )}
                      {entity.isOfficialAssessmentDimension && (
                        <span className="text-sky-400 whitespace-nowrap">· Dimensi resmi</span>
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
                    {selectedEntity.isOfficialAssessmentDimension && (
                      <p className="mt-3 text-xs text-sky-400 border-l-2 border-sky-400/60 pl-3">
                        Dimensi rubrik resmi IELTS dipisahkan tegas dari kompetensi diagnostik agar nilai rubrik tidak bercampur dengan hipotesis akar masalah.
                      </p>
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

      {/* 2. LEARNER DIAGNOSTIC GRAPH */}
      {subView === 'diagnostic' && (
        <div className="flex flex-col gap-6">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
              <div>
                <h3 className="text-sm font-medium text-[var(--ink)]">
                  Status Kompetensi Pelajar (Terisolasi dari Canonical Graph)
                </h3>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Membedakan tegas antara data belum cukup, lemah, tidak konsisten, berkembang, membaik, dan transfer terverifikasi.
                </p>
              </div>
              <Link href="/practice" className="text-xs text-[var(--accent)] hover:underline whitespace-nowrap">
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
                    <th className="py-2.5 px-4 font-medium">Sumber Ketidakpastian</th>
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
                          <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] ${meta.className}`}>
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
                          {st?.uncertaintySource ?? 'insufficient_data'}
                          {st?.uncertaintyLevel !== null && st?.uncertaintyLevel !== undefined
                            ? ` (${st.uncertaintyLevel.toFixed(2)})`
                            : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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
                Belum ada hipotesis aktif. Hipotesis akan muncul otomatis ketika ada kompetensi berstatus <strong>lemah</strong> atau <strong>tidak konsisten</strong> dari bukti latihan nyata, lengkap dengan bukti pendukung dan kontra-bukti.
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

          {/* Bounded Deterministic Orchestrator Preview */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-medium text-[var(--ink)]">
                  Bounded Diagnostic Orchestrator
                </h3>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Pipeline deterministik 7 tahap (tanpa loop agen tak terbatas) untuk merekonsiliasi bukti dan memilih intervensi.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={diagTargetId}
                  onChange={(e) => setDiagTargetId(e.target.value)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
                >
                  {competencyEntities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.labelId}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleRunCycle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-ink,#071316)] text-xs font-medium hover:opacity-90 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  Jalankan Siklus
                </button>
              </div>
            </div>

            {cycleResult && (
              <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3">
                    <div className="text-[var(--ink-muted)]">Status Akhir</div>
                    <div className="font-mono-num text-[var(--ink)] mt-0.5 font-medium">
                      {cycleResult.finalStage}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3">
                    <div className="text-[var(--ink-muted)]">Rekonsiliasi Sinyal</div>
                    <div className="font-mono-num text-[var(--ink)] mt-0.5 font-medium">
                      {cycleResult.reconciliation?.agreement ?? '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3">
                    <div className="text-[var(--ink-muted)]">Rekomendasi Sumber</div>
                    <div className="font-mono-num text-[var(--accent)] mt-0.5 font-medium">
                      {cycleResult.interventionPlan?.resourceAction ?? '—'}
                    </div>
                  </div>
                </div>

                <ol className="flex flex-col gap-1.5 text-xs">
                  {cycleResult.trace.map((step, i) => (
                    <li
                      key={`${step.stage}-${i}`}
                      className="flex flex-wrap items-center gap-2 rounded border border-[var(--border)] px-3 py-1.5"
                    >
                      <span className="font-mono-num text-[var(--ink-muted)] w-4">{i + 1}.</span>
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
            )}
          </div>
        </div>
      )}

      {/* 3. PROPOSAL REGISTRY (Evidence-Governed Expansion) */}
      {subView === 'proposals' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateProposal}
            className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3 self-start"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-[var(--ink)] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[var(--accent)]" />
                Ajukan Proposal Ekspansi
              </h3>
              <button
                type="button"
                onClick={handleFillStrongSample}
                className="text-[11px] text-[var(--accent)] hover:underline"
              >
                Isi contoh lengkap
              </button>
            </div>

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

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[var(--ink-secondary)]">Konteks (koma)</label>
                <input
                  value={propContexts}
                  onChange={(e) => setPropContexts(e.target.value)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[var(--ink-secondary)]">Jumlah Bukti</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={propEvidenceCount}
                  onChange={(e) => setPropEvidenceCount(Number(e.target.value))}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--ink)] font-mono-num"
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
                  Belum ada proposal ekspansi. Ajukan usulan baru di sebelah kiri untuk menguji 8 pemeriksaan tata kelola sebelum promosi ke Canonical Graph.
                </p>
              </div>
            ) : (
              graphProposals.map((p) => {
                const gov = evaluateProposalGovernance(p);
                const passedCount = gov.checks.filter((c) => c.passed).length;
                const promotable = canPromoteToCanonical(p);

                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
                          <span className="text-[var(--accent)]">
                            {PROPOSAL_STATUS_LABELS[p.status]}
                          </span>
                          <span className="text-[var(--ink-muted)]">·</span>
                          <span className="text-[var(--ink-muted)]">
                            {passedCount}/8 pemeriksaan lolos
                          </span>
                          {promotable && (
                            <span className="text-emerald-400">· Siap promosi manual</span>
                          )}
                        </div>
                        <h4 className="text-sm font-medium text-[var(--ink)] mt-0.5">
                          {p.proposedLabel}
                        </h4>
                        <p className="text-xs text-[var(--ink-secondary)] mt-1">{p.definition}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeGraphProposal(p.id)}
                        title="Hapus proposal"
                        className="p-1.5 rounded text-[var(--ink-muted)] hover:text-rose-400"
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

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border)]">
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
                      {!gov.eligibleForValidation && (
                        <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-amber-400">
                          <AlertTriangle className="w-3 h-3" />
                          Belum dapat dipromosikan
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
