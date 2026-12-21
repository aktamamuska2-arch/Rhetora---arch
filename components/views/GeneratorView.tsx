'use client';

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Save, Sparkles, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import {
  ACADEMIC_DOMAINS,
  EXERCISE_TYPE_LABELS,
  STAGE_1_CHAPTERS,
} from '@/lib/rhetora/curriculum';
import type {
  CefrTarget,
  DifficultyLevel,
  DomainId,
  ExerciseType,
  Passage,
  Question,
} from '@/lib/rhetora/types';

interface GenResponse {
  passage: Passage;
  approvedQuestions: Question[];
  rejectedQuestions: Question[];
  passageIssues?: string[];
  providerUsed: string;
  modelUsed: string;
  reviewRan: boolean;
  reviewSummary?: string;
  durationMs: number;
  message?: string;
}

const ALL_TYPES = Object.keys(EXERCISE_TYPE_LABELS) as ExerciseType[];

export function GeneratorView() {
  const { aiSettings, sessionCredentials, saveGeneratedBatch } = useRhetora();

  const [chapterId, setChapterId] = useState('ch01');
  const [domainId, setDomainId] = useState<DomainId>('environment');
  const [cefrTarget, setCefrTarget] = useState<CefrTarget>('B2+');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(3);
  const [questionCount, setQuestionCount] = useState(6);
  const [passageWordCount, setPassageWordCount] = useState(380);
  const [selectedTypes, setSelectedTypes] = useState<ExerciseType[]>([
    'multiple_choice',
    'true_false_not_given',
    'sentence_completion',
  ]);
  const [customInstructions, setCustomInstructions] = useState('');
  const [runAiReview, setRunAiReview] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenResponse | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const genRoute = aiSettings.routing.question_generator;
  const valRoute = aiSettings.routing.question_validator;

  const toggleType = (t: ExerciseType) => {
    setSelectedTypes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : [...prev, t]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    setSavedId(null);

    try {
      const apiKey =
        genRoute.provider !== 'gemini'
          ? sessionCredentials[genRoute.provider as keyof typeof sessionCredentials]
          : undefined;
      const validatorApiKey =
        valRoute.provider !== 'gemini'
          ? sessionCredentials[valRoute.provider as keyof typeof sessionCredentials]
          : undefined;

      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: genRoute.provider,
          model: genRoute.model,
          validatorProvider: valRoute.provider,
          validatorModel: valRoute.model,
          apiKey,
          validatorApiKey,
          customBaseUrl: aiSettings.customBaseUrl,
          params: {
            chapterId,
            domainId,
            cefrTarget,
            difficulty,
            questionTypes: selectedTypes,
            questionCount,
            passageWordCount,
            customInstructions: customInstructions.trim() || undefined,
            runAiReview,
          },
        }),
      });

      const data = (await res.json()) as GenResponse;
      if (!res.ok) {
        setError(data.message || 'Gagal menghasilkan materi. Periksa konfigurasi penyedia AI.');
        return;
      }
      setResult(data);
    } catch {
      setError('Tidak dapat terhubung ke endpoint generasi server. Periksa koneksi jaringan.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!result || result.approvedQuestions.length === 0) return;
    await saveGeneratedBatch(result.passage, result.approvedQuestions);
    setSavedId(result.passage.id);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-7"
    >
      <header className="border-b border-[var(--border)] pb-6">
        <p className="text-xs font-medium text-[var(--accent)] mb-1.5">
          Pipeline Generasi & Quality Gate
        </p>
        <h1 className="font-display text-3xl font-semibold text-[var(--ink)] tracking-tight">
          Generator Soal AI
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-2 max-w-2xl leading-relaxed">
          Setiap paket melewati generasi terstruktur, validasi deterministik berbasis bukti paragraf,
          dan tinjauan kualitas AI opsional sebelum diizinkan masuk ke Bank Soal aktif.
        </p>
        <p className="text-xs text-[var(--ink-muted)] mt-2 font-mono-num">
          Generator aktif: {genRoute.provider} ({genRoute.model || 'default'}) · Validator: {valRoute.provider}
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={(e) => void handleGenerate(e)}
          className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="gen-chapter" className="text-xs font-medium text-[var(--ink-secondary)]">
                Chapter Target
              </label>
              <select
                id="gen-chapter"
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
              >
                {STAGE_1_CHAPTERS.map((c) => (
                  <option key={c.id} value={c.id}>
                    Ch. {String(c.number).padStart(2, '0')} · {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="gen-domain" className="text-xs font-medium text-[var(--ink-secondary)]">
                Domain Akademik
              </label>
              <select
                id="gen-domain"
                value={domainId}
                onChange={(e) => setDomainId(e.target.value as DomainId)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
              >
                {ACADEMIC_DOMAINS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}. {d.nameId}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="gen-cefr" className="text-xs font-medium text-[var(--ink-secondary)]">
                Target CEFR
              </label>
              <select
                id="gen-cefr"
                value={cefrTarget}
                onChange={(e) => setCefrTarget(e.target.value as CefrTarget)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
              >
                <option value="B2">B2</option>
                <option value="B2+">B2+</option>
                <option value="C1">C1</option>
                <option value="C2">C2 (Challenge)</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="gen-diff" className="text-xs font-medium text-[var(--ink-secondary)]">
                Kesulitan ({difficulty}/5)
              </label>
              <input
                id="gen-diff"
                type="range"
                min={1}
                max={5}
                value={difficulty}
                onChange={(e) => setDifficulty(Number(e.target.value) as DifficultyLevel)}
                className="accent-[var(--accent)] mt-2"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="gen-count" className="text-xs font-medium text-[var(--ink-secondary)]">
                Jumlah Soal (3–12)
              </label>
              <input
                id="gen-count"
                type="number"
                min={3}
                max={12}
                value={questionCount}
                onChange={(e) => setQuestionCount(Math.min(12, Math.max(3, Number(e.target.value))))}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-mono-num text-[var(--ink)]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="gen-words" className="text-xs font-medium text-[var(--ink-secondary)]">
                Target Panjang Teks
              </label>
              <input
                id="gen-words"
                type="number"
                min={260}
                max={680}
                step={20}
                value={passageWordCount}
                onChange={(e) => setPassageWordCount(Math.min(680, Math.max(260, Number(e.target.value))))}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-mono-num text-[var(--ink)]"
              />
            </div>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs font-medium text-[var(--ink-secondary)]">
              Tipe Soal yang Diinginkan
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {ALL_TYPES.map((t) => {
                const checked = selectedTypes.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleType(t)}
                    className={`text-left text-xs px-3 py-2 rounded-lg border transition-colors ${
                      checked
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                        : 'border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    {EXERCISE_TYPE_LABELS[t]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="gen-notes" className="text-xs font-medium text-[var(--ink-secondary)]">
              Instruksi Tambahan (Opsional)
            </label>
            <textarea
              id="gen-notes"
              rows={3}
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="Contoh: Fokus pada pengecoh parafrase kuantifier dan sertakan penjelasan perbandingan antara FALSE dan NOT GIVEN."
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={runAiReview}
              onChange={(e) => setRunAiReview(e.target.checked)}
              className="accent-[var(--accent)] w-4 h-4"
            />
            <span>Jalankan tinjauan kualitas AI kedua setelah validasi deterministik</span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-60 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menghasilkan & Memvalidasi...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Hasilkan Paket Latihan</span>
              </>
            )}
          </button>
        </form>

        {/* Results / Quality Gate */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 rounded-xl p-5 flex items-start gap-3 text-sm text-[var(--ink)]"
            >
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Generasi belum berhasil</p>
                <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                  {error}
                </p>
              </div>
            </div>
          )}

          {!result && !loading && !error && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-8 text-sm text-[var(--ink-secondary)] leading-relaxed">
              Konfigurasikan parameter di sebelah kiri lalu jalankan generasi. Sistem tidak akan
              memasukkan soal yang gagal verifikasi kutipan teks atau format jawaban ke Bank Soal.
            </div>
          )}

          {result && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                <div>
                  <p className="text-xs text-[var(--ink-muted)] font-mono-num">
                    {result.providerUsed} ({result.modelUsed}) · {(result.durationMs / 1000).toFixed(1)} dtk
                  </p>
                  <h2 className="font-display text-xl font-semibold text-[var(--ink)] mt-1">
                    {result.passage.title}
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1">
                    {result.passage.wordCount} kata · Lulus: <strong className="text-emerald-700 dark:text-emerald-400">{result.approvedQuestions.length}</strong> · Ditolak: <strong className="text-rose-700 dark:text-rose-400">{result.rejectedQuestions.length}</strong>
                  </p>
                </div>

                <button
                  type="button"
                  disabled={result.approvedQuestions.length === 0 || savedId === result.passage.id}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {savedId === result.passage.id
                      ? 'Tersimpan di Bank Soal'
                      : 'Simpan yang Lulus'}
                  </span>
                </button>
              </div>

              {result.reviewSummary && (
                <p className="text-xs text-[var(--ink-secondary)] bg-[var(--surface-muted)] rounded-lg p-3">
                  <strong>Ringkasan Tinjauan AI:</strong> {result.reviewSummary}
                </p>
              )}

              <div className="flex flex-col gap-3">
                {result.approvedQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="border border-emerald-600/35 bg-emerald-50/30 dark:bg-emerald-950/15 rounded-lg p-4 text-xs flex flex-col gap-1"
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Lulus · {EXERCISE_TYPE_LABELS[q.type]} · Paragraf {q.evidenceParagraph}</span>
                    </div>
                    <p className="text-sm text-[var(--ink)]">{q.prompt}</p>
                    <p className="text-[var(--ink-muted)]">Bukti: “{q.evidenceQuote}”</p>
                  </div>
                ))}

                {result.rejectedQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="border border-rose-600/35 bg-rose-50/30 dark:bg-rose-950/15 rounded-lg p-4 text-xs flex flex-col gap-1"
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-rose-800 dark:text-rose-300">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Ditolak Quality Gate · {EXERCISE_TYPE_LABELS[q.type]}</span>
                    </div>
                    <p className="text-sm text-[var(--ink)]">{q.prompt}</p>
                    <p className="text-rose-700 dark:text-rose-300">
                      Alasan: {q.validationIssues.join(' · ')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </motion.div>
  );
}
