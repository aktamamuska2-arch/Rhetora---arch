import type {
  AIProviderId,
  AIRoleId,
  GenerationParams,
  Passage,
  Question,
} from '@/lib/rhetora/types';
import type { GeminiTaskWeight, KeyTokenFormat, PoolAttemptTrace, PoolRoutingStrategy } from './tiers';

export interface ProviderRequestOptions {
  provider: AIProviderId;
  model: string;
  fallbackModels?: string[];
  taskWeight?: GeminiTaskWeight;
  allowModelFallback?: boolean;
  customBaseUrl?: string;
  overrideApiKeys?: string;
  poolStrategy?: PoolRoutingStrategy;
  systemInstruction: string;
  prompt: string;
  jsonSchema?: Record<string, unknown>;
  timeoutMs?: number;
}

export interface ProviderTextResponse {
  text: string;
  provider: AIProviderId;
  model: string;
  latencyMs: number;
  slotUsed?: number;
  keyFormat?: KeyTokenFormat;
  failovers?: number;
  modelFallbackUsed?: boolean;
  attemptsTrace?: PoolAttemptTrace[];
  poolSize?: number;
}

export interface ProviderErrorPayload {
  code:
    | 'MISSING_KEY'
    | 'INVALID_KEY'
    | 'INVALID_ENDPOINT'
    | 'RATE_LIMITED'
    | 'TIMEOUT'
    | 'INVALID_OUTPUT'
    | 'UPSTREAM_ERROR';
  message: string;
  provider: AIProviderId;
  status: number;
  attemptsTrace?: PoolAttemptTrace[];
}

export class AIGatewayError extends Error {
  public readonly payload: ProviderErrorPayload;

  constructor(payload: ProviderErrorPayload) {
    super(payload.message);
    this.name = 'AIGatewayError';
    this.payload = payload;
  }
}

export interface GenerateApiRequest {
  params: GenerationParams;
  provider: AIProviderId;
  model: string;
  fallbackModels?: string[];
  validatorProvider?: AIProviderId;
  validatorModel?: string;
  validatorFallbackModels?: string[];
  customBaseUrl?: string;
  poolStrategy?: PoolRoutingStrategy;
  role?: AIRoleId;
}

export interface RawGeneratedPayload {
  passage: Omit<Passage, 'sourceType' | 'createdAt' | 'validationStatus' | 'wordCount' | 'estimatedMinutes'>;
  questions: Array<Record<string, unknown>>;
}

export type QualityReviewResult = {
  summary: string;
  flaggedIds: { id: string; reason: string }[];
};

export type NormalizedGeneratedQuestion = Question;
