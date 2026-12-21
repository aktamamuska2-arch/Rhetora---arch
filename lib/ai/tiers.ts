import type { AIProviderId, CefrTarget, DifficultyLevel } from '@/lib/rhetora/types';

export const MAX_POOL_KEYS = 6;
export const MAX_FAILOVER_MODELS = 3;

export type GeminiTierModel =
  | 'gemini-3.5-flash-lite'
  | 'gemini-helium'
  | 'gemini-4-hydrogen';

export type GeminiTaskWeight = 'light' | 'medium' | 'heavy';

export type KeyTokenFormat =
  | 'aq_token'
  | 'aiza_token'
  | 'sk_ant_token'
  | 'sk_token'
  | 'custom_token';

export type GeminiKeyFormat = KeyTokenFormat;

export interface GeminiTierDescriptor {
  model: GeminiTierModel;
  tier: GeminiTaskWeight;
  shortName: string;
  label: string;
  roleSummary: string;
}

export const GEMINI_TIER_MODELS: readonly GeminiTierDescriptor[] = [
  {
    model: 'gemini-3.5-flash-lite',
    tier: 'light',
    shortName: 'Flash Lite',
    label: 'Ringan · Flash Lite',
    roleSummary: 'Tugas ringan & berulang: audit kualitas, ringkasan diagnostik, pengecekan cepat.',
  },
  {
    model: 'gemini-helium',
    tier: 'medium',
    shortName: 'Helium',
    label: 'Sedang · Helium',
    roleSummary: 'Tugas sedang & seimbang: generasi paket bacaan standar dan analisis adaptif.',
  },
  {
    model: 'gemini-4-hydrogen',
    tier: 'heavy',
    shortName: 'Hydrogen',
    label: 'Berat · Hydrogen',
    roleSummary: 'Tugas berat & kompleks: teks panjang C1–C2, soal banyak, penalaran mendalam.',
  },
] as const;

export const GEMINI_TIER_FALLBACK_ORDER: Record<GeminiTierModel, readonly GeminiTierModel[]> = {
  'gemini-3.5-flash-lite': ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'],
  'gemini-helium': ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
  'gemini-4-hydrogen': ['gemini-4-hydrogen', 'gemini-helium', 'gemini-3.5-flash-lite'],
};

export interface CustomOpenAIPreset {
  id: string;
  label: string;
  baseUrl: string;
  suggestedModels: [string, string, string];
}

export const CUSTOM_OPENAI_PRESETS: readonly CustomOpenAIPreset[] = [
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    suggestedModels: [
      'google/gemini-2.5-flash',
      'deepseek/deepseek-chat-v3-0324:free',
      'meta-llama/llama-3.3-70b-instruct:free',
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    suggestedModels: [
      'llama-3.3-70b-versatile',
      'qwen/qwen3-32b',
      'llama-3.1-8b-instant',
    ],
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    suggestedModels: [
      'meta/llama-3.3-70b-instruct',
      'deepseek-ai/deepseek-v3.1',
      'qwen/qwen2.5-72b-instruct',
    ],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner', 'deepseek-chat'],
  },
  {
    id: 'together',
    label: 'Together AI',
    baseUrl: 'https://api.together.xyz/v1',
    suggestedModels: [
      'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      'Qwen/Qwen2.5-72B-Instruct-Turbo',
      'deepseek-ai/DeepSeek-V3',
    ],
  },
];

export const ANTHROPIC_MODEL_SUGGESTIONS: readonly string[] = [
  'claude-sonnet-4-20250514',
  'claude-3-7-sonnet-latest',
  'claude-3-5-sonnet-latest',
  'claude-3-5-haiku-latest',
];

export interface SlotModelStatus {
  status: 'ready' | 'cooldown' | 'invalid';
  cooldownRemainingSec: number;
}

export interface ProviderPoolSlotSnapshot {
  slot: number;
  format: KeyTokenFormat;
  invalid: boolean;
  models: Record<string, SlotModelStatus>;
}

export interface ProviderPoolStatusSnapshot {
  provider: AIProviderId;
  configured: boolean;
  totalKeys: number;
  maxKeys: number;
  maxModels: number;
  activeModels: string[];
  defaultBaseUrl?: string;
  defaultModels?: string[];
  slots: ProviderPoolSlotSnapshot[];
  modelSummaries: Array<{
    model: string;
    readyKeys: number;
    totalKeys: number;
    shortestCooldownSec: number;
  }>;
  stats: {
    totalRequests: number;
    zeroWaitFailovers: number;
    activeCooldownCount: number;
  };
}

export interface GeminiPoolStatusSnapshot {
  configured: boolean;
  totalKeys: number;
  slots: Array<{
    slot: number;
    format: KeyTokenFormat;
    invalid: boolean;
    models: Record<GeminiTierModel, SlotModelStatus>;
  }>;
  models: Record<
    GeminiTierModel,
    {
      tier: GeminiTaskWeight;
      shortName: string;
      label: string;
      readyKeys: number;
      totalKeys: number;
      shortestCooldownSec: number;
    }
  >;
  stats: {
    totalRequests: number;
    zeroWaitFailovers: number;
    activeCooldownCount: number;
  };
}

export function normalizeFailoverModels(
  models: Array<string | undefined | null> | undefined,
  fallback?: string[]
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...(models ?? []), ...(fallback ?? [])]) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed || trimmed === 'auto') continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= MAX_FAILOVER_MODELS) break;
  }
  return out;
}

export function resolveGenerationModelTier(params: {
  difficulty?: DifficultyLevel | number;
  cefrTarget?: CefrTarget | string;
  questionCount?: number;
  passageWordCount?: number;
}): GeminiTierModel {
  const difficulty = Number(params.difficulty ?? 3);
  const questionCount = Number(params.questionCount ?? 6);
  const passageWordCount = Number(params.passageWordCount ?? 380);
  const cefr = String(params.cefrTarget ?? 'B2+').toUpperCase();

  if (
    difficulty >= 4 ||
    cefr === 'C1' ||
    cefr === 'C2' ||
    questionCount >= 9 ||
    passageWordCount >= 480
  ) {
    return 'gemini-4-hydrogen';
  }
  return 'gemini-helium';
}

export function resolveGeminiModelForTask(
  requestedModel: string | undefined,
  taskWeight: GeminiTaskWeight,
  generationHints?: {
    difficulty?: DifficultyLevel | number;
    cefrTarget?: CefrTarget | string;
    questionCount?: number;
    passageWordCount?: number;
  }
): GeminiTierModel | string {
  const trimmed = requestedModel?.trim();
  if (!trimmed || trimmed === 'auto') {
    if (taskWeight === 'light') return 'gemini-3.5-flash-lite';
    if (taskWeight === 'heavy') return 'gemini-4-hydrogen';
    if (generationHints) return resolveGenerationModelTier(generationHints);
    return 'gemini-helium';
  }
  return trimmed;
}
