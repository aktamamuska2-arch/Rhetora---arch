'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useRhetora } from '@/components/AppContext';
import { buildRhetoraCorpus } from '@/lib/intelligence/corpus';
import {
  estimateVectorBytes,
  vectorStore,
} from '@/lib/intelligence/vector-store';
import {
  ALLOWED_EMBEDDING_DIMENSIONS,
  GEMINI_EMBEDDING_2_MODEL,
  GEMINI_EMBEDDING_2_VERSION,
} from '@/lib/intelligence/task-format';
import type {
  EmbeddingDimension,
  ResourceKind,
  VectorIndexMetadata,
  VectorRecord,
  VectorSearchResult,
} from '@/lib/intelligence/types';

const SEMANTIC_PRESETS = [
  {
    id: 'exercise_discovery',
    label: 'Reading Exercise Discovery',
    query: 'recognising unstated assumptions and implicit claims in scientific arguments',
    kinds: ['passage', 'question', 'chapter', 'skill'] as ResourceKind[],
  },
  {
    id: 'error_to_exercise',
    label: 'Error-to-Exercise Retrieval',
    query: 'distinguishing limited evidence from broad overgeneralisation or false vs not given',
    kinds: ['question', 'error_category', 'chapter'] as ResourceKind[],
  },
  {
    id: 'duplicate_screening',
    label: 'Semantic Duplicate Screening',
    query: 'ecosystems surviving in deep ocean darkness around volcanic chimneys',
    kinds: ['passage'] as ResourceKind[],
  },
  {
    id: 'curriculum_knowledge',
    label: 'Curriculum Knowledge Retrieval',
    query: 'strategi menemukan kalimat topik, transisi paragraf, dan parafrase akademik',
    kinds: ['chapter', 'objective', 'explanation', 'skill'] as ResourceKind[],
  },
];

function nowMs(): number {
  return Date.now();
}

