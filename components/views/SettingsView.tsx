'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import {
  ANTHROPIC_MODEL_SUGGESTIONS,
  CUSTOM_OPENAI_PRESETS,
  MAX_FAILOVER_MODELS,
  MAX_POOL_KEYS,
  formatApiKeyHeader,
  normalizeFailoverModels,
  type GeminiPoolStatusSnapshot,
  type GeminiTierModel,
  type ProviderPoolStatusSnapshot,
} from '@/lib/ai/tiers';
import { AIConnectionPanel } from '@/components/ai/AIConnectionPanel';
import type { AIProviderId, AIRoleId } from '@/lib/rhetora/types';
import type { EmbeddingDimension } from '@/lib/intelligence/types';

const GEMINI_MODEL_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'auto', label: 'Auto (Sesuai Beban Tugas)' },
  { value: 'gemini-3.5-flash-lite', label: 'Ringan · gemini-3.5-flash-lite' },
  { value: 'gemini-helium', label: 'Sedang · gemini-helium' },
  { value: 'gemini-4-hydrogen', label: 'Berat · gemini-4-hydrogen' },
];

const TIER_META: Array<{
  model: GeminiTierModel;
  shortName: string;
  tierLabel: string;
  badgeClass: string;
  useCase: string;
}> = [
  {
    model: 'gemini-3.5-flash-lite',
    shortName: 'Flash Lite',
    tierLabel: 'Ringan · Cepat',
    badgeClass: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
    useCase: 'Audit kualitas, ringkasan diagnostik, pengecekan cepat.',
  },
  {
    model: 'gemini-helium',
    shortName: 'Helium',
    tierLabel: 'Sedang · Seimbang',
    badgeClass: 'text-sky-700 dark:text-sky-300 border-sky-500/30 bg-sky-500/10',
    useCase: 'Generasi passage & paket soal B2/B2+ standar.',
  },
  {
    model: 'gemini-4-hydrogen',
    shortName: 'Hydrogen',
    tierLabel: 'Berat · Mendalam',
    badgeClass: 'text-amber-700 dark:text-amber-300 border-amber-500/30 bg-amber-500/10',
    useCase: 'Passage panjang C1–C2, paket besar, penalaran kompleks.',
  },
];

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

interface TierTestResult {
  model: string;
  shortName: string;
  ok: boolean;
  latencyMs: number;
  slotUsed?: number;
  message: string;
}

interface StatusApiPayload {
  providers?: {
    custom_openai?: {
      configured?: boolean;
      defaultBaseUrl?: string;
      defaultModels?: string[];
      pool?: ProviderPoolStatusSnapshot;
    };
    anthropic?: {
      configured?: boolean;
      defaultModels?: string[];
      pool?: ProviderPoolStatusSnapshot;
    };
    gemini?: {
      configured?: boolean;
      pool?: GeminiPoolStatusSnapshot;
    };
    openai?: {
      configured?: boolean;
      pool?: ProviderPoolStatusSnapshot;
    };
  };
}

function formatTokenBadge(fmt: string): string {
  if (fmt === 'aq_token') return 'Format AQ.•••';
  if (fmt === 'aiza_token') return 'Format AIza•••';
  if (fmt === 'sk_ant_token') return 'Format sk-ant-•••';
  if (fmt === 'sk_token') return 'Format sk-•••';
  return 'Token Server';
}

function extractHost(urlStr: string): string {
  const trimmed = urlStr.trim();
  if (!trimmed) return 'Belum diisi';
  try {
    return new URL(trimmed).host;
  } catch {
    return trimmed;
  }
}

