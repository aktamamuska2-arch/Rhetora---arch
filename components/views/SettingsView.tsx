'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import type { AIProviderId, AIRoleId } from '@/lib/rhetora/types';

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
    resetProgress,
  } = useRhetora();

  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [testingProvider, setTestingProvider] = useState<AIProviderId | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string }>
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
