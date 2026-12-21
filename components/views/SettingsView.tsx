'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, FlaskConical, Loader2, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import type { AIProviderId, AIRoleId } from '@/lib/rhetora/types';
import type { EmbeddingDimension } from '@/lib/intelligence/types';

const ROLE_LABELS: Record<AIRoleId, { title: string; desc: string }> = {
  question_generator: {
    title: 'Question Generator',
    desc: 'Menghasilkan passage akademik dan paket latihan baru.',
  },
  question_validator: {
    title: 'Question Validator',
    desc: 'Lapisan tinjauan kualitas AI independen setelah validasi deterministik.',
  },
  writing_examiner: {
    title: 'Writing Examiner (Fase Mendatang)',
    desc: 'Dicadangkan untuk penilai esai IELTS Task 1 & 2.',
  },
  learning_assistant: {
    title: 'Learning Assistant (Fase Mendatang)',
    desc: 'Dicadangkan untuk penjelasan kontekstual lanjutan.',
  },
};

const PROVIDER_META: Record<
  AIProviderId,
  { name: string; defaultModel: string; note: string }
> = {
  gemini: {
    name: 'Google Gemini (Server)',
    defaultModel: 'gemini-helium',
    note: 'Terkonfigurasi di server melalui Settings > Secrets. Tidak pernah dikirim ke browser.',
  },
  openai: {
    name: 'OpenAI API',
    defaultModel: 'gpt-4o-mini',
    note: 'Opsional. Kunci hanya disimpan di memori sesi browser (tidak ke localStorage/IndexedDB).',
  },
  anthropic: {
    name: 'Anthropic API (Native)',
    defaultModel: 'claude-3-5-sonnet-latest',
    note: 'Menggunakan format native /v1/messages. Kunci bersifat session-only.',
  },
  custom_openai: {
    name: 'Custom OpenAI-Compatible',
    defaultModel: '',
    note: 'Endpoint jarak jauh wajib menggunakan HTTPS. Alamat lokal/privat ditolak otomatis.',
  },
};