export function SettingsView() {
  const {
    aiSettings,
    updateAISettings,
    preferences,
    updatePreferences,
    intelligenceConfig,
    updateIntelligenceConfig,
    resetProgress,
  } = useRhetora();

  const [customPool, setCustomPool] = useState<ProviderPoolStatusSnapshot | null>(null);
  const [anthropicPool, setAnthropicPool] = useState<ProviderPoolStatusSnapshot | null>(null);
  const [openaiPool, setOpenaiPool] = useState<ProviderPoolStatusSnapshot | null>(null);
  const [geminiPool, setGeminiPool] = useState<GeminiPoolStatusSnapshot | null>(null);

  const [activeByokProvider, setActiveByokProvider] = useState<AIProviderId>(
    aiSettings.defaultProvider || 'custom_openai'
  );
  const [anthropicExpanded, setAnthropicExpanded] = useState(false);
  const [geminiExpanded, setGeminiExpanded] = useState(false);
  const [refreshingPool, setRefreshingPool] = useState(false);
  const [testingAllTiers, setTestingAllTiers] = useState(false);
  const [tierResults, setTierResults] = useState<TierTestResult[] | null>(null);
  const [testingProvider, setTestingProvider] = useState<AIProviderId | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});
  const [probingIntel, setProbingIntel] = useState<'decision' | 'embedding' | null>(null);
  const [intelResults, setIntelResults] = useState<
    Partial<Record<'decision' | 'embedding', { ok: boolean; message: string }>>
  >({});
  const [confirmReset, setConfirmReset] = useState(false);

  const customModelsList = useMemo(
    () => aiSettings.failoverModels?.custom_openai ?? [],
    [aiSettings.failoverModels]
  );
  const anthropicModelsList = useMemo(() => {
    const saved = aiSettings.failoverModels?.anthropic;
    return saved && saved.length > 0
      ? saved
      : ['claude-sonnet-4-20250514', 'claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'];
  }, [aiSettings.failoverModels]);

  const buildStatusUrl = useCallback(
    (cModels: string[], aModels: string[]) => {
      const qs = new URLSearchParams();
      const cm = normalizeFailoverModels(cModels);
      const am = normalizeFailoverModels(aModels);
      if (cm.length > 0) qs.set('customModels', cm.join(','));
      if (am.length > 0) qs.set('anthropicModels', am.join(','));
      const query = qs.toString();
      return query ? `/api/ai/status?${query}` : '/api/ai/status';
    },
    []
  );

  const applyStatusPayload = useCallback(
    (data: StatusApiPayload) => {
      if (data.providers?.custom_openai?.pool) {
        setCustomPool(data.providers.custom_openai.pool);
      }
      if (data.providers?.anthropic?.pool) {
        setAnthropicPool(data.providers.anthropic.pool);
      }
      if (data.providers?.openai?.pool) {
        setOpenaiPool(data.providers.openai.pool);
      }
      if (data.providers?.gemini?.pool) {
        setGeminiPool(data.providers.gemini.pool);
      }

      // Auto-fill shared Base URL or models from server env if browser settings are still empty
      const serverBase = data.providers?.custom_openai?.defaultBaseUrl?.trim() || '';
      const serverCustomModels = data.providers?.custom_openai?.defaultModels ?? [];
      if (
        (!aiSettings.customBaseUrl && serverBase) ||
        ((aiSettings.failoverModels?.custom_openai?.length ?? 0) === 0 && serverCustomModels.length > 0)
      ) {
        void updateAISettings({
          ...aiSettings,
          customBaseUrl: aiSettings.customBaseUrl || serverBase,
          failoverModels: {
            ...aiSettings.failoverModels,
            custom_openai:
              (aiSettings.failoverModels?.custom_openai?.length ?? 0) > 0
                ? aiSettings.failoverModels?.custom_openai
                : serverCustomModels.slice(0, MAX_FAILOVER_MODELS),
          },
        });
      }
    },
    [aiSettings, updateAISettings]
  );

  const handleRefreshStatus = async () => {
    setRefreshingPool(true);
    try {
      const r = await fetch(buildStatusUrl(customModelsList, anthropicModelsList), {
        cache: 'no-store',
      });
      const data = (await r.json()) as StatusApiPayload;
      applyStatusPayload(data);
    } catch {
      // Keep prior view state safely
    } finally {
      setRefreshingPool(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch(buildStatusUrl(customModelsList, anthropicModelsList), { cache: 'no-store' })
      .then((r) => r.json())
      .then((data: StatusApiPayload) => {
        if (!active) return;
        if (data.providers?.custom_openai?.pool) setCustomPool(data.providers.custom_openai.pool);
        if (data.providers?.anthropic?.pool) setAnthropicPool(data.providers.anthropic.pool);
        if (data.providers?.openai?.pool) setOpenaiPool(data.providers.openai.pool);
        if (data.providers?.gemini?.pool) setGeminiPool(data.providers.gemini.pool);
      })
      .catch(() => {
        // Ignore transient status fetch failure cleanly
      });
    return () => {
      active = false;
    };
  }, [anthropicModelsList, buildStatusUrl, customModelsList]);

  const updateProviderModels = (provider: 'custom_openai' | 'anthropic', nextList: string[]) => {
    const capped = nextList.slice(0, MAX_FAILOVER_MODELS);
    void updateAISettings({
      ...aiSettings,
      failoverModels: {
        ...aiSettings.failoverModels,
        [provider]: capped,
      },
    });
  };

  const applyCustomPreset = (presetId: string) => {
    const preset = CUSTOM_OPENAI_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    void updateAISettings({
      ...aiSettings,
      customBaseUrl: preset.baseUrl,
      failoverModels: {
        ...aiSettings.failoverModels,
        custom_openai: normalizeFailoverModels(preset.suggestedModels),
      },
    });
  };

  const updateRoute = (role: AIRoleId, provider: AIProviderId, model: string) => {
    void updateAISettings({
      ...aiSettings,
      routing: {
        ...aiSettings.routing,
        [role]: { provider, model },
      },
    });
  };

  const runTierSuiteTest = async () => {
    setTestingAllTiers(true);
    setTierResults(null);
    try {
      const geminiKeyHeader = formatApiKeyHeader(aiSettings.clientApiKeys?.gemini);
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(geminiKeyHeader ? { 'x-rhetora-api-key': geminiKeyHeader } : {}),
        },
        body: JSON.stringify({ provider: 'gemini', testAllTiers: true }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        tierResults?: TierTestResult[];
      };
      if (Array.isArray(data.tierResults)) {
        setTierResults(data.tierResults);
      }
      setTestResults((prev) => ({
        ...prev,
        gemini: {
          ok: Boolean(data.ok),
          message: data.message || 'Pengujian 3 tier Gemini selesai.',
        },
      }));
      await handleRefreshStatus();
    } catch {
      setTestResults((prev) => ({
        ...prev,
        gemini: { ok: false, message: 'Gagal menghubungi endpoint uji 3-tier.' },
      }));
    } finally {
      setTestingAllTiers(false);
    }
  };

  const runConnectionTest = async (provider: AIProviderId) => {
    setTestingProvider(provider);
    setTestResults((prev) => {
      const copy = { ...prev };
      delete copy[provider];
      return copy;
    });

    try {
      const activeChain =
        provider === 'custom_openai'
          ? normalizeFailoverModels(customModelsList)
          : provider === 'anthropic'
            ? normalizeFailoverModels(anthropicModelsList)
            : provider === 'openai'
              ? ['gpt-4o-mini']
              : ['gemini-3.5-flash-lite'];

      const providerKeyHeader = formatApiKeyHeader(aiSettings.clientApiKeys?.[provider]);
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(providerKeyHeader ? { 'x-rhetora-api-key': providerKeyHeader } : {}),
        },
        body: JSON.stringify({
          provider,
          model: activeChain[0] ?? '',
          fallbackModels: activeChain,
          customBaseUrl: provider === 'custom_openai' ? aiSettings.customBaseUrl : undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        latencyMs?: number;
        message?: string;
        model?: string;
        slotUsed?: number;
        failovers?: number;
        modelFallbackUsed?: boolean;
        pool?: ProviderPoolStatusSnapshot;
      };

      if (data.pool) {
        if (provider === 'custom_openai') setCustomPool(data.pool);
        if (provider === 'anthropic') setAnthropicPool(data.pool);
        if (provider === 'openai') setOpenaiPool(data.pool);
      }

      setTestResults((prev) => ({
        ...prev,
        [provider]: data.ok
          ? {
              ok: true,
              message: `Terhubung ke ${data.model}${
                data.slotUsed ? ` via Slot #${data.slotUsed}` : ''
              } (${data.latencyMs} ms${
                data.failovers ? `, ${data.failovers}x zero-wait failover` : ''
              }${data.modelFallbackUsed ? ', fallback model aktif' : ''}).`,
            }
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
      const geminiKeyHeader = formatApiKeyHeader(aiSettings.clientApiKeys?.gemini);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(geminiKeyHeader ? { 'x-rhetora-api-key': geminiKeyHeader } : {}),
        },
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

  const effectiveCustomModels = normalizeFailoverModels(
    customModelsList.length > 0 ? customModelsList : customPool?.defaultModels ?? []
  );
  const effectiveAnthropicModels = normalizeFailoverModels(anthropicModelsList);
  const sharedBaseUrlDisplay = aiSettings.customBaseUrl.trim() || customPool?.defaultBaseUrl || '';

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-7"
    >
      <header className="border-b border-[var(--border)] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--accent)] mb-1.5">
            AI Model Gateway · Pool 6 Slot × 3 Failover Model
          </p>
          <h1 className="font-display text-3xl font-semibold text-[var(--ink)] tracking-tight">
            Pengaturan Sistem
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-2 max-w-2xl">
            <strong>Custom OpenAI-Compatible</strong> diprioritaskan sebagai gateway utama dengan
            1 Base URL dan hingga 3 model failover yang otomatis seragam di ke-6 slot API key server.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefreshStatus()}
          disabled={refreshingPool}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink)] disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshingPool ? 'animate-spin' : ''}`} />
          <span>Segarkan Status Server</span>
        </button>
      </header>

      {/* Direct BYOK Connection Panel */}
      <AIConnectionPanel
        activeProvider={activeByokProvider}
        onProviderChange={setActiveByokProvider}
        title="Koneksi AI Mandiri"
        subtitle="Isi langsung kredensial penyedia AI kamu di sini — otomatis tersinkron ke halaman Buat Soal AI dan langsung bisa dipakai tanpa edit environment server."
      />

      {/* Security / Server Env Pool Note */}
      <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
        <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
        <span>
          Key yang kamu isi di atas dikirim melalui proxy <code className="font-mono-num">/api/*</code> tanpa disimpan di server.
          Opsional: kamu juga dapat mengatur hingga {MAX_POOL_KEYS} key server via environment variables.
        </span>
      </div>

      {/* 1. PRIMARY: Custom OpenAI-Compatible (Utama · 6 Key × 3 Model Failover) */}
      <section className="bg-[var(--surface)] border border-[var(--accent)]/45 rounded-xl p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Server className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
                Custom OpenAI-Compatible
              </h2>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30">
                Utama · Maks. 6 Key × 3 Model
              </span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] max-w-2xl leading-relaxed">
              Isi satu <strong>Base URL</strong> dan pilih hingga <strong>3 model failover</strong>.
              Konfigurasi ini otomatis terisi seragam untuk seluruh 6 slot API key Anda—saat batas kuota
              tercapai, sistem berputar ke slot kunci lain lalu failover ke model berikutnya tanpa jeda.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={testingProvider === 'custom_openai'}
              onClick={() => void runConnectionTest('custom_openai')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-bold disabled:opacity-50"
            >
              {testingProvider === 'custom_openai' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Zap className="w-3.5 h-3.5" />
              )}
              <span>Uji Pool Utama</span>
            </button>
          </div>
        </div>

        {/* Shared Base URL + Presets */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="custom-base-url" className="text-xs font-semibold text-[var(--ink)]">
                Base URL Bersama (otomatis untuk 6 slot)
              </label>
              <input
                id="custom-base-url"
                type="url"
                value={aiSettings.customBaseUrl}
                onChange={(e) =>
                  void updateAISettings({ ...aiSettings, customBaseUrl: e.target.value })
                }
                placeholder={customPool?.defaultBaseUrl || 'https://openrouter.ai/api/v1'}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-num text-[var(--ink)]"
              />
              <span className="text-[11px] text-[var(--ink-muted)]">
                Wajib HTTPS. Endpoint lokal/privat ditolak otomatis.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                Preset Endpoint Cepat (isi Base URL & 3 model sekaligus):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CUSTOM_OPENAI_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyCustomPreset(preset.id)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                      sharedBaseUrlDisplay === preset.baseUrl
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3-Model Failover Chain */}
          <div className="lg:col-span-7 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink)]">
                Rantai Failover Model (Maks. {MAX_FAILOVER_MODELS} Model · Seragam untuk 6 Slot)
              </span>
              {(customModelsList.length || 1) < MAX_FAILOVER_MODELS && (
                <button
                  type="button"
                  onClick={() => {
                    const base = customModelsList.length > 0 ? [...customModelsList] : [''];
                    updateProviderModels('custom_openai', [...base, '']);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                >
                  <Plus className="w-3 h-3" />
                  <span>Tambah Failover</span>
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {(customModelsList.length > 0 ? customModelsList : ['']).map((modelVal, idx) => (
                <div key={`custom-m-${idx}`} className="flex items-center gap-2">
                  <span className="text-[11px] font-mono-num text-[var(--ink-muted)] w-20 shrink-0">
                    {idx === 0 ? '1. Utama' : `${idx + 1}. Failover`}
                  </span>
                  <input
                    type="text"
                    aria-label={`Model Custom OpenAI urutan ${idx + 1}`}
                    value={modelVal}
                    onChange={(e) => {
                      const next = customModelsList.length > 0 ? [...customModelsList] : [''];
                      next[idx] = e.target.value;
                      updateProviderModels('custom_openai', next);
                    }}
                    placeholder={
                      idx === 0
                        ? 'Contoh: deepseek/deepseek-chat-v3-0324:free'
                        : 'Model cadangan jika slot/model sebelumnya limit...'
                    }
                    className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-num text-[var(--ink)]"
                  />
                  {customModelsList.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Hapus model failover ${idx + 1}`}
                      onClick={() => {
                        const next = customModelsList.filter((_, i) => i !== idx);
                        updateProviderModels('custom_openai', next);
                      }}
                      className="p-2 rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:text-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {testResults.custom_openai && (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  testResults.custom_openai.ok
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {testResults.custom_openai.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{testResults.custom_openai.message}</span>
              </p>
            )}
          </div>
        </div>

        {/* Shared 6-Slot Pool Matrix for Custom OpenAI-Compatible */}
        {customPool && customPool.totalKeys > 0 ? (
          <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border)]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
              <span>
                Pool Aktif: <strong className="text-[var(--ink)]">{customPool.totalKeys}/6 slot</strong> · Base URL:{' '}
                <code className="font-mono-num text-[var(--ink)]">{extractHost(sharedBaseUrlDisplay)}</code>
              </span>
              <span className="font-mono-num">
                Permintaan: {customPool.stats.totalRequests} · Zero-Wait Failover: {customPool.stats.zeroWaitFailovers}
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--surface-muted)]/60 text-[var(--ink-muted)] border-b border-[var(--border)]">
                  <tr>
                    <th className="py-2 px-3 font-medium">Slot</th>
                    <th className="py-2 px-3 font-medium">Host Bersama</th>
                    {effectiveCustomModels.length > 0 ? (
                      effectiveCustomModels.map((m, i) => (
                        <th key={m} className="py-2 px-3 font-medium font-mono-num">
                          #{i + 1} {m.split('/').pop()}
                        </th>
                      ))
                    ) : (
                      <th className="py-2 px-3 font-medium">Status Model</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {customPool.slots.map((slot) => (
                    <tr key={slot.slot}>
                      <td className="py-2 px-3 font-mono-num font-medium text-[var(--ink)]">
                        Slot #{slot.slot} ({formatTokenBadge(slot.format)})
                      </td>
                      <td className="py-2 px-3 font-mono-num text-[var(--ink-muted)]">
                        {extractHost(sharedBaseUrlDisplay)}
                      </td>
                      {effectiveCustomModels.length > 0 ? (
                        effectiveCustomModels.map((m) => {
                          const st = slot.models[m] ?? { status: 'ready', cooldownRemainingSec: 0 };
                          return (
                            <td key={m} className="py-2 px-3 font-mono-num">
                              {st.status === 'ready' ? (
                                <span className="text-emerald-700 dark:text-emerald-400">Siap</span>
                              ) : st.status === 'cooldown' ? (
                                <span className="text-amber-700 dark:text-amber-300">
                                  Jeda {st.cooldownRemainingSec}s
                                </span>
                              ) : (
                                <span className="text-rose-700 dark:text-rose-400">Ditolak</span>
                              )}
                            </td>
                          );
                        })
                      ) : (
                        <td className="py-2 px-3 text-[var(--ink-muted)]">Pilih minimal 1 model di atas</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/30 p-4 text-xs text-[var(--ink-secondary)] leading-relaxed">
            Belum ada API key pada pool Custom OpenAI-Compatible. Untuk Netlify atau Settings &gt; Secrets,
            tambahkan hingga <strong>6 kunci</strong> pada{' '}
            <code className="font-mono-num">CUSTOM_OPENAI_API_KEYS</code> (dipisah koma/baris baru) atau{' '}
            <code className="font-mono-num">CUSTOM_OPENAI_API_KEY_1</code>..
            <code className="font-mono-num">CUSTOM_OPENAI_API_KEY_6</code>. Base URL &amp; 3 model failover di atas
            otomatis berlaku seragam ke ke-6 kunci tersebut.
          </div>
        )}
      </section>

      {/* 2. COLLAPSIBLE: Anthropic (Kalau Dibuka Aja · Maks. 6 Key × 3 Model Failover) */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
        <button
          type="button"
          aria-expanded={anthropicExpanded}
          aria-controls="anthropic-panel"
          onClick={() => setAnthropicExpanded((prev) => !prev)}
          className="w-full p-5 flex items-center justify-between gap-4 text-left hover:bg-[var(--surface-muted)]/35 transition-colors"
        >
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                Anthropic API (Claude)
              </h2>
              <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                {anthropicPool?.totalKeys ?? 0}/6 slot · {effectiveAnthropicModels.length}/3 model failover
              </span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Opsional — buka panel ini untuk mengatur rantai failover hingga 3 model Claude &amp; memantau 6 slot kunci.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] shrink-0">
            <span>{anthropicExpanded ? 'Tutup' : 'Buka'}</span>
            {anthropicExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {anthropicExpanded && (
          <div id="anthropic-panel" className="p-6 pt-2 border-t border-[var(--border)] flex flex-col gap-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="flex-1 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    Rantai Failover Claude (Maks. {MAX_FAILOVER_MODELS} Model · Otomatis untuk 6 Slot)
                  </span>
                  {anthropicModelsList.length < MAX_FAILOVER_MODELS && (
                    <button
                      type="button"
                      onClick={() =>
                        updateProviderModels('anthropic', [
                          ...anthropicModelsList,
                          'claude-3-5-haiku-latest',
                        ])
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Tambah Failover</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  {anthropicModelsList.map((m, idx) => (
                    <div key={`ant-m-${idx}`} className="flex items-center gap-2">
                      <span className="text-[11px] font-mono-num text-[var(--ink-muted)] w-20 shrink-0">
                        {idx === 0 ? '1. Utama' : `${idx + 1}. Failover`}
                      </span>
                      <input
                        type="text"
                        list="anthropic-model-suggestions"
                        aria-label={`Model Anthropic urutan ${idx + 1}`}
                        value={m}
                        onChange={(e) => {
                          const next = [...anthropicModelsList];
                          next[idx] = e.target.value;
                          updateProviderModels('anthropic', next);
                        }}
                        placeholder="claude-sonnet-4-20250514"
                        className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-num text-[var(--ink)]"
                      />
                      {anthropicModelsList.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Hapus model Anthropic ${idx + 1}`}
                          onClick={() =>
                            updateProviderModels(
                              'anthropic',
                              anthropicModelsList.filter((_, i) => i !== idx)
                            )
                          }
                          className="p-2 rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:text-rose-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <datalist id="anthropic-model-suggestions">
                  {ANTHROPIC_MODEL_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
                <button
                  type="button"
                  disabled={testingProvider === 'anthropic'}
                  onClick={() => void runConnectionTest('anthropic')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink)] disabled:opacity-50"
                >
                  {testingProvider === 'anthropic' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Uji Pool Anthropic</span>
                </button>
                {testResults.anthropic && (
                  <p
                    className={`text-xs max-w-xs ${
                      testResults.anthropic.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {testResults.anthropic.message}
                  </p>
                )}
              </div>
            </div>

            {anthropicPool && anthropicPool.totalKeys > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--surface-muted)]/60 text-[var(--ink-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th className="py-2 px-3 font-medium">Slot Anthropic</th>
                      {effectiveAnthropicModels.map((m, i) => (
                        <th key={m} className="py-2 px-3 font-medium font-mono-num">
                          #{i + 1} {m}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {anthropicPool.slots.map((slot) => (
                      <tr key={slot.slot}>
                        <td className="py-2 px-3 font-mono-num font-medium text-[var(--ink)]">
                          Slot #{slot.slot} ({formatTokenBadge(slot.format)})
                        </td>
                        {effectiveAnthropicModels.map((m) => {
                          const st = slot.models[m] ?? { status: 'ready', cooldownRemainingSec: 0 };
                          return (
                            <td key={m} className="py-2 px-3 font-mono-num">
                              {st.status === 'ready' ? (
                                <span className="text-emerald-700 dark:text-emerald-400">Siap</span>
                              ) : st.status === 'cooldown' ? (
                                <span className="text-amber-700 dark:text-amber-300">
                                  Jeda {st.cooldownRemainingSec}s
                                </span>
                              ) : (
                                <span className="text-rose-700 dark:text-rose-400">Ditolak</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-secondary)] rounded-lg border border-dashed border-[var(--border)] p-3.5">
                Tambahkan hingga <strong>6 kunci Anthropic</strong> pada Environment / Secrets di variabel{' '}
                <code className="font-mono-num">ANTHROPIC_API_KEYS</code> atau{' '}
                <code className="font-mono-num">ANTHROPIC_API_KEY_1</code>..
                <code className="font-mono-num">ANTHROPIC_API_KEY_6</code>. Ketiga model di atas otomatis
                berlaku untuk seluruh slot.
              </p>
            )}
          </div>
        )}
      </section>

      {/* 3. COLLAPSIBLE: Gemini Zero-Wait Pool & OpenAI Official */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
        <button
          type="button"
          aria-expanded={geminiExpanded}
          aria-controls="gemini-panel"
          onClick={() => setGeminiExpanded((prev) => !prev)}
          className="w-full p-5 flex items-center justify-between gap-4 text-left hover:bg-[var(--surface-muted)]/35 transition-colors"
        >
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                Google Gemini &amp; OpenAI Resmi (Sekunder)
              </h2>
              <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                Gemini {geminiPool?.totalKeys ?? 0}/6 slot · OpenAI {openaiPool?.totalKeys ?? 0}/6 slot
              </span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Pool bawaan Gemini 3-Tier (Flash Lite, Helium, Hydrogen) &amp; OpenAI server-side jika dibutuhkan sebagai cadangan.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] shrink-0">
            <span>{geminiExpanded ? 'Tutup' : 'Buka'}</span>
            {geminiExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {geminiExpanded && (
          <div id="gemini-panel" className="p-6 pt-3 border-t border-[var(--border)] flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--ink-secondary)]">
                Rate limit Gemini dilacak per (slot kunci, model) di seluruh tier Flash Lite, Helium, dan Hydrogen.
              </p>
              <button
                type="button"
                onClick={() => void runTierSuiteTest()}
                disabled={testingAllTiers}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--ink)] disabled:opacity-50"
              >
                {testingAllTiers ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Activity className="w-3.5 h-3.5" />
                )}
                <span>Uji 3 Tier Gemini</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {TIER_META.map((tier) => {
                const summary = geminiPool?.models?.[tier.model];
                const probed = tierResults?.find((r) => r.model === tier.model);
                const totalKeys = summary?.totalKeys ?? 0;
                const readyKeys = summary?.readyKeys ?? 0;
                return (
                  <div
                    key={tier.model}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/35 p-4 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[var(--ink)]">{tier.shortName}</p>
                        <p className="text-[11px] font-mono-num text-[var(--ink-muted)]">{tier.model}</p>
                      </div>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${tier.badgeClass}`}
                      >
                        {tier.tierLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{tier.useCase}</p>
                    <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono-num text-[var(--ink)]">
                        {totalKeys > 0
                          ? readyKeys > 0
                            ? `${readyKeys}/${totalKeys} slot siap`
                            : `Cooldown ${summary?.shortestCooldownSec ?? 0} dtk`
                          : '0 slot di server'}
                      </span>
                      {probed && (
                        <span
                          className={
                            probed.ok
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-rose-700 dark:text-rose-400 font-medium'
                          }
                        >
                          {probed.message}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {geminiPool && geminiPool.totalKeys > 0 && (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--surface-muted)]/60 text-[var(--ink-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th className="py-2 px-3 font-medium">Slot Kunci Gemini</th>
                      <th className="py-2 px-3 font-medium">Pola Token</th>
                      <th className="py-2 px-3 font-medium">Flash Lite</th>
                      <th className="py-2 px-3 font-medium">Helium</th>
                      <th className="py-2 px-3 font-medium">Hydrogen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {geminiPool.slots.map((slot) => (
                      <tr key={slot.slot}>
                        <td className="py-2 px-3 font-mono-num font-medium text-[var(--ink)]">
                          Slot #{slot.slot}
                        </td>
                        <td className="py-2 px-3 font-mono-num text-[var(--ink-muted)]">
                          {formatTokenBadge(slot.format)}
                        </td>
                        {(['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'] as GeminiTierModel[]).map(
                          (m) => {
                            const st = slot.models[m];
                            return (
                              <td key={m} className="py-2 px-3 font-mono-num">
                                {st.status === 'ready' ? (
                                  <span className="text-emerald-700 dark:text-emerald-400">Siap</span>
                                ) : st.status === 'cooldown' ? (
                                  <span className="text-amber-700 dark:text-amber-300">
                                    Jeda {st.cooldownRemainingSec}s
                                  </span>
                                ) : (
                                  <span className="text-rose-700 dark:text-rose-400">Ditolak</span>
                                )}
                              </td>
                            );
                          }
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)] text-xs">
              <span className="text-[var(--ink-secondary)]">
                OpenAI Resmi Server (<code className="font-mono-num">OPENAI_API_KEYS</code>):{' '}
                <strong className="text-[var(--ink)]">{openaiPool?.totalKeys ?? 0}/6 slot</strong>
              </span>
              <button
                type="button"
                disabled={testingProvider === 'openai'}
                onClick={() => void runConnectionTest('openai')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink)] disabled:opacity-50"
              >
                {testingProvider === 'openai' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Uji OpenAI</span>
              </button>
            </div>
            {testResults.openai && (
              <p className="text-xs text-[var(--ink-secondary)]">{testResults.openai.message}</p>
            )}
          </div>
        )}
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
                      updateRoute(
                        role,
                        nextProv,
                        nextProv === 'openai' ? 'gpt-4o-mini' : 'auto'
                      );
                    }}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]"
                  >
                    <option value="custom_openai">Custom OpenAI (Utama)</option>
                    <option value="anthropic">Anthropic (Claude)</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI Resmi</option>
                  </select>
                </div>
                <div className="md:col-span-4">
                  <label htmlFor={`role-model-${role}`} className="sr-only">
                    Model ID untuk {info.title}
                  </label>
                  {route.provider === 'gemini' ? (
                    <select
                      id={`role-model-${role}`}
                      value={
                        GEMINI_MODEL_OPTIONS.some((o) => o.value === route.model)
                          ? route.model
                          : 'auto'
                      }
                      onChange={(e) => updateRoute(role, route.provider, e.target.value)}
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-num text-[var(--ink)]"
                    >
                      {GEMINI_MODEL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : route.provider === 'custom_openai' || route.provider === 'anthropic' ? (
                    <select
                      id={`role-model-${role}`}
                      value={route.model || 'auto'}
                      onChange={(e) => updateRoute(role, route.provider, e.target.value)}
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-num text-[var(--ink)]"
                    >
                      <option value="auto">
                        {route.provider === 'custom_openai'
                          ? effectiveCustomModels.length > 0
                            ? `Auto (${effectiveCustomModels.length} model failover)`
                            : 'Auto (Default Env Server)'
                          : `Auto (${effectiveAnthropicModels.length} model failover)`}
                      </option>
                      {(route.provider === 'custom_openai'
                        ? effectiveCustomModels
                        : effectiveAnthropicModels
                      ).map((m) => (
                        <option key={m} value={m}>
                          Mulai dari: {m}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`role-model-${role}`}
                      type="text"
                      value={route.model}
                      onChange={(e) => updateRoute(role, route.provider, e.target.value)}
                      placeholder="gpt-4o-mini"
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-num text-[var(--ink)]"
                    />
                  )}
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
                Experimental Intelligence Layer
              </h2>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] max-w-2xl leading-relaxed">
              Kontrol opsional untuk Gemini Decision 2 (Preview) dan Gemini Embedding 2 (GA).
              Mematikan fitur ini tidak memengaruhi jalannya Reading MVP, kuis, maupun analitik dasar.
            </p>
          </div>
          <Link
            to="/lab"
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
