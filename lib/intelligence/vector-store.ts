import {
  IntelligenceError,
  type EmbeddingDimension,
  type VectorIndexMetadata,
  type VectorRecord,
  type VectorSearchFilters,
  type VectorSearchResult,
  type VectorStore,
} from './types';

export function vectorNorm(v: number[]): number {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i] * v[i];
  return Math.sqrt(sum);
}

export function dotProduct(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new IntelligenceError({
      code: 'DIMENSION_MISMATCH',
      status: 400,
      service: 'vector_store',
      message: `Dimensi vektor tidak kompatibel (${a.length} vs ${b.length}). Lakukan reindex terlebih dahulu.`,
    });
  }
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const na = vectorNorm(a);
  const nb = vectorNorm(b);
  if (na === 0 || nb === 0) return 0;
  return dotProduct(a, b) / (na * nb);
}

export function normalizeVector(v: number[]): number[] {
  const n = vectorNorm(v);
  if (n === 0) return v.slice();
  return v.map((x) => x / n);
}

export function estimateVectorBytes(records: VectorRecord[]): number {
  let bytes = 0;
  for (const r of records) {
    bytes += r.vector.length * 4; // float32 equivalent estimate
    bytes += (r.title.length + r.text.length) * 2;
  }
  return bytes;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'can', 'will', 'about', 'into', 'how',
  'why', 'what', 'when', 'where', 'which', 'who', 'their', 'there', 'they',
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'ini', 'itu',
  'atau', 'adalah', 'dalam', 'sebagai', 'akan', 'tidak', 'bisa', 'saya', 'ingin',
]);

