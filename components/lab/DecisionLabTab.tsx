'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Download,
  Loader2,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {
  DECISION_PRESETS,
  interpretAmbiguityProbability,
} from '@/lib/intelligence/decision-presets';
import type {
  DecisionAnswer,
  DecisionEvaluationResult,
  DecisionQuestionSpec,
  DecisionQuestionType,
  ExperimentRecord,
} from '@/lib/intelligence/types';

function formatPct(val: number): string {
  return `${(val * 100).toFixed(1)}%`;
}

function ProbBar({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  const pct = Math.max(0, Math.min(100, value * 100));
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs gap-2">
        <span className={`truncate ${highlight ? 'font-semibold text-[var(--ink)]' : 'text-[var(--ink-secondary)]'}`}>
          {label}
        </span>
        <span className="font-mono-num text-[var(--ink)] shrink-0">{formatPct(value)}</span>
      </div>
      <div className="h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
        <div
          className={`h-full transition-[width] duration-300 ${
            highlight ? 'bg-[var(--accent)]' : 'bg-[var(--ink-muted)]/60'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function AnswerCard({
  questionKey,
  answer,
  spec,
}: {
  questionKey: string;
  answer: DecisionAnswer;
  spec?: DecisionQuestionSpec;
}) {
  return (
    <div className="border border-[var(--border)] bg-[var(--canvas)] rounded-lg p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="font-mono-num text-xs font-semibold text-[var(--accent)]">{questionKey}</p>
          <p className="text-[11px] text-[var(--ink-muted)] uppercase tracking-wide mt-0.5">
            {answer.type}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-[var(--ink-muted)]">Confidence</p>
          <p className="font-mono-num text-sm font-semibold text-[var(--ink)]">
            {formatPct(answer.confidence)}
          </p>
        </div>
      </div>

      {spec?.instructions && (
        <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{spec.instructions}</p>
      )}

      {answer.type === 'noul' && (
        <div className="flex flex-col gap-2">
          <ProbBar label="P(Yes)" value={answer.noul} highlight={answer.noul >= 0.5} />
          <ProbBar label="P(No)" value={1 - answer.noul} highlight={answer.noul < 0.5} />
          {questionKey.toLowerCase().includes('ambigu') && (
            <p className="text-xs text-[var(--ink-secondary)] pt-1 border-t border-[var(--border)]">
              Interpretasi aplikasi:{' '}
              <strong className="text-[var(--ink)]">
                {interpretAmbiguityProbability(answer.noul).labelId}
              </strong>
            </p>
          )}
        </div>
      )}

      {answer.type === 'choice' && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-[var(--ink-secondary)]">
            Pilihan teratas:{' '}
            <strong className="font-mono-num text-[var(--ink)]">{answer.choice}</strong>
          </p>
          <div className="flex flex-col gap-2">
            {Object.entries(answer.probabilities)
              .sort(([, a], [, b]) => b - a)
              .map(([opt, prob]) => (
                <ProbBar
                  key={opt}
                  label={opt}
                  value={prob}
                  highlight={opt === answer.choice}
                />
              ))}
          </div>
        </div>
      )}

      {answer.type === 'score' && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-[var(--ink-secondary)]">
            Expected score (indeks 0-based):{' '}
            <strong className="font-mono-num text-[var(--ink)]">{answer.score.toFixed(3)}</strong>
            <span className="text-[var(--ink-muted)]">
              {' '}
              (clustering conf: {formatPct(answer.confidence)})
            </span>
          </p>
          <div className="flex flex-col gap-2">
            {Object.entries(answer.probabilities)
              .sort(([a], [b]) => Number(a) - Number(b))
              .map(([idx, prob]) => (
                <ProbBar
                  key={idx}
                  label={`Level ${idx}: ${answer.legend[idx] ?? ''}`}
                  value={prob}
                  highlight={
                    prob === Math.max(...Object.values(answer.probabilities))
                  }
                />
              ))}
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Menampilkan distribusi lengkap agar penyebaran antar-level tetap terlihat.
          </p>
        </div>
      )}
    </div>
  );
}

export function DecisionLabTab({
  enabled,
  onSaveExperiment,
}: {
  enabled: boolean;
  onSaveExperiment: (record: ExperimentRecord) => Promise<void>;
}) {
  const [presetId, setPresetId] = useState(DECISION_PRESETS[0].id);
  const [sharedInput, setSharedInput] = useState(DECISION_PRESETS[0].sharedInput);
  const [questionsJson, setQuestionsJson] = useState(
    JSON.stringify(DECISION_PRESETS[0].questions, null, 2)
  );
  const [manualLabel, setManualLabel] = useState('');
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<DecisionEvaluationResult | null>(null);
  const [lastParsedQuestions, setLastParsedQuestions] = useState<
    Record<string, DecisionQuestionSpec>
  >(DECISION_PRESETS[0].questions);
  const [savedNotice, setSavedNotice] = useState(false);

  const [newKey, setNewKey] = useState('');
  const [newType, setNewType] = useState<DecisionQuestionType>('noul');
  const [newInstructions, setNewInstructions] = useState('');

  const activePreset = DECISION_PRESETS.find((p) => p.id === presetId) ?? DECISION_PRESETS[0];

  const loadPreset = (id: string) => {
    const found = DECISION_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(id);
    setSharedInput(found.sharedInput);
    setQuestionsJson(JSON.stringify(found.questions, null, 2));
    setResult(null);
    setErrorMsg(null);
    setSavedNotice(false);
  };

  const addQuestionToJson = () => {
    const cleanKey = newKey.trim().replace(/[^A-Za-z0-9_-]/g, '_');
    if (!cleanKey || !newInstructions.trim()) return;
    try {
      const parsed = JSON.parse(questionsJson) as Record<string, DecisionQuestionSpec>;
      if (newType === 'noul') {
        parsed[cleanKey] = { type: 'noul', instructions: newInstructions.trim() };
      } else if (newType === 'choice') {
        parsed[cleanKey] = {
          type: 'choice',
          instructions: newInstructions.trim(),
          criteria: { option_a: 'First option', option_b: 'Second option', other: 'Other' },
        };
      } else {
        parsed[cleanKey] = {
          type: 'score',
          instructions: newInstructions.trim(),
          criteria: ['Low', 'Medium', 'High'],
        };
      }
      setQuestionsJson(JSON.stringify(parsed, null, 2));
      setNewKey('');
      setNewInstructions('');
    } catch {
      setErrorMsg('JSON pertanyaan saat ini tidak valid.');
    }
  };

  const removeQuestionKey = (key: string) => {
    try {
      const parsed = JSON.parse(questionsJson) as Record<string, DecisionQuestionSpec>;
      delete parsed[key];
      setQuestionsJson(JSON.stringify(parsed, null, 2));
    } catch {
      setErrorMsg('JSON pertanyaan saat ini tidak valid.');
    }
  };

  const runDecision = async () => {
    if (!enabled) {
      setErrorMsg('Gemini Decision 2 sedang dinonaktifkan di menu Pengaturan.');
      return;
    }
    setErrorMsg(null);
    setSavedNotice(false);
    let parsedQuestions: Record<string, DecisionQuestionSpec>;
    try {
      parsedQuestions = JSON.parse(questionsJson) as Record<string, DecisionQuestionSpec>;
    } catch {
      setErrorMsg('Format JSON daftar pertanyaan tidak valid.');
      return;
    }

    setRunning(true);
    try {
      const res = await fetch('/api/intelligence/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'evaluate', input: sharedInput, questions: parsedQuestions }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(`${data.code ?? res.status}: ${data.message ?? 'Gagal memanggil Decisions API.'}`);
        setResult(null);
        return;
      }
      setLastParsedQuestions(parsedQuestions);
      setResult(data as DecisionEvaluationResult);
    } catch {
      setErrorMsg('Tidak dapat terhubung ke endpoint /api/intelligence/decision.');
    } finally {
      setRunning(false);
    }
  };

  const handleSave = async () => {
    if (!result) return;
    const record: ExperimentRecord = {
      id: `dec-${Date.now()}`,
      kind: 'decision',
      title: activePreset.label,
      model: result.model,
      createdAt: result.evaluatedAt,
      summary: `${Object.keys(result.answers).length} keputusan · ${result.latencyMs} ms · ${result.usage.totalInputTokens ?? '?'} input token${manualLabel ? ` · Label manual: ${manualLabel}` : ''}`,
      payload: {
        sharedInput,
        questions: lastParsedQuestions,
        manualLabel: manualLabel || null,
        result,
      },
    };
    await onSaveExperiment(record);
    setSavedNotice(true);
  };

  const handleExport = () => {
    if (!result) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            preset: activePreset.label,
            manualLabel: manualLabel || null,
            sharedInput,
            questions: lastParsedQuestions,
            result,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rhetora-decision-${presetId}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  let parsedKeyList: string[] = [];
  try {
    parsedKeyList = Object.keys(JSON.parse(questionsJson) as Record<string, unknown>);
  } catch {
    parsedKeyList = [];
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Input & Question Builder */}
      <section className="xl:col-span-6 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <label htmlFor="decision-preset" className="text-xs font-medium text-[var(--ink-secondary)]">
            Preset Eksperimen (A–F & Adversarial)
          </label>
          <select
            id="decision-preset"
            value={presetId}
            onChange={(e) => loadPreset(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-sm px-3 py-2 text-[var(--ink)]"
          >
            {DECISION_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{activePreset.notesId}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="decision-shared-input" className="text-xs font-medium text-[var(--ink-secondary)]">
            Shared Input (teks atau JSON stringified — diperlakukan sebagai data tidak tepercaya)
          </label>
          <textarea
            id="decision-shared-input"
            rows={7}
            value={sharedInput}
            onChange={(e) => setSharedInput(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5 text-xs font-mono-num text-[var(--ink)] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="decision-questions-json" className="text-xs font-medium text-[var(--ink-secondary)]">
              Pertanyaan Terstruktur (JSON: noul / choice / score)
            </label>
            <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
              {parsedKeyList.length} item
            </span>
          </div>
          {parsedKeyList.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-1">
              {parsedKeyList.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => removeQuestionKey(k)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[var(--ink-secondary)] border border-[var(--border)] hover:border-rose-500 rounded px-2 py-0.5"
                  title={`Hapus pertanyaan ${k}`}
                >
                  {k}
                  <Trash2 className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}
          <textarea
            id="decision-questions-json"
            rows={8}
            value={questionsJson}
            onChange={(e) => setQuestionsJson(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5 text-xs font-mono-num text-[var(--ink)] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
        </div>

        {/* Quick Add Question Row */}
        <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-2.5">
          <p className="text-xs font-medium text-[var(--ink-secondary)]">Tambah pertanyaan cepat</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="id_pertanyaan"
              className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-mono-num text-[var(--ink)]"
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as DecisionQuestionType)}
              className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs text-[var(--ink)]"
            >
              <option value="noul">noul (Yes/No)</option>
              <option value="choice">choice (Single-select)</option>
              <option value="score">score (Rubrik)</option>
            </select>
            <button
              type="button"
              onClick={addQuestionToJson}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--ink)]"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah
            </button>
          </div>
          <input
            type="text"
            value={newInstructions}
            onChange={(e) => setNewInstructions(e.target.value)}
            placeholder="Tulis instruksi lengkap pertanyaan (model tidak melihat ID key)..."
            className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs text-[var(--ink)]"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <input
            type="text"
            value={manualLabel}
            onChange={(e) => setManualLabel(e.target.value)}
            placeholder="Label referensi manual opsional (mis. supported / ambiguous)"
            className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink)]"
          />
          <button
            type="button"
            disabled={running || !enabled}
            onClick={() => void runDecision()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Jalankan Batch
          </button>
        </div>
      </section>

      {/* Output & Probability Inspector */}
      <section className="xl:col-span-6 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
              Distribusi Probabilitas
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Output murni terstruktur dari gemini-decision-2 · 0 output tokens.
            </p>
          </div>
          {result && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink)]"
              >
                <Save className="w-3.5 h-3.5" /> {savedNotice ? 'Tersimpan' : 'Simpan'}
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink)]"
              >
                <Download className="w-3.5 h-3.5" /> JSON
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/50 bg-rose-50/70 dark:bg-rose-950/25 p-4 text-xs text-[var(--ink)] flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!result && !errorMsg && (
          <div className="py-12 text-center text-sm text-[var(--ink-muted)]">
            Pilih preset di kiri lalu tekan <strong>Jalankan Batch</strong> untuk melihat distribusi probabilitas aktual dari Decisions API.
          </div>
        )}

        {result && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                <p className="text-[var(--ink-muted)]">Model</p>
                <p className="font-mono-num font-semibold text-[var(--ink)] mt-0.5">
                  {result.model}
                </p>
              </div>
              <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                <p className="text-[var(--ink-muted)]">Latensi</p>
                <p className="font-mono-num font-semibold text-[var(--ink)] mt-0.5">
                  {result.latencyMs} ms
                </p>
              </div>
              <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                <p className="text-[var(--ink-muted)]">Input Tokens</p>
                <p className="font-mono-num font-semibold text-[var(--ink)] mt-0.5">
                  {result.usage.totalInputTokens ?? '—'}
                </p>
              </div>
              <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                <p className="text-[var(--ink-muted)]">Output Tokens</p>
                <p className="font-mono-num font-semibold text-[var(--ink)] mt-0.5">
                  {result.usage.totalOutputTokens}
                </p>
              </div>
            </div>

            {manualLabel && (
              <p className="text-xs text-[var(--ink-secondary)] border border-[var(--border)] rounded-lg px-3.5 py-2">
                Label referensi manual Anda:{' '}
                <strong className="text-[var(--ink)]">{manualLabel}</strong>
              </p>
            )}

            <div className="flex flex-col gap-3">
              {Object.entries(result.answers).map(([k, ans]) => (
                <AnswerCard
                  key={k}
                  questionKey={k}
                  answer={ans}
                  spec={lastParsedQuestions[k]}
                />
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
