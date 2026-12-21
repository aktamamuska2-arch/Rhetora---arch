export type DecisionQuestionType = 'noul' | 'choice' | 'score';

export interface NoulQuestionSpec {
  type: 'noul';
  instructions: string;
  criteria?: {
    true_description: string;
    false_description: string;
  };
}

export interface ChoiceQuestionSpec {
  type: 'choice';
  instructions: string;
  criteria: Record<string, string>; // 2..255 options
}

export interface ScoreQuestionSpec {
  type: 'score';
  instructions: string;
  criteria: string[]; // 2..255 levels ordered lowest first
}

export type DecisionQuestionSpec =
  | NoulQuestionSpec
  | ChoiceQuestionSpec
  | ScoreQuestionSpec;

export interface NoulAnswer {
  type: 'noul';
  noul: number; // calibrated P(yes) in [0, 1]
  confidence: number; // max(noul, 1 - noul) in [0.5, 1]
}

export interface ChoiceAnswer {
  type: 'choice';
  choice: string;
  probabilities: Record<string, number>;
  confidence: number;
}

export interface ScoreAnswer {
  type: 'score';
  score: number; // probability-weighted expected index
  legend: Record<string, string>;
  probabilities: Record<string, number>;
  confidence: number; // clustering score in [0, 1]
}

export type DecisionAnswer = NoulAnswer | ChoiceAnswer | ScoreAnswer;

export interface DecisionUsage {
  totalInputTokens?: number;
  totalOutputTokens: number; // always 0 for Decisions API
}

export interface DecisionEvaluationResult {
  model: string;
  apiVersion: string;
  answers: Record<string, DecisionAnswer>;
  latencyMs: number;
  usage: DecisionUsage;
  promptFeedback?: unknown;
  evaluatedAt: string;
}

export interface DecisionHealthResult {
  available: boolean;
  configured: boolean;
  model: string;
  apiVersion: string;
  latencyMs?: number;
  errorCode?: IntelligenceErrorCode;
  message: string;
  checkedAt: string;
}

export type IntelligenceErrorCode =
  | 'MISSING_KEY'
  | 'AUTH_ERROR'
  | 'PREVIEW_UNAVAILABLE'
  | 'INVALID_INPUT'
  | 'SAFETY_BLOCKED'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'DIMENSION_MISMATCH'
  | 'UPSTREAM_ERROR';

export class IntelligenceError extends Error {
  public readonly code: IntelligenceErrorCode;
  public readonly status: number;
  public readonly service: 'decision' | 'embedding' | 'vector_store';

  constructor(opts: {
    code: IntelligenceErrorCode;
    status: number;
    service: 'decision' | 'embedding' | 'vector_store';
    message: string;
  }) {
    super(opts.message);
    this.name = 'IntelligenceError';
    this.code = opts.code;
    this.status = opts.status;
    this.service = opts.service;
  }
}

export interface DecisionProvider {
  readonly model: string;
  readonly apiVersion: string;
  evaluateYesNo(
    input: string,
    key: string,
    spec: NoulQuestionSpec
  ): Promise<{ answer: NoulAnswer; latencyMs: number; usage: DecisionUsage }>;
  evaluateChoice(
    input: string,
    key: string,
    spec: ChoiceQuestionSpec
  ): Promise<{ answer: ChoiceAnswer; latencyMs: number; usage: DecisionUsage }>;
  evaluateRubric(
    input: string,
    key: string,
    spec: ScoreQuestionSpec
  ): Promise<{ answer: ScoreAnswer; latencyMs: number; usage: DecisionUsage }>;
  evaluateBatch(
    input: string,
    questions: Record<string, DecisionQuestionSpec>,
    timeoutMs?: number
  ): Promise<DecisionEvaluationResult>;
  healthCheck(): Promise<DecisionHealthResult>;
}

// =====================================================================
// Embedding 2 & VectorStore Types
// =====================================================================

export type EmbeddingDimension = 768 | 1536 | 3072;
export type EmbeddingTaskFormat =
  | 'search_query'
  | 'search_document'
  | 'similarity'
  | 'classification';

export interface EmbeddingMetadata {
  model: string;
  apiVersion: string;
  dimensions: EmbeddingDimension;
  embeddingVersion: string;
  maxInputTokens: number;
}

export interface EmbeddingVectorResult {
  vector: number[];
  dimensions: number;
  model: string;
  contentHash: string;
  estimatedTokens: number;
  truncatedWarning: boolean;
  latencyMs: number;
}

