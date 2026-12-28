/**
 * Meaning-based document retrieval (V2 section 19 / EV-REQ-035.3
 * upgrade from keyword-only).
 *
 * llama.rn exposes `ctx.embedding(text)`. Embeddings are computed
 * by the currently loaded LOCAL model, chunk text only, and stored
 * with the document (rounded to 4 decimal places to keep the
 * phone-sized library phone-sized). They are only comparable
 * within the model that produced them — switching models
 * re-indexes. Any failure (no model loaded, cloud model, native
 * error) falls back to the labelled keyword search; retrieval
 * never silently pretends to be meaning-based.
 */

import type { StoredDocument } from '../store/documents';

/** Most chunks indexed per document; the rest stay keyword-only. */
export const MAX_EMBEDDED_CHUNKS = 200;

type EmbeddingContext = {
  embedding: (text: string) => Promise<{ embedding: number[] }>;
};

function roundVec(vec: number[]): number[] {
  return vec.map(v => Math.round(v * 10000) / 10000);
}

/** Embed texts one by one (the native call is not batch-friendly). */
export async function embedTexts(
  ctx: EmbeddingContext,
  texts: string[],
): Promise<number[][] | null> {
  const out: number[][] = [];
  for (const text of texts) {
    try {
      const res = await ctx.embedding(text);
      if (!res?.embedding?.length) return null;
      out.push(roundVec(res.embedding));
    } catch {
      return null;
    }
  }
  return out;
}

/**
 * Return the document with fresh embeddings for `modelId`, the
 * same object when already current, or null when embedding is not
 * possible right now (caller keeps keyword retrieval).
 */
export async function buildDocumentEmbeddings(
  ctx: EmbeddingContext | null,
  doc: StoredDocument,
  modelId: string,
): Promise<StoredDocument | null> {
  if (!ctx) return null;
  if (
    doc.embeddingModelId === modelId &&
    Array.isArray(doc.embeddings) &&
    doc.embeddings.length > 0
  ) {
    return doc;
  }
  const target = doc.chunks.slice(0, MAX_EMBEDDED_CHUNKS);
  const vectors = await embedTexts(
    ctx,
    target.map(c => c.text),
  );
  if (!vectors) return null;
  return { ...doc, embeddings: vectors, embeddingModelId: modelId };
}

/** Embed one query string; null when unavailable. */
export async function embedQuery(
  ctx: EmbeddingContext | null,
  query: string,
): Promise<number[] | null> {
  if (!ctx || !query.trim()) return null;
  const vectors = await embedTexts(ctx, [query]);
  return vectors?.[0] ?? null;
}