export function SettingsView() {
  const {
    aiSettings,
    updateAISettings,
    sessionCredentials,
    setSessionCredential,
    preferences,
    updatePreferences,
    intelligenceConfig,
    updateIntelligenceConfig,
    resetProgress,
  } = useRhetora();

  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [testingProvider, setTestingProvider] = useState<AIProviderId | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});
  const [probingIntel, setProbingIntel] = useState<'decision' | 'embedding' | null>(null);
  const [intelResults, setIntelResults] = useState<
    Partial<Record<'decision' | 'embedding', { ok: boolean; message: string }>>
  >({});
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((data: { providers?: { gemini?: { configured?: boolean } } }) => {
        if (!active) return;
        setGeminiConfigured(Boolean(data.providers?.gemini?.configured));
      })
      .catch(() => {
        if (!active) return;
        setGeminiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateRoute = (role: AIRoleId, provider: AIProviderId, model: string) => {
    void updateAISettings({
      ...aiSettings,
      routing: {
        ...aiSettings.routing,
        [role]: { provider, model },
      },
    });
  };

  const runConnectionTest = async (provider: AIProviderId) => {
    setTestingProvider(provider);
    setTestResults((prev) => {
      const copy = { ...prev };
      delete copy[provider];
      return copy;
    });

    try {
      const apiKey =
        provider !== 'gemini'
          ? sessionCredentials[provider as keyof typeof sessionCredentials]
          : undefined;
      const model =
        aiSettings.routing.question_generator.provider === provider
          ? aiSettings.routing.question_generator.model
          : PROVIDER_META[provider].defaultModel;

      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          model,
          apiKey,
          customBaseUrl: provider === 'custom_openai' ? aiSettings.customBaseUrl : undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        latencyMs?: number;
        message?: string;
        model?: string;
      };

      setTestResults((prev) => ({
        ...prev,
        [provider]: data.ok
          ? { ok: true, message: `Terhubung ke ${data.model} (${data.latencyMs} ms).` }
          : { ok: false, message: data.message || 'Koneksi gagal.' },
      }));
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [provider]: { ok: false, message: 'Gagal menghubungi endpoint uji koneksi.' },
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  const runIntelligenceProbe = async (service: 'decision' | 'embedding') => {
    setProbingIntel(service);
    setIntelResults((prev) => {
      const next = { ...prev };
      delete next[service];
      return next;
    });
    try {
      const endpoint =
        service === 'decision' ? '/api/intelligence/decision' : '/api/intelligence/embed';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'health' }),
      });
      const data = (await res.json()) as {
        available?: boolean;
        model?: string;
        apiVersion?: string;
        dimensions?: number;
        latencyMs?: number;
        message?: string;
      };
      const ok = Boolean(res.ok && data.available);
      setIntelResults((prev) => ({
        ...prev,
        [service]: ok
          ? {
              ok: true,
              message: `${data.model} (${data.apiVersion})${
                data.dimensions ? ` · ${data.dimensions} dim` : ''
              } siap (${data.latencyMs ?? 0} ms).`,
            }
          : {
              ok: false,
              message: data.message || `Layanan ${service} belum tersedia di lingkungan server.`,
            },
      }));
    } catch {
      setIntelResults((prev) => ({
        ...prev,
        [service]: { ok: false, message: 'Gagal menghubungi endpoint diagnostik intelijen.' },
      }));
    } finally {
      setProbingIntel(null);
    }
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
          AI Model Gateway & Preferensi
        </p>
        <h1 className="font-display text-3xl font-semibold text-[var(--ink)] tracking-tight">
          Pengaturan Sistem
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-2 max-w-2xl">
          Konfigurasi routing model lintas peran dan preferensi ruang belajar. Kredensial
          server Gemini dikelola terpisah di lingkungan server.
        </p>
      </header>

      {/* AI Provider Adapters */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
          <ShieldCheck className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          <span>
            API key penyedia eksternal opsional bersifat session-only dan tidak pernah disimpan ke localStorage atau IndexedDB.
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(['gemini', 'openai', 'anthropic', 'custom_openai'] as AIProviderId[]).map((pid) => {
            const meta = PROVIDER_META[pid];
            const tRes = testResults[pid];
            return (
              <div
                key={pid}
                className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[var(--ink)]">{meta.name}</h2>
                    {pid === 'gemini' && (
                      <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                        {geminiConfigured === null
                          ? 'Memeriksa...'
                          : geminiConfigured
                            ? 'Tersedia di server'
                            : 'Belum dikonfigurasi di server'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{meta.note}</p>

                  {pid === 'custom_openai' && (
                    <div className="mt-1 flex flex-col gap-1">
                      <label htmlFor="custom-base-url" className="text-[11px] text-[var(--ink-muted)]">
                        Base URL (wajib HTTPS)
                      </label>
                      <input
                        id="custom-base-url"
                        type="url"
                        value={aiSettings.customBaseUrl}
                        onChange={(e) =>
                          void updateAISettings({ ...aiSettings, customBaseUrl: e.target.value })
                        }
                        placeholder="https://api.example.com/v1"
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]"
                      />
                    </div>
                  )}

                  {pid !== 'gemini' && (
                    <div className="mt-1 flex flex-col gap-1">
                      <label htmlFor={`key-${pid}`} className="text-[11px] text-[var(--ink-muted)]">
                        API Key Sesi Opsional (tidak disimpan permanen)
                      </label>
                      <input
                        id={`key-${pid}`}
                        type="password"
                        autoComplete="off"
                        value={sessionCredentials[pid] ?? ''}
                        onChange={(e) => setSessionCredential(pid, e.target.value)}
                        placeholder="Masukkan hanya untuk sesi ini..."
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border)]">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={testingProvider === pid}
                      onClick={() => void runConnectionTest(pid)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink)] disabled:opacity-50"
                    >
                      {testingProvider === pid && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Uji Koneksi</span>
                    </button>
                    {tRes && (
                      <span
                        className={`inline-flex items-center gap-1 text-xs ${
                          tRes.ok
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {tRes.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{tRes.ok ? 'OK' : 'Gagal'}</span>
                      </span>
                    )}
                  </div>
                  {tRes && (
                    <p className="text-[11px] text-[var(--ink-secondary)] leading-snug">
                      {tRes.message}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Task Model Routing */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4">
        <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
          Routing Model per Peran
        </h2>
        <div className="divide-y divide-[var(--border)]">
          {(Object.keys(ROLE_LABELS) as AIRoleId[]).map((role) => {
            const info = ROLE_LABELS[role];
            const route = aiSettings.routing[role];
            return (
              <div
                key={role}
                className="py-4 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
              >
                <div className="md:col-span-5">
                  <p className="text-sm font-semibold text-[var(--ink)]">{info.title}</p>
                  <p className="text-xs text-[var(--ink-muted)]">{info.desc}</p>
                </div>
                <div className="md:col-span-3">
                  <label htmlFor={`role-prov-${role}`} className="sr-only">
                    Provider untuk {info.title}
                  </label>
                  <select
                    id={`role-prov-${role}`}
                    value={route.provider}
                    onChange={(e) => {
                      const nextProv = e.target.value as AIProviderId;
                      updateRoute(role, nextProv, PROVIDER_META[nextProv].defaultModel);
                    }}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]"
                  >
                    <option value="gemini">Gemini (Server)</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                    <option value="custom_openai">Custom OpenAI-Compatible</option>
                  </select>
                </div>
                <div className="md:col-span-4">
                  <label htmlFor={`role-model-${role}`} className="sr-only">
                    Model ID untuk {info.title}
                  </label>
                  <input
                    id={`role-model-${role}`}
                    type="text"
                    value={route.model}
                    onChange={(e) => updateRoute(role, route.provider, e.target.value)}
                    placeholder="ID model (mis. gemini-helium)"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-num text-[var(--ink)]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Experimental Intelligence Layer (V1.1) */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
                Experimental Intelligence Layer (V1.1)
              </h2>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] max-w-2xl leading-relaxed">
              Kontrol opsional untuk Gemini Decision 2 (Preview) dan Gemini Embedding 2 (GA).
              Mematikan fitur ini tidak memengaruhi jalannya Reading MVP, kuis, maupun analitik dasar.
            </p>
          </div>
          <Link
            href="/lab"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
          >
            <span>Buka Intelligence Lab</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Decision 2 */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4 flex flex-col justify-between gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[var(--ink)]">Gemini Decision 2</p>
                  <p className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                    gemini-decision-2 · v1beta · Preview
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={intelligenceConfig.decisionEnabled}
                    onChange={(e) =>
                      void updateIntelligenceConfig({ decisionEnabled: e.target.checked })
                    }
                    className="accent-[var(--accent)] w-4 h-4"
                  />
                  <span>Aktif</span>
                </label>
              </div>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                Lapisan evaluasi probabilitas (noul, choice, score) opsional untuk audit soal, klasifikasi kesalahan, dan eksperimen rubrik.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border)]">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={probingIntel === 'decision'}
                  onClick={() => void runIntelligenceProbe('decision')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink)] disabled:opacity-50"
                >
                  {probingIntel === 'decision' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Uji Decision 2</span>
                </button>
                {intelResults.decision && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs ${
                      intelResults.decision.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {intelResults.decision.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{intelResults.decision.ok ? 'Tersedia' : 'Gagal'}</span>
                  </span>
                )}
              </div>
              {intelResults.decision && (
                <p className="text-[11px] text-[var(--ink-secondary)] leading-snug">
                  {intelResults.decision.message}
                </p>
              )}
            </div>
          </div>

          {/* Embedding 2 */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4 flex flex-col justify-between gap-4">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[var(--ink)]">Gemini Embedding 2</p>
                  <p className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                    gemini-embedding-2 · v1beta · GA
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={intelligenceConfig.embeddingEnabled}
                    onChange={(e) =>
                      void updateIntelligenceConfig({ embeddingEnabled: e.target.checked })
                    }
                    className="accent-[var(--accent)] w-4 h-4"
                  />
                  <span>Aktif</span>
                </label>
              </div>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                Lapisan pencarian semantik dan deteksi kemiripan duplikasi berbasis vektor lokal IndexedDB v2.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="flex flex-col gap-1">
                  <label htmlFor="intel-dim" className="text-[11px] text-[var(--ink-muted)]">
                    Dimensi Default
                  </label>
                  <select
                    id="intel-dim"
                    value={intelligenceConfig.embeddingDimension}
                    onChange={(e) =>
                      void updateIntelligenceConfig({
                        embeddingDimension: Number(e.target.value) as EmbeddingDimension,
                      })
                    }
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono-num text-[var(--ink)]"
                  >
                    <option value={768}>768 (Default hemat)</option>
                    <option value={1536}>1536 (Seimbang)</option>
                    <option value={3072}>3072 (Maksimum)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="intel-dup" className="text-[11px] text-[var(--ink-muted)]">
                    Ambang Peringatan Duplikat ({intelligenceConfig.duplicateWarningSimilarity.toFixed(2)})
                  </label>
                  <input
                    id="intel-dup"
                    type="range"
                    min={0.75}
                    max={0.95}
                    step={0.01}
                    value={intelligenceConfig.duplicateWarningSimilarity}
                    onChange={(e) =>
                      void updateIntelligenceConfig({
                        duplicateWarningSimilarity: Number(e.target.value),
                      })
                    }
                    className="accent-[var(--accent)] mt-1.5"
                  />
                </div>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Perubahan dimensi memerlukan proses reindex ulang di halaman Intelligence Lab.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border)]">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={probingIntel === 'embedding'}
                  onClick={() => void runIntelligenceProbe('embedding')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink)] disabled:opacity-50"
                >
                  {probingIntel === 'embedding' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Uji Embedding 2</span>
                </button>
                {intelResults.embedding && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs ${
                      intelResults.embedding.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {intelResults.embedding.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{intelResults.embedding.ok ? 'Tersedia' : 'Gagal'}</span>
                  </span>
                )}
              </div>
              {intelResults.embedding && (
                <p className="text-[11px] text-[var(--ink-secondary)] leading-snug">
                  {intelResults.embedding.message}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Workspace Preferences & Reset */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col gap-4">
          <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
            Preferensi Belajar
          </h2>
          <label className="flex items-center justify-between gap-3 text-sm text-[var(--ink)]">
            <span>Aktifkan penghitung streak opsional</span>
            <input
              type="checkbox"
              checked={preferences.streakEnabled}
              onChange={(e) => void updatePreferences({ streakEnabled: e.target.checked })}
              className="accent-[var(--accent)] w-4 h-4"
            />
          </label>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-[var(--ink)]">Tema tampilan</span>
            <div className="inline-flex p-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)]">
              <button
                type="button"
                onClick={() => void updatePreferences({ theme: 'light' })}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  preferences.theme === 'light'
                    ? 'bg-[var(--surface)] text-[var(--ink)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                Terang
              </button>
              <button
                type="button"
                onClick={() => void updatePreferences({ theme: 'dark' })}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  preferences.theme === 'dark'
                    ? 'bg-[var(--surface)] text-[var(--ink)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                Gelap
              </button>
            </div>
          </div>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
              Atur Ulang Progres Lokal
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
              Menghapus riwayat percobaan, XP, dan penguasaan keterampilan dari browser. Bank soal tervalidasi tetap tersimpan.
            </p>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="self-start inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Progres Belajar</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await resetProgress();
                  setConfirmReset(false);
                }}
                className="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Ya, Reset Sekarang
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-lg border border-[var(--border)] text-xs"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </section>
    </motion.div>
  );
}