export function SemanticLabTab({ enabled }: { enabled: boolean }) {
  const { passages, questions, intelligenceConfig, updateIntelligenceConfig } = useRhetora();

  const [indexMeta, setIndexMeta] = useState<VectorIndexMetadata | null>(null);
  const [indexing, setIndexing] = useState(false);
  const [indexProgress, setIndexProgress] = useState('');
  const [indexError, setIndexError] = useState<string | null>(null);

  const [query, setQuery] = useState(SEMANTIC_PRESETS[0].query);
  const [mode, setMode] = useState<'hybrid' | 'semantic' | 'keyword'>('hybrid');
  const [kindFilter, setKindFilter] = useState<ResourceKind | 'all'>('all');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchLatencyMs, setSearchLatencyMs] = useState<number | null>(null);
  const [results, setResults] = useState<VectorSearchResult[] | null>(null);

  useEffect(() => {
    let active = true;
    vectorStore
      .getIndexMetadata()
      .then((meta) => {
        if (active) setIndexMeta(meta);
      })
      .catch(() => {
        if (active) setIndexMeta(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const corpusPreview = buildRhetoraCorpus(passages, questions, {
    includeQuestions: true,
    maxQuestions: 48,
  });

  const handleIndexCorpus = async (targetDim: EmbeddingDimension) => {
    if (!enabled) {
      setIndexError('Gemini Embedding 2 sedang dinonaktifkan di menu Pengaturan.');
      return;
    }
    setIndexing(true);
    setIndexError(null);
    setIndexProgress(`Menyiapkan ${corpusPreview.length} dokumen korpus...`);

    const records: VectorRecord[] = [];
    const batchSize = 16;

    try {
      for (let i = 0; i < corpusPreview.length; i += batchSize) {
        const chunk = corpusPreview.slice(i, i + batchSize);
        setIndexProgress(
          `Mengindeks ${Math.min(i + batchSize, corpusPreview.length)}/${corpusPreview.length} (${targetDim}d)...`
        );

        const res = await fetch('/api/intelligence/embed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'batch',
            taskFormat: 'search_document',
            dimensions: targetDim,
            items: chunk.map((d) => ({ title: d.title, text: d.text })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message ?? `HTTP ${res.status}`);
        }

        const now = new Date().toISOString();
        chunk.forEach((doc, idx) => {
          const emb = data.vectors[idx];
          records.push({
            ...doc,
            vector: emb.vector,
            model: emb.model,
            dimensions: targetDim,
            embeddingVersion: GEMINI_EMBEDDING_2_VERSION,
            contentHash: emb.contentHash,
            indexedAt: now,
          });
        });
      }

      const meta: VectorIndexMetadata = {
        key: 'primary',
        model: GEMINI_EMBEDDING_2_MODEL,
        dimensions: targetDim,
        embeddingVersion: GEMINI_EMBEDDING_2_VERSION,
        documentCount: records.length,
        estimatedBytes: estimateVectorBytes(records),
        lastIndexedAt: new Date().toISOString(),
      };
      await vectorStore.reindex(records, meta);
      setIndexMeta(meta);
      setIndexProgress(`Selesai mengindeks ${records.length} dokumen (${targetDim} dimensi).`);
    } catch (err) {
      setIndexError(err instanceof Error ? err.message : 'Gagal mengindeks korpus.');
      setIndexProgress('');
    } finally {
      setIndexing(false);
    }
  };

  const handleSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    if (!q) return;
    setSearching(true);
    setSearchError(null);
    const started = nowMs();

    try {
      let queryVector: number[] | null = null;
      if (mode !== 'keyword') {
        if (!enabled) {
          throw new Error('Gemini Embedding 2 dinonaktifkan. Gunakan mode Keyword atau aktifkan di Pengaturan.');
        }
        if (!indexMeta) {
          throw new Error('Korpus belum diindeks. Klik "Indeks / Reindex Korpus" terlebih dahulu.');
        }
        const res = await fetch('/api/intelligence/embed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'query',
            taskFormat: 'search_query',
            text: q,
            dimensions: indexMeta.dimensions,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message ?? `HTTP ${res.status}`);
        }
        queryVector = data.vector;
      }

      const hits =
        mode === 'keyword' && !indexMeta
          ? await (async () => {
              // Allow keyword search preview directly over corpus without requiring embeddings
              const { rankVectorRecords } = await import('@/lib/intelligence/vector-store');
              const fakeRecords: VectorRecord[] = corpusPreview.map((d) => ({
                ...d,
                vector: [],
                model: 'keyword-only',
                dimensions: 768,
                embeddingVersion: 'n/a',
                contentHash: '',
                indexedAt: '',
              }));
              return rankVectorRecords(fakeRecords, null, q, {
                mode: 'keyword',
                topK: 10,
                filters: kindFilter === 'all' ? undefined : { kinds: [kindFilter] },
              });
            })()
          : await vectorStore.search(queryVector, q, {
              mode,
              topK: 10,
              expectedModel: mode === 'keyword' ? undefined : indexMeta?.model,
              expectedDimensions: mode === 'keyword' ? undefined : indexMeta?.dimensions,
              hybridWeight: intelligenceConfig.hybridWeight,
              filters: kindFilter === 'all' ? undefined : { kinds: [kindFilter] },
            });

      setResults(hits);
      setSearchLatencyMs(nowMs() - started);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Gagal menjalankan pencarian.');
      setResults(null);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Corpus Indexer Panel */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
              Indeks Vektor Lokal (IndexedDB)
            </h2>
          </div>
          {indexMeta ? (
            <p className="text-xs text-[var(--ink-secondary)] font-mono-num">
              {indexMeta.documentCount} dokumen · {indexMeta.model} · {indexMeta.dimensions}d · ~
              {(indexMeta.estimatedBytes / 1024).toFixed(0)} KB · v{indexMeta.embeddingVersion}
            </p>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">
              Belum ada vektor tersimpan. Siap mengindeks {corpusPreview.length} dokumen pendidikan (tanpa data profil pribadi).
            </p>
          )}
          {indexProgress && <p className="text-xs text-[var(--accent)]">{indexProgress}</p>}
          {indexError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {indexError}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Dimensi embedding"
            value={intelligenceConfig.embeddingDimension}
            onChange={(e) =>
              void updateIntelligenceConfig({
                embeddingDimension: Number(e.target.value) as EmbeddingDimension,
              })
            }
            className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs font-mono-num text-[var(--ink)]"
          >
            {ALLOWED_EMBEDDING_DIMENSIONS.map((d) => (
              <option key={d} value={d}>
                {d} dimensi
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={indexing || !enabled}
            onClick={() => void handleIndexCorpus(intelligenceConfig.embeddingDimension)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
          >
            {indexing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {indexMeta ? 'Reindex Korpus' : 'Indeks Korpus Sekarang'}
          </button>
        </div>
      </section>

      {/* Search Workspace */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-5">
        <div className="flex flex-wrap gap-2">
          {SEMANTIC_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setQuery(p.query);
                void handleSearch(p.query);
              }}
              className="px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSearch();
            }}
            placeholder="Tulis query semantik (Inggris atau Indonesia)..."
            className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-4 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <select
            aria-label="Mode pencarian"
            value={mode}
            onChange={(e) => setMode(e.target.value as typeof mode)}
            className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink)]"
          >
            <option value="hybrid">Hybrid (RRF)</option>
            <option value="semantic">Semantic (Cosine)</option>
            <option value="keyword">Keyword (Lexical)</option>
          </select>
          <select
            aria-label="Filter jenis sumber daya"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as ResourceKind | 'all')}
            className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink)]"
          >
            <option value="all">Semua Sumber Daya</option>
            <option value="passage">Passage</option>
            <option value="question">Question</option>
            <option value="chapter">Chapter</option>
            <option value="objective">Objective</option>
            <option value="skill">Skill</option>
            <option value="explanation">Explanation</option>
            <option value="error_category">Error Category</option>
          </select>
          <button
            type="button"
            disabled={searching}
            onClick={() => void handleSearch()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-50 whitespace-nowrap"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Cari
          </button>
        </div>

        <p className="text-[11px] text-[var(--ink-muted)]">
          Skor similaritas kosinus & RRF adalah <strong>sinyal pemeringkatan</strong>, bukan probabilitas kebenaran.
        </p>

        {searchError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/50 bg-rose-50/70 dark:bg-rose-950/25 p-4 text-xs text-[var(--ink)] flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{searchError}</span>
          </div>
        )}

        {results && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
              <span>
                Ditemukan {results.length} hasil ({mode})
              </span>
              {searchLatencyMs !== null && (
                <span className="font-mono-num">{searchLatencyMs} ms</span>
              )}
            </div>

            {results.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)] py-6 text-center">
                Tidak ada dokumen cocok untuk query dan filter ini.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg">
                {results.map((hit) => (
                  <div key={hit.record.id} className="p-4 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-num text-[var(--accent)] font-semibold">
                          #{hit.rank}
                        </span>
                        <span className="uppercase tracking-wide text-[10px] text-[var(--ink-muted)]">
                          {hit.record.kind}
                        </span>
                        <span className="font-semibold text-[var(--ink)] truncate">
                          {hit.record.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono-num text-[11px] text-[var(--ink-secondary)] shrink-0">
                        {hit.mode !== 'keyword' && (
                          <span>cos: {hit.similarityScore.toFixed(3)}</span>
                        )}
                        <span>kw: {hit.keywordScore.toFixed(2)}</span>
                        <span className="font-semibold text-[var(--ink)]">
                          rank: {hit.combinedScore.toFixed(4)}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
                      {hit.record.text}
                    </p>
                    <p className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                      id: {hit.record.id}
                      {hit.record.metadata.domainId ? ` · domain: ${hit.record.metadata.domainId}` : ''}
                      {hit.record.metadata.chapterId ? ` · chapter: ${hit.record.metadata.chapterId}` : ''}
                      {hit.record.metadata.cefrTarget ? ` · ${hit.record.metadata.cefrTarget}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