export function tokenizeForLexical(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

export function computeKeywordScore(queryTokens: string[], docText: string): number {
  if (queryTokens.length === 0) return 0;
  const docTokens = new Set(tokenizeForLexical(docText));
  if (docTokens.size === 0) return 0;

  let hits = 0;
  for (const qt of queryTokens) {
    if (docTokens.has(qt)) {
      hits += 1;
    } else {
      // Partial prefix match for morphological variants (e.g. paraphrase/paraphrasing)
      for (const dt of docTokens) {
        if (dt.length >= 4 && qt.length >= 4 && (dt.startsWith(qt.slice(0, 4)) || qt.startsWith(dt.slice(0, 4)))) {
          hits += 0.5;
          break;
        }
      }
    }
  }
  return Math.min(1, hits / queryTokens.length);
}

function matchesFilters(record: VectorRecord, filters?: VectorSearchFilters): boolean {
  if (!filters) return true;
  if (filters.excludeIds && filters.excludeIds.includes(record.id)) return false;
  if (filters.kinds && filters.kinds.length > 0 && !filters.kinds.includes(record.kind)) {
    return false;
  }
  if (filters.domainId && record.metadata.domainId !== filters.domainId) return false;
  if (filters.chapterId && record.metadata.chapterId !== filters.chapterId) return false;
  if (filters.skillId && record.metadata.skillId !== filters.skillId) return false;
  if (filters.questionType && record.metadata.questionType !== filters.questionType) return false;
  if (filters.cefrTarget && record.metadata.cefrTarget !== filters.cefrTarget) return false;
  return true;
}

function stripVector(record: VectorRecord): Omit<VectorRecord, 'vector'> {
  const { vector: _unused, ...rest } = record;
  void _unused;
  return rest;
}

/**
 * Pure ranking pipeline supporting semantic cosine, keyword lexical, and Reciprocal Rank Fusion hybrid search.
 * Similarity scores are strictly ranking signals, NOT calibrated probabilities.
 */
export function rankVectorRecords(
  records: VectorRecord[],
  queryVector: number[] | null,
  queryText: string,
  options: {
    topK?: number;
    mode?: 'semantic' | 'keyword' | 'hybrid';
    expectedModel?: string;
    expectedDimensions?: EmbeddingDimension;
    filters?: VectorSearchFilters;
    hybridWeight?: number;
  }
): VectorSearchResult[] {
  const topK = options.topK ?? 8;
  const mode = options.mode ?? (queryVector ? 'hybrid' : 'keyword');
  const semanticWeight = Math.min(1, Math.max(0, options.hybridWeight ?? 0.72));
  const queryTokens = tokenizeForLexical(queryText);

  const filtered = records.filter((r) => matchesFilters(r, options.filters));
  if (filtered.length === 0) return [];

  if (mode !== 'keyword' && queryVector) {
    for (const r of filtered) {
      if (options.expectedModel && r.model !== options.expectedModel) {
        throw new IntelligenceError({
          code: 'DIMENSION_MISMATCH',
          status: 400,
          service: 'vector_store',
          message: `Model indeks (${r.model}) tidak cocok dengan model query (${options.expectedModel}). Jalankan reindex terlebih dahulu.`,
        });
      }
      if (r.vector.length !== queryVector.length) {
        throw new IntelligenceError({
          code: 'DIMENSION_MISMATCH',
          status: 400,
          service: 'vector_store',
          message: `Dimensi indeks (${r.vector.length}) tidak cocok dengan dimensi query (${queryVector.length}). Jalankan reindex terlebih dahulu.`,
        });
      }
      if (options.expectedDimensions && r.dimensions !== options.expectedDimensions) {
        throw new IntelligenceError({
          code: 'DIMENSION_MISMATCH',
          status: 400,
          service: 'vector_store',
          message: `Metadata dimensi indeks (${r.dimensions}) tidak cocok dengan dimensi target (${options.expectedDimensions}).`,
        });
      }
    }
  }

  const scored = filtered.map((record) => {
    const similarityScore =
      mode !== 'keyword' && queryVector ? cosineSimilarity(queryVector, record.vector) : 0;
    const keywordScore = computeKeywordScore(
      queryTokens,
      `${record.title} ${record.text} ${Object.values(record.metadata).filter(Boolean).join(' ')}`
    );
    return { record, similarityScore, keywordScore };
  });

  if (mode === 'keyword') {
    return scored
      .filter((s) => s.keywordScore > 0)
      .sort((a, b) => b.keywordScore - a.keywordScore)
      .slice(0, topK)
      .map((s, idx) => ({
        record: stripVector(s.record),
        similarityScore: 0,
        keywordScore: s.keywordScore,
        combinedScore: s.keywordScore,
        rank: idx + 1,
        mode: 'keyword',
      }));
  }

  if (mode === 'semantic') {
    return scored
      .sort((a, b) => b.similarityScore - a.similarityScore)
      .slice(0, topK)
      .map((s, idx) => ({
        record: stripVector(s.record),
        similarityScore: s.similarityScore,
        keywordScore: s.keywordScore,
        combinedScore: s.similarityScore,
        rank: idx + 1,
        mode: 'semantic',
      }));
  }

  // Hybrid: Reciprocal Rank Fusion (k = 60) weighted by semanticWeight
  const rrfK = 60;
  const bySemantic = [...scored].sort((a, b) => b.similarityScore - a.similarityScore);
  const byKeyword = [...scored].sort((a, b) => b.keywordScore - a.keywordScore);

  const semRankMap = new Map<string, number>();
  bySemantic.forEach((item, idx) => semRankMap.set(item.record.id, idx + 1));

  const kwRankMap = new Map<string, number>();
  byKeyword.forEach((item, idx) => kwRankMap.set(item.record.id, idx + 1));

  return scored
    .map((item) => {
      const sr = semRankMap.get(item.record.id) ?? scored.length;
      const kr = kwRankMap.get(item.record.id) ?? scored.length;
      const kwContribution = item.keywordScore > 0 ? (1 - semanticWeight) / (rrfK + kr) : 0;
      const semContribution = semanticWeight / (rrfK + sr);
      return {
        ...item,
        combinedScore: semContribution + kwContribution,
      };
    })
    .sort((a, b) => b.combinedScore - a.combinedScore)
    .slice(0, topK)
    .map((s, idx) => ({
      record: stripVector(s.record),
      similarityScore: s.similarityScore,
      keywordScore: s.keywordScore,
      combinedScore: s.combinedScore,
      rank: idx + 1,
      mode: 'hybrid',
    }));
}

export class InMemoryVectorStore implements VectorStore {
  private map = new Map<string, VectorRecord>();
  private metadata: VectorIndexMetadata | null = null;

  async upsert(record: VectorRecord): Promise<void> {
    this.map.set(record.id, record);
  }

  async upsertMany(records: VectorRecord[]): Promise<void> {
    for (const r of records) this.map.set(r.id, r);
  }

  async get(id: string): Promise<VectorRecord | undefined> {
    return this.map.get(id);
  }

  async delete(id: string): Promise<void> {
    this.map.delete(id);
  }

  async search(
    queryVector: number[] | null,
    queryText: string,
    options: Parameters<VectorStore['search']>[2]
  ): Promise<VectorSearchResult[]> {
    return rankVectorRecords([...this.map.values()], queryVector, queryText, options);
  }

  async reindex(records: VectorRecord[], metadata: VectorIndexMetadata): Promise<void> {
    this.map.clear();
    for (const r of records) this.map.set(r.id, r);
    this.metadata = metadata;
  }

  async getIndexMetadata(): Promise<VectorIndexMetadata | null> {
    return this.metadata;
  }

  async getAllRecords(): Promise<VectorRecord[]> {
    return [...this.map.values()];
  }
}

const DB_NAME = 'rhetora_db';
const DB_VERSION = 3;

function openVectorDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB tidak tersedia.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      // Preserve v1, v2, and v3 stores regardless of which module opens rhetora_db first
      for (const [name, keyPath] of [
        ['passages', 'id'],
        ['questions', 'id'],
        ['attempts', 'id'],
        ['skills', 'skillId'],
        ['lessonProgress', 'key'],
        ['testSessions', 'id'],
        ['kv', 'key'],
        ['vectors', 'id'],
        ['vectorMeta', 'key'],
        ['experiments', 'id'],
        ['evidenceRecords', 'id'],
        ['learnerCompetencies', 'competencyId'],
        ['diagnosticHypotheses', 'id'],
        ['interventionHistory', 'id'],
        ['graphProposals', 'id'],
      ] as const) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class IndexedDBVectorStore implements VectorStore {
  private fallback = new InMemoryVectorStore();

  async upsert(record: VectorRecord): Promise<void> {
    try {
      const db = await openVectorDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('vectors', 'readwrite');
        tx.objectStore('vectors').put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      await this.fallback.upsert(record);
    }
  }

  async upsertMany(records: VectorRecord[]): Promise<void> {
    try {
      const db = await openVectorDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('vectors', 'readwrite');
        const store = tx.objectStore('vectors');
        for (const r of records) store.put(r);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      await this.fallback.upsertMany(records);
    }
  }

  async get(id: string): Promise<VectorRecord | undefined> {
    try {
      const db = await openVectorDb();
      const rec = await new Promise<VectorRecord | undefined>((resolve, reject) => {
        const tx = db.transaction('vectors', 'readonly');
        const req = tx.objectStore('vectors').get(id);
        req.onsuccess = () => resolve(req.result as VectorRecord | undefined);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return rec;
    } catch {
      return this.fallback.get(id);
    }
  }

  async delete(id: string): Promise<void> {
    try {
      const db = await openVectorDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('vectors', 'readwrite');
        tx.objectStore('vectors').delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      await this.fallback.delete(id);
    }
  }

  async getAllRecords(): Promise<VectorRecord[]> {
    try {
      const db = await openVectorDb();
      const rows = await new Promise<VectorRecord[]>((resolve, reject) => {
        const tx = db.transaction('vectors', 'readonly');
        const req = tx.objectStore('vectors').getAll();
        req.onsuccess = () => resolve((req.result as VectorRecord[]) ?? []);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return rows;
    } catch {
      return this.fallback.getAllRecords();
    }
  }

  async search(
    queryVector: number[] | null,
    queryText: string,
    options: Parameters<VectorStore['search']>[2]
  ): Promise<VectorSearchResult[]> {
    const records = await this.getAllRecords();
    return rankVectorRecords(records, queryVector, queryText, options);
  }

  async reindex(records: VectorRecord[], metadata: VectorIndexMetadata): Promise<void> {
    try {
      const db = await openVectorDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['vectors', 'vectorMeta'], 'readwrite');
        const vStore = tx.objectStore('vectors');
        vStore.clear();
        for (const r of records) vStore.put(r);
        tx.objectStore('vectorMeta').put(metadata);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      await this.fallback.reindex(records, metadata);
    }
  }

  async getIndexMetadata(): Promise<VectorIndexMetadata | null> {
    try {
      const db = await openVectorDb();
      const meta = await new Promise<VectorIndexMetadata | undefined>((resolve, reject) => {
        const tx = db.transaction('vectorMeta', 'readonly');
        const req = tx.objectStore('vectorMeta').get('primary');
        req.onsuccess = () => resolve(req.result as VectorIndexMetadata | undefined);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return meta ?? null;
    } catch {
      return this.fallback.getIndexMetadata();
    }
  }
}

export const vectorStore = new IndexedDBVectorStore();
