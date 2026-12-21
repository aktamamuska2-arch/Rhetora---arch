import type { EmbeddingDimension, EmbeddingTaskFormat } from './types';

export const GEMINI_EMBEDDING_2_MODEL = 'gemini-embedding-2';
export const GEMINI_EMBEDDING_2_VERSION = '2026-04-ga-v1';
export const EMBEDDING_MAX_INPUT_TOKENS = 8_192;
export const ALLOWED_EMBEDDING_DIMENSIONS: readonly EmbeddingDimension[] = [768, 1536, 3072];

/**
 * Formats input text using Gemini Embedding 2 embedded task instructions
 * rather than deprecated task_type fields.
 */
export function formatEmbeddingInput(
  taskFormat: EmbeddingTaskFormat,
  text: string,
  title?: string
): string {
  const cleanText = text.trim();
  const cleanTitle = (title ?? '').trim();

  switch (taskFormat) {
    case 'search_query':
      return `task: search result | query: ${cleanText}`;
    case 'search_document':
      return cleanTitle
        ? `title: ${cleanTitle} | text: ${cleanText}`
        : `title: Rhetora Learning Resource | text: ${cleanText}`;
    case 'similarity':
      return `task: sentence similarity | query: ${cleanText}`;
    case 'classification':
      return `task: classification | query: ${cleanText}`;
  }
}

/**
 * Conservative token estimator (~3.6 chars per token for academic English/Indonesian).
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 3.6);
}

/**
 * Prevents silent >8,192-token truncation by flagging and trimming safely at a word boundary.
 */
export function guardEmbeddingLength(
  formattedText: string,
  maxTokens = EMBEDDING_MAX_INPUT_TOKENS
): { text: string; estimatedTokens: number; truncatedWarning: boolean } {
  const estimated = estimateTokens(formattedText);
  if (estimated <= maxTokens) {
    return { text: formattedText, estimatedTokens: estimated, truncatedWarning: false };
  }
  const safeChars = Math.floor(maxTokens * 3.4);
  const sliced = formattedText.slice(0, safeChars);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > safeChars * 0.8 ? sliced.slice(0, lastSpace) : sliced;
  return {
    text: trimmed,
    estimatedTokens: maxTokens,
    truncatedWarning: true,
  };
}

/**
 * Deterministic lightweight FNV-1a 32-bit hex hash for content change detection.
 */
export function computeContentHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function isAllowedDimension(dim: unknown): dim is EmbeddingDimension {
  return typeof dim === 'number' && ALLOWED_EMBEDDING_DIMENSIONS.includes(dim as EmbeddingDimension);
}

export function validateVectorValues(
  vector: unknown,
  expectedDim: number
): { valid: boolean; reason?: string } {
  if (!Array.isArray(vector)) {
    return { valid: false, reason: 'Embedding bukan array angka.' };
  }
  if (vector.length !== expectedDim) {
    return {
      valid: false,
      reason: `Dimensi vektor tidak cocok: diterima ${vector.length}, diharapkan ${expectedDim}.`,
    };
  }
  let sumSq = 0;
  for (let i = 0; i < vector.length; i++) {
    const v = vector[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      return { valid: false, reason: `Elemen vektor pada indeks ${i} tidak valid.` };
    }
    sumSq += v * v;
  }
  if (sumSq === 0) {
    return { valid: false, reason: 'Vektor bernilai nol seluruhnya.' };
  }
  return { valid: true };
}
