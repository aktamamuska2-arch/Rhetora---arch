'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useRhetora } from '@/components/AppContext';
import {
  ANTHROPIC_MODEL_SUGGESTIONS,
  CUSTOM_OPENAI_PRESETS,
  MAX_FAILOVER_MODELS,
  MAX_POOL_KEYS,
  formatApiKeyHeader,
  joinClientKeyList,
  normalizeFailoverModels,
  parseClientKeyList,
  type PoolAttemptTrace,
  type PoolRoutingStrategy,
  type PoolSlotProbeResult,
} from '@/lib/ai/tiers';
import { validateExternalEndpointUrl } from '@/lib/rhetora/url-safety';
import type { AIProviderId } from '@/lib/rhetora/types';

interface AIConnectionPanelProps {
  activeProvider: AIProviderId;
  onProviderChange: (provider: AIProviderId) => void;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

const PROVIDER_TABS: Array<{
  id: AIProviderId;
  label: string;
  officialBaseUrl: string;
  keyHint: string;
}> = [
  {
    id: 'custom_openai',
    label: 'Custom OpenAI',
    officialBaseUrl: '',
    keyHint: 'sk-..., gsk_..., dsb.',
  },
  {
    id: 'gemini',
    label: 'Gemini',
    officialBaseUrl: 'https://generativelanguage.googleapis.com',
    keyHint: 'AIza... / AQ...',
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    officialBaseUrl: 'https://api.anthropic.com/v1',
    keyHint: 'sk-ant-...',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    officialBaseUrl: 'https://api.openai.com/v1',
    keyHint: 'sk-...',
  },
];

const GEMINI_SUGGESTIONS = [
  'auto',
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-4-hydrogen',
];

const OPENAI_SUGGESTIONS = ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'];

function formatReasonLabel(reasonKind?: string): string {
  switch (reasonKind) {
    case 'rate_limit':
      return '429 Kuota';
    case 'quota_exhausted':
      return '402 Saldo';
    case 'invalid_key':
      return '401 Ditolak';
    case 'model_access':
      return '403/404 Model';
    case 'transient':
      return 'Jaringan/Timeout';
    default:
      return 'Gagal';
  }
}

export function AIConnectionPanel({
  activeProvider,
  onProviderChange,
  title = 'Koneksi AI Mandiri',
  subtitle = 'Masukkan hingga 6 API key sebagai pool, Base URL, dan model langsung di sini.',
  compact = false,
}: AIConnectionPanelProps) {
  const { aiSettings, updateAISettings } = useRhetora();

  const storedRawKey = aiSettings.clientApiKeys?.[activeProvider] ?? '';
  const storedKeyList = useMemo(() => parseClientKeyList(storedRawKey), [storedRawKey]);

  const [slots, setSlots] = useState<string[]>(() =>
    storedKeyList.length > 0 ? storedKeyList : ['']
  );
  const [revealedSlots, setRevealedSlots] = useState<Record<number, boolean>>({});
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [showFailover, setShowFailover] = useState(false);
  const [testingMode, setTestingMode] = useState<'pool' | 'slots' | 'reset' | null>(null);
  const [slotStatuses, setSlotStatuses] = useState<Record<number, PoolSlotProbeResult>>({});
  const [lastTrace, setLastTrace] = useState<PoolAttemptTrace[]>([]);
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const lastSyncedRef = useRef<{ provider: AIProviderId; raw: string }>({
    provider: activeProvider,
    raw: storedRawKey,
  });

  // Sync slots cleanly when switching provider or when IndexedDB hydrates externally
  useEffect(() => {
    const providerChanged = lastSyncedRef.current.provider !== activeProvider;
    const externalChange = lastSyncedRef.current.raw !== storedRawKey;

    if (providerChanged) {
      lastSyncedRef.current = { provider: activeProvider, raw: storedRawKey };
      setSlots(storedKeyList.length > 0 ? storedKeyList : ['']);
      setRevealedSlots({});
      setSlotStatuses({});
      setLastTrace([]);
      setTestFeedback(null);
      setShowBulkPaste(false);
      setBulkText('');
    } else if (externalChange) {
      lastSyncedRef.current = { provider: activeProvider, raw: storedRawKey };
      setSlots(storedKeyList.length > 0 ? storedKeyList : ['']);
    }
  }, [activeProvider, storedRawKey, storedKeyList]);

  const tabMeta =
    PROVIDER_TABS.find((t) => t.id === activeProvider) ?? PROVIDER_TABS[0];

  const rememberKeys = aiSettings.rememberApiKeys !== false;
  const poolStrategy: PoolRoutingStrategy =
    aiSettings.poolStrategy === 'round_robin' ? 'round_robin' : 'priority';
  const savedModels = aiSettings.failoverModels?.[activeProvider] ?? [];
  const primaryModel = savedModels[0] ?? (activeProvider === 'gemini' ? 'auto' : '');

  const filledKeys = useMemo(() => parseClientKeyList(slots.join('\n')), [slots]);
  const hasAnyProbeError = useMemo(
    () => Object.values(slotStatuses).some((s) => s.status !== 'ready'),
    [slotStatuses]
  );

  const modelSuggestions = useMemo(() => {
    if (activeProvider === 'gemini') return GEMINI_SUGGESTIONS;
    if (activeProvider === 'anthropic') return [...ANTHROPIC_MODEL_SUGGESTIONS];
    if (activeProvider === 'openai') return OPENAI_SUGGESTIONS;
    const preset = CUSTOM_OPENAI_PRESETS.find(
      (p) => p.baseUrl === aiSettings.customBaseUrl.trim()
    );
    if (preset) return [...new Set(preset.suggestedModels)];
    return [
      'google/gemini-2.5-flash',
      'deepseek/deepseek-chat-v3-0324:free',
      'llama-3.3-70b-versatile',
      'deepseek-chat',
    ];
  }, [activeProvider, aiSettings.customBaseUrl]);

  const baseUrlCheck = useMemo(() => {
    if (activeProvider !== 'custom_openai') return { valid: true, message: '' };
    const raw = aiSettings.customBaseUrl.trim().replace(/\/chat\/completions\/?$/i, '');
    if (!raw) return { valid: true, message: '' };
    const res = validateExternalEndpointUrl(raw);
    return { valid: res.allowed, message: res.reason ?? '' };
  }, [activeProvider, aiSettings.customBaseUrl]);

  const persistSlots = (nextSlots: string[]) => {
    setSlots(nextSlots);
    const joined = joinClientKeyList(nextSlots);
    lastSyncedRef.current = { provider: activeProvider, raw: joined };
    void updateAISettings({
      ...aiSettings,
      clientApiKeys: {
        ...aiSettings.clientApiKeys,
        [activeProvider]: joined,
      },
    });
  };

  const handleSlotChange = (idx: number, val: string) => {
    setTestFeedback(null);
    setSlotStatuses((prev) => {
      const copy = { ...prev };
      delete copy[idx + 1];
      return copy;
    });
    const next = [...slots];
    next[idx] = val;
    persistSlots(next);
  };

  const handleAddSlot = () => {
    if (slots.length >= MAX_POOL_KEYS) return;
    setSlots((prev) => [...prev, '']);
  };

  const handleRemoveSlot = (idx: number) => {
    setTestFeedback(null);
    setSlotStatuses({});
    setLastTrace([]);
    if (slots.length <= 1) {
      persistSlots(['']);
      return;
    }
    const next = slots.filter((_, i) => i !== idx);
    persistSlots(next.length > 0 ? next : ['']);
  };

  const handleApplyBulkPaste = () => {
    const parsed = parseClientKeyList(bulkText);
    if (parsed.length === 0) {
      setShowBulkPaste(false);
      setBulkText('');
      return;
    }
    setTestFeedback(null);
    setSlotStatuses({});
    setLastTrace([]);
    persistSlots(parsed);
    setBulkText('');
    setShowBulkPaste(false);
  };

  const handleStrategyChange = (strategy: PoolRoutingStrategy) => {
    void updateAISettings({
      ...aiSettings,
      poolStrategy: strategy,
    });
  };

  const updateBaseUrl = (nextUrl: string) => {
    setTestFeedback(null);
    void updateAISettings({
      ...aiSettings,
      customBaseUrl: nextUrl,
    });
  };

  const updateModelAt = (idx: number, nextModel: string) => {
    setTestFeedback(null);
    const list = savedModels.length > 0 ? [...savedModels] : [''];
    list[idx] = nextModel;
    void updateAISettings({
      ...aiSettings,
      failoverModels: {
        ...aiSettings.failoverModels,
        [activeProvider]: list.slice(0, MAX_FAILOVER_MODELS),
      },
      routing: {
        ...aiSettings.routing,
        question_generator: {
          provider: activeProvider,
          model: (list[0] ?? '').trim() || (activeProvider === 'gemini' ? 'auto' : ''),
        },
      },
    });
  };

  const removeModelAt = (idx: number) => {
    const next = savedModels.filter((_, i) => i !== idx);
    void updateAISettings({
      ...aiSettings,
      failoverModels: {
        ...aiSettings.failoverModels,
        [activeProvider]: next,
      },
    });
  };

  const applyPreset = (presetId: string) => {
    const preset = CUSTOM_OPENAI_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setTestFeedback(null);
    const uniqueModels = normalizeFailoverModels(preset.suggestedModels);
    void updateAISettings({
      ...aiSettings,
      defaultProvider: 'custom_openai',
      customBaseUrl: preset.baseUrl,
      failoverModels: {
        ...aiSettings.failoverModels,
        custom_openai: uniqueModels,
      },
      routing: {
        ...aiSettings.routing,
        question_generator: {
          provider: 'custom_openai',
          model: uniqueModels[0] ?? 'auto',
        },
      },
    });
  };

  const handleToggleRemember = (checked: boolean) => {
    void updateAISettings({
      ...aiSettings,
      rememberApiKeys: checked,
    });
  };

  const runPoolRequest = async (mode: 'pool' | 'slots' | 'reset') => {
    setTestingMode(mode);
    setTestFeedback(null);
    if (mode !== 'reset') {
      setLastTrace([]);
    }
    try {
      const apiKeyHeader = formatApiKeyHeader(slots.join(','));
      const modelChain =
        activeProvider === 'gemini'
          ? [primaryModel || 'auto']
          : normalizeFailoverModels(savedModels);

      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKeyHeader ? { 'x-rhetora-api-key': apiKeyHeader } : {}),
        },
        body: JSON.stringify({
          provider: activeProvider,
          model: modelChain[0] ?? '',
          fallbackModels: activeProvider === 'gemini' ? undefined : modelChain,
          customBaseUrl:
            activeProvider === 'custom_openai' ? aiSettings.customBaseUrl.trim() : undefined,
          poolStrategy,
          probeAllSlots: mode === 'slots',
          resetPool: mode === 'reset',
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        model?: string;
        latencyMs?: number;
        slotUsed?: number;
        poolSize?: number;
        failovers?: number;
        keySource?: string;
        message?: string;
        attemptsTrace?: PoolAttemptTrace[];
        slotResults?: PoolSlotProbeResult[];
      };

      if (mode === 'reset') {
        setSlotStatuses({});
        setLastTrace([]);
        setTestFeedback({
          ok: Boolean(res.ok && data.ok),
          message: data.message || 'Status cooldown pool telah direset.',
        });
        return;
      }

      if (Array.isArray(data.slotResults)) {
        const mapped: Record<number, PoolSlotProbeResult> = {};
        for (const item of data.slotResults) {
          mapped[item.slot] = item;
        }
        setSlotStatuses(mapped);
      }

      if (Array.isArray(data.attemptsTrace)) {
        setLastTrace(data.attemptsTrace);
        // Update individual slot badges from real failover trace too
        if (data.attemptsTrace.length > 0 && mode === 'pool') {
          setSlotStatuses((prev) => {
            const next = { ...prev };
            for (const step of data.attemptsTrace ?? []) {
              next[step.slot] = {
                slot: step.slot,
                format: 'custom_token',
                status:
                  step.status === 'ok'
                    ? 'ready'
                    : step.reasonKind === 'invalid_key'
                      ? 'invalid'
                      : 'cooldown',
                latencyMs: step.latencyMs,
                message:
                  step.status === 'ok'
                    ? `Siap (${step.latencyMs} ms)`
                    : formatReasonLabel(step.reasonKind),
              };
            }
            return next;
          });
        }
      }

      if (res.ok && data.ok) {
        if (mode === 'slots') {
          setTestFeedback({
            ok: true,
            message: data.message || 'Pengujian seluruh slot selesai.',
          });
        } else {
          const srcLabel = data.keySource === 'byok' ? 'pool mandiri' : 'env server';
          const foNote =
            data.failovers && data.failovers > 0 ? ` · ${data.failovers}× failover` : '';
          setTestFeedback({
            ok: true,
            message: `Terhubung ke ${data.model ?? activeProvider} via Slot #${data.slotUsed ?? 1}/${data.poolSize ?? 1} (${data.latencyMs ?? 0} ms${foNote} · ${srcLabel}).`,
          });
        }
      } else {
        setTestFeedback({
          ok: false,
          message: data.message || 'Koneksi pool gagal. Periksa API key, Base URL, atau model.',
        });
      }
    } catch {
      setTestFeedback({
        ok: false,
        message: 'Tidak dapat menghubungi endpoint uji koneksi pool.',
      });
    } finally {
      setTestingMode(null);
    }
  };