export interface EmbeddingBatchResult {
  vectors: EmbeddingVectorResult[];
  model: string;
  dimensions: EmbeddingDimension;
  totalLatencyMs: number;
}

export interface EmbeddingHealthResult {
  available: boolean;
  configured: boolean;
  model: string;
  apiVersion: string;
  dimensions: EmbeddingDimension;
  latencyMs?: number;
  errorCode?: IntelligenceErrorCode;
  message: string;
  checkedAt: string;
}

export interface EmbeddingProvider {
  readonly model: string;
  readonly embeddingVersion: string;
  embedDocument(
    title: string,
    text: string,
    dimensions?: EmbeddingDimension
  ): Promise<EmbeddingVectorResult>;
  embedQuery(
    query: string,
    taskFormat?: Exclude<EmbeddingTaskFormat, 'search_document'>,
    dimensions?: EmbeddingDimension
  ): Promise<EmbeddingVectorResult>;
  embedBatch(
    items: Array<{ title?: string; text: string }>,
    taskFormat: EmbeddingTaskFormat,
    dimensions?: EmbeddingDimension
  ): Promise<EmbeddingBatchResult>;
  getEmbeddingMetadata(dimensions?: EmbeddingDimension): EmbeddingMetadata;
  healthCheck(): Promise<EmbeddingHealthResult>;
}

export type ResourceKind =
  | 'passage'
  | 'question'
  | 'chapter'
  | 'objective'
  | 'skill'
  | 'explanation'
  | 'error_category'
  | 'note';

export interface IndexableDocument {
  id: string;
  kind: ResourceKind;
  title: string;
  text: string;
  metadata: {
    chapterId?: string;
    domainId?: string;
    skillId?: string;
    questionType?: string;
    cefrTarget?: string;
    difficulty?: number;
    passageId?: string;
    sourceType?: string;
  };
}

export interface VectorRecord extends IndexableDocument {
  vector: number[];
  model: string;
  dimensions: EmbeddingDimension;
  embeddingVersion: string;
  contentHash: string;
  indexedAt: string;
}

export interface VectorIndexMetadata {
  key: 'primary';
  model: string;
  dimensions: EmbeddingDimension;
  embeddingVersion: string;
  documentCount: number;
  estimatedBytes: number;
  lastIndexedAt: string;
}

export interface VectorSearchFilters {
  kinds?: ResourceKind[];
  domainId?: string;
  chapterId?: string;
  skillId?: string;
  questionType?: string;
  cefrTarget?: string;
  excludeIds?: string[];
}

export interface VectorSearchResult {
  record: Omit<VectorRecord, 'vector'>;
  similarityScore: number; // cosine similarity (-1..1), ranking signal only
  keywordScore: number; // lexical match score (0..1)
  combinedScore: number; // ranking score (cosine or RRF hybrid)
  rank: number;
  mode: 'semantic' | 'keyword' | 'hybrid';
}

export interface VectorStore {
  upsert(record: VectorRecord): Promise<void>;
  upsertMany(records: VectorRecord[]): Promise<void>;
  get(id: string): Promise<VectorRecord | undefined>;
  delete(id: string): Promise<void>;
  search(
    queryVector: number[] | null,
    queryText: string,
    options: {
      topK?: number;
      mode?: 'semantic' | 'keyword' | 'hybrid';
      expectedModel?: string;
      expectedDimensions?: EmbeddingDimension;
      filters?: VectorSearchFilters;
      hybridWeight?: number; // 0 = keyword only, 1 = semantic only
    }
  ): Promise<VectorSearchResult[]>;
  reindex(records: VectorRecord[], metadata: VectorIndexMetadata): Promise<void>;
  getIndexMetadata(): Promise<VectorIndexMetadata | null>;
  getAllRecords(): Promise<VectorRecord[]>;
}

export interface IntelligenceConfig {
  decisionEnabled: boolean;
  embeddingEnabled: boolean;
  embeddingDimension: EmbeddingDimension;
  hybridWeight: number; // default 0.72
  duplicateWarningSimilarity: number; // screening flag only, default 0.86
}

export interface ExperimentRecord {
  id: string;
  kind: 'decision' | 'semantic' | 'decision_benchmark' | 'retrieval_benchmark' | 'dimension_benchmark';
  title: string;
  model: string;
  createdAt: string;
  summary: string;
  payload: unknown;
}