  const datalistId = `rhetora-models-${activeProvider}-${compact ? 'gen' : 'set'}`;
  const backupModels = savedModels.slice(1);
  const busy = testingMode !== null;

  return (
    <section
      aria-label="Koneksi AI Mandiri"
      className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 sm:p-6 flex flex-col gap-5"
    >
      {/* Header Row: Title + Pool Status Actions */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h2 className="font-display text-lg font-bold text-[var(--ink)] tracking-tight">
                {title}
              </h2>
              <span className="text-xs font-semibold text-[var(--accent)] whitespace-nowrap font-mono-num">
                · {filledKeys.length}/{MAX_POOL_KEYS} key pool
              </span>
            </div>
            {!compact && (
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-relaxed max-w-xl">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            {hasAnyProbeError && (
              <button
                type="button"
                onClick={() => void runPoolRequest('reset')}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink-secondary)] whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Status</span>
              </button>
            )}
            {filledKeys.length >= 2 && (
              <button
                type="button"
                onClick={() => void runPoolRequest('slots')}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-xs font-semibold text-[var(--ink)] whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
              >
                {testingMode === 'slots' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Activity className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                )}
                <span>Uji Semua Slot</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void runPoolRequest('pool')}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
            >
              {testingMode === 'pool' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Tes Pool</span>
            </button>
          </div>
        </div>

        {/* Provider Switcher */}
        <div
          role="tablist"
          aria-label="Pilih penyedia AI"
          className="grid grid-cols-2 sm:inline-flex sm:self-start gap-1 p-1 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]"
        >
          {PROVIDER_TABS.map((tab) => {
            const active = activeProvider === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTestFeedback(null);
                  onProviderChange(tab.id);
                  void updateAISettings({
                    ...aiSettings,
                    defaultProvider: tab.id,
                  });
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 text-center transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Base URL & Model Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`byok-url-${compact ? 'gen' : 'set'}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]"
          >
            <Globe className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>Base URL</span>
          </label>
          {activeProvider === 'custom_openai' ? (
            <input
              id={`byok-url-${compact ? 'gen' : 'set'}`}
              type="url"
              value={aiSettings.customBaseUrl}
              onChange={(e) => updateBaseUrl(e.target.value)}
              placeholder="https://openrouter.ai/api/v1"
              autoComplete="off"
              spellCheck={false}
              className={`w-full rounded-xl border bg-[var(--surface)] px-3 py-2.5 text-xs font-mono-num text-[var(--ink)] focus:outline-none focus:ring-2 transition-colors ${
                baseUrlCheck.valid
                  ? 'border-[var(--border)] focus:ring-[var(--accent)]/40 focus:border-[var(--accent)]'
                  : 'border-rose-500 focus:ring-rose-500/30'
              }`}
            />
          ) : (
            <input
              id={`byok-url-${compact ? 'gen' : 'set'}`}
              type="text"
              readOnly
              value={tabMeta.officialBaseUrl}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2.5 text-xs font-mono-num text-[var(--ink-muted)] cursor-default"
            />
          )}
          {!baseUrlCheck.valid && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400">{baseUrlCheck.message}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`byok-model-${compact ? 'gen' : 'set'}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>Model Utama</span>
          </label>
          <input
            id={`byok-model-${compact ? 'gen' : 'set'}`}
            type="text"
            list={datalistId}
            value={primaryModel}
            onChange={(e) => updateModelAt(0, e.target.value)}
            placeholder={
              activeProvider === 'custom_openai'
                ? 'Contoh: google/gemini-2.5-flash'
                : activeProvider === 'gemini'
                  ? 'auto'
                  : activeProvider === 'anthropic'
                    ? 'claude-sonnet-4-20250514'
                    : 'gpt-4o-mini'
            }
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs font-mono-num text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 focus:border-[var(--accent)] transition-colors"
          />
          <datalist id={datalistId}>
            {modelSuggestions.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
      </div>

      {/* Quick Presets (Custom OpenAI) */}
      {activeProvider === 'custom_openai' && (
        <div className="flex flex-wrap items-center gap-1.5 -mt-1.5">
          <span className="text-[11px] font-medium text-[var(--ink-muted)] mr-1">
            Preset cepat:
          </span>
          {CUSTOM_OPENAI_PRESETS.map((preset) => {
            const active = aiSettings.customBaseUrl.trim() === preset.baseUrl;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--accent)]/50'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}

      {/* 6-Slot API Key Pool Section */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
              <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>Pool API Key (Maks. {MAX_POOL_KEYS} Slot)</span>
            </span>
            <span className="text-[11px] text-[var(--ink-muted)]">
              Failover ke key berikutnya pada model yang sama
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Routing Strategy Toggle */}
            <div
              role="group"
              aria-label="Strategi failover pool"
              className="inline-flex p-0.5 rounded-lg bg-[var(--surface)] border border-[var(--border)]"
            >
              <button
                type="button"
                onClick={() => handleStrategyChange('priority')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  poolStrategy === 'priority'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                Berurutan
              </button>
              <button
                type="button"
                onClick={() => handleStrategyChange('round_robin')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  poolStrategy === 'round_robin'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                Rotasi
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowBulkPaste((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--accent)] whitespace-nowrap transition-colors"
            >
              <ClipboardPaste className="w-3 h-3" aria-hidden="true" />
              <span>{showBulkPaste ? 'Tutup Paste' : 'Paste Massal'}</span>
            </button>

            <button
              type="button"
              onClick={handleAddSlot}
              disabled={slots.length >= MAX_POOL_KEYS}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] hover:border-[var(--accent)] text-[11px] font-bold text-[var(--accent)] whitespace-nowrap disabled:opacity-40 transition-colors"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              <span>Tambah Key ({slots.length}/{MAX_POOL_KEYS})</span>
            </button>
          </div>
        </div>

        {/* Bulk Paste Drawer */}
        {showBulkPaste && (
          <div className="rounded-xl border border-[var(--accent)]/35 bg-[var(--surface)] p-3 flex flex-col gap-2">
            <label
              htmlFor={`byok-bulk-${compact ? 'gen' : 'set'}`}
              className="text-[11px] font-semibold text-[var(--ink)]"
            >
              Tempel hingga {MAX_POOL_KEYS} API key (pisahkan dengan baris baru atau koma)
            </label>
            <textarea
              id={`byok-bulk-${compact ? 'gen' : 'set'}`}
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`key_pertama\nkey_kedua\nkey_ketiga\n...`}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-num text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--ink-muted)] font-mono-num">
                Terdeteksi: {parseClientKeyList(bulkText).length}/{MAX_POOL_KEYS} key unik
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBulkText('');
                    setShowBulkPaste(false);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[var(--border)] text-[11px] font-medium text-[var(--ink-secondary)]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleApplyBulkPaste}
                  className="px-3 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-[11px] font-bold"
                >
                  Terapkan ke Pool
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Slot Grid (up to 6 independent slots) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {slots.map((val, idx) => {
            const slotNum = idx + 1;
            const revealed = Boolean(revealedSlots[idx]);
            const status = slotStatuses[slotNum];
            return (
              <div
                key={`slot-${idx}`}
                className="flex flex-col gap-1 min-w-0"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-8 h-9 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[11px] font-mono-num font-bold text-[var(--accent)] shrink-0">
                    #{slotNum}
                  </span>
                  <div className="relative flex-1 min-w-0 flex items-center">
                    <input
                      id={`byok-key-${compact ? 'gen' : 'set'}-${slotNum}`}
                      aria-label={`API Key Slot #${slotNum}`}
                      type={revealed ? 'text' : 'password'}
                      value={val}
                      onChange={(e) => handleSlotChange(idx, e.target.value)}
                      placeholder={`Slot #${slotNum} · ${tabMeta.keyHint}`}
                      autoComplete="off"
                      spellCheck={false}
                      className={`w-full rounded-lg border bg-[var(--surface)] pl-2.5 pr-16 py-2 text-xs font-mono-num text-[var(--ink)] focus:outline-none focus:ring-2 transition-colors ${
                        status?.status === 'ready'
                          ? 'border-emerald-500/70 focus:ring-emerald-500/30'
                          : status?.status === 'invalid'
                            ? 'border-rose-500/70 focus:ring-rose-500/30'
                            : status?.status === 'cooldown'
                              ? 'border-amber-500/70 focus:ring-amber-500/30'
                              : 'border-[var(--border)] focus:ring-[var(--accent)]/40 focus:border-[var(--accent)]'
                      }`}
                    />
                    <div className="absolute right-1 flex items-center">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedSlots((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        aria-label={revealed ? `Sembunyikan key #${slotNum}` : `Tampilkan key #${slotNum}`}
                        className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors"
                      >
                        {revealed ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(idx)}
                        aria-label={`Hapus slot #${slotNum}`}
                        className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-rose-600 transition-colors"
                      >
                        {slots.length > 1 ? (
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {status && (
                  <p
                    className={`pl-9 text-[10px] font-mono-num font-medium ${
                      status.status === 'ready'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : status.status === 'cooldown'
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {status.message}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Optional Backup Failover Models */}
      {showFailover && activeProvider !== 'gemini' && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
              <Layers className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>Model Cadangan Setelah Semua Key Gagal (Maks. {MAX_FAILOVER_MODELS} total)</span>
            </span>
            {savedModels.length < MAX_FAILOVER_MODELS && (
              <button
                type="button"
                onClick={() => updateModelAt(Math.max(1, savedModels.length), '')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                <span>Tambah</span>
              </button>
            )}
          </div>
          {backupModels.length === 0 ? (
            <p className="text-[11px] text-[var(--ink-muted)]">
              Semua slot key akan dicoba di model utama dulu. Tambahkan model cadangan bila ingin failover lintas model.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {backupModels.map((val, offset) => {
                const idx = offset + 1;
                return (
                  <div key={`bk-${idx}`} className="flex items-center gap-2">
                    <span className="text-[11px] font-mono-num text-[var(--ink-muted)] w-16 shrink-0">
                      Model #{idx + 1}
                    </span>
                    <input
                      type="text"
                      list={datalistId}
                      value={val}
                      onChange={(e) => updateModelAt(idx, e.target.value)}
                      placeholder="Nama model cadangan..."
                      className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-mono-num text-[var(--ink)]"
                    />
                    <button
                      type="button"
                      onClick={() => removeModelAt(idx)}
                      aria-label={`Hapus model cadangan ${offset + 1}`}
                      className="p-1.5 rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Footer Strip */}
      <div className="pt-2 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <label className="inline-flex items-center gap-2 text-[var(--ink-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberKeys}
              onChange={(e) => handleToggleRemember(e.target.checked)}
              className="accent-[var(--accent)] w-3.5 h-3.5"
            />
            <span>Simpan pool key di browser ini</span>
          </label>
          <span>Dikirim via proxy /api/* tanpa disimpan di server.</span>
        </div>

        {activeProvider !== 'gemini' && (
          <button
            type="button"
            onClick={() => setShowFailover((prev) => !prev)}
            className="self-start sm:self-auto text-[11px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
          >
            {showFailover ? 'Tutup model cadangan' : `+ Model cadangan (${backupModels.length})`}
          </button>
        )}
      </div>

      {/* Live Failover Trace & Result Feedback */}
      {(testFeedback || lastTrace.length > 0) && (
        <div className="flex flex-col gap-2">
          {testFeedback && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
                testFeedback.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
              }`}
            >
              {testFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span className="leading-relaxed">{testFeedback.message}</span>
            </div>
          )}

          {lastTrace.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-num">
              <span className="text-[var(--ink-muted)] mr-1">Jalur failover:</span>
              {lastTrace.map((step, i) => (
                <React.Fragment key={`${step.slot}-${step.model}-${i}`}>
                  {i > 0 && <ArrowRight className="w-3 h-3 text-[var(--ink-muted)]" aria-hidden="true" />}
                  <span
                    className={`px-2 py-0.5 rounded-md border ${
                      step.status === 'ok'
                        ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    #{step.slot} · {step.status === 'ok' ? `OK (${step.latencyMs}ms)` : formatReasonLabel(step.reasonKind)}
                  </span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
