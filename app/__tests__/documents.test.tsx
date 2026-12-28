/**
 * Documents / knowledge (V2 section 19 / EV-REQ-035).
 *
 *   1. Ingestion: text chunked with ranges+overlap, HTML stripped,
 *      PDF/DOCX refused with reasons, oversize refused (never a
 *      silent partial), empty refused.
 *   2. Keyword retrieval: whole-word scoring, stopwords ignored,
 *      honest short lists; block labels its source + ranges.
 *   3. Library: capped, delete removes chunks with the document,
 *      deleting the active document clears the setting.
 *   4. Settings UI: Ask toggle, passage quote lands in context,
 *      document jump notice names the library.
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  chunkText,
  ingestDocument,
  retrievalBlock,
  searchChunks,
  stripHtml,
} from '../src/llama/docIngest';
import { quoteJumpNotice } from '../src/agent/quotes';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';
import type { StoredDocument } from '../src/store/documents';

const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
});

describe('ingestion', () => {
  it('chunks long text with ranges and overlap, covering all of it', () => {
    const text = Array.from({ length: 400 }, (_, i) => `Sentence ${i} about hills.`).join(' ');
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks[0].startChar).toBe(0);
    expect(chunks[chunks.length - 1].endChar).toBe(text.length);
    for (let i = 1; i < chunks.length; i += 1) {
      expect(chunks[i].startChar).toBeLessThan(chunks[i - 1].endChar);
    }
    expect(chunks.every(c => c.index >= 0 && c.text.length > 0)).toBe(true);
  });

  it('strips HTML to readable text', () => {
    expect(stripHtml('<p>Hello <b>world</b></p><script>x()</script>')).toBe(
      'Hello world',
    );
  });

  it('refuses PDF/DOCX/oversize/empty with reasons, never partially', () => {
    expect(ingestDocument('report.pdf', '%PDF-1.7 blah').ok).toBe(false);
    const pdf = ingestDocument('report.pdf', '%PDF-1.7 blah');
    if (!pdf.ok) expect(pdf.reason).toContain('PDF text extraction is not in this build');
    expect(ingestDocument('notes.docx', 'x').ok).toBe(false);
    expect(ingestDocument('big.txt', 'x'.repeat(2_000_001)).ok).toBe(false);
    expect(ingestDocument('empty.txt', '   ').ok).toBe(false);
    const ok = ingestDocument('notes.md', '# Title\n\nSome readable text here.');
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.chunks).toHaveLength(1);
  });
});

describe('keyword retrieval', () => {
  const chunks = chunkText(
    'Cats sleep in sunny spots. Dogs bark at mail carriers. ' +
      'Cats also hunt mice at night. Quantum fields are strange.',
  );

  it('ranks whole-word matches and honours the limit', () => {
    const hits = searchChunks(chunks, 'cats night', 3);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].text.toLowerCase()).toContain('cats');
    expect(searchChunks(chunks, 'the and for', 3)).toEqual([]);
    expect(searchChunks(chunks, 'zebra', 3)).toEqual([]);
  });

  it('labels the block with document name and character ranges', () => {
    const hits = searchChunks(chunks, 'quantum', 2);
    const block = retrievalBlock('Physics.md', hits);
    expect(block).toContain('Physics.md');
    expect(block).toContain('characters');
    expect(retrievalBlock('Physics.md', [])).toBeNull();
  });
});

const DOC: StoredDocument = {
  id: 'doc1',
  name: 'Trip.md',
  createdAt: 1,
  textLength: 60,
  chunks: [
    {
      index: 0,
      text: 'The Kashmir trip needs warm layers for Srinagar evenings.',
      startChar: 0,
      endChar: 58,
    },
  ],
};

describe('the Settings knowledge UI', () => {
  it('asks, searches, quotes a passage, and deletes cleanly', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const ReactTestRenderer = require('react-test-renderer');
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="light" material="solid">
          <SettingsScreen />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => api.current?.ready === true);

    await ReactTestRenderer.act(async () => {
      api.current!.addDocumentAction(DOC);
    });
    await flush();
    expect(collectText(tree.toJSON()).join(' ')).toContain('Trip.md');

    await press(findByLabel(tree.toJSON(), 'Ask Trip.md'));
    await flush();
    expect(api.current!.settings.activeDocumentId).toBe('doc1');

    const search = findByLabel(tree.toJSON(), 'Search the active document');
    expect(search).toBeTruthy();
    search!.props.onChangeText('Srinagar evenings');
    await flush();
    expect(collectText(tree.toJSON()).join(' ')).toContain('Passage 1');

    await press(
      findByLabel(tree.toJSON(), 'Quote passage 1 from Trip.md'),
    );
    await flush();
    expect(api.current!.pendingQuote?.excerpt).toContain('Srinagar evenings');
    expect(api.current!.pendingQuote?.sourceConversationId).toBe(
      'document:doc1',
    );
    expect(api.current!.pendingQuote?.authorLabel).toBe('Trip.md');

    await press(findByLabel(tree.toJSON(), 'Delete Trip.md'));
    await flush();
    expect(api.current!.documents).toHaveLength(0);
    expect(api.current!.activeDocument).toBeNull();
    expect(api.current!.settings.activeDocumentId).toBeNull();
  });
});

describe('document quote notice', () => {
  it('names the library instead of a missing chat message', () => {
    const notice = quoteJumpNotice(
      {
        sourceMessageId: 'doc:doc1:0',
        sourceRole: 'assistant',
        authorLabel: 'Trip.md',
        excerpt: 'warm layers for Srinagar',
        kind: 'message',
        sourceConversationId: 'document:doc1',
      },
      'conv-a',
    );
    expect(notice).toContain('document library');
    expect(notice).toContain('warm layers');
  });
});

describe('meaning retrieval (035.3 embeddings)', () => {
  const {
    cosineSimilarity,
    rankChunksByEmbedding,
  } = require('../src/llama/docIngest');
  const {
    buildDocumentEmbeddings,
    embedTexts,
  } = require('../src/llama/embeddings');
  const { withDocumentEmbeddings } = require('../src/store/documents');

  const chunks = chunkText(
    'Cats sleep in sunny spots all day. ' +
      'Stock markets fell sharply today. ' +
      'The monsoon brought heavy rain to Kerala.',
  );
  // Hand-made vectors standing in for model embeddings:
  // chunk0 ~ cats, chunk1 ~ finance, chunk2 ~ weather.
  const vecs = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];

  it('cosine ranks the matching chunk first', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    const hits = rankChunksByEmbedding(chunks, vecs, [0.9, 0.1, 0]);
    expect(hits[0].text).toContain('Cats');
    expect(rankChunksByEmbedding(chunks, vecs, [0, 0, 0])).toEqual([]);
    expect(
      rankChunksByEmbedding(chunks, vecs.slice(0, 1), [0, 1, 0]),
    ).toEqual([]);
  });

  it('labels the block by meaning when embeddings rank', () => {
    const hits = rankChunksByEmbedding(chunks, vecs, [1, 0, 0]);
    expect(retrievalBlock('Notes.txt', hits)).toContain('keyword-matched');
    expect(
      retrievalBlock('Notes.txt', hits, { viaEmbeddings: true }),
    ).toContain('matched by meaning (embeddings)');
  });

  it('builds and stores vectors per model, honestly null without one', async () => {
    const doc: StoredDocument = {
      id: 'd1',
      name: 'Notes.txt',
      createdAt: 1,
      textLength: 10,
      chunks,
    };
    expect(await buildDocumentEmbeddings(null, doc, 'm1')).toBeNull();

    const asked: string[] = [];
    const ctx = {
      embedding: async (t: string) => {
        asked.push(t);
        return { embedding: [1, asked.length, 0] };
      },
    };
    const updated = await buildDocumentEmbeddings(ctx, doc, 'm1');
    expect(updated?.embeddingModelId).toBe('m1');
    expect(updated?.embeddings).toHaveLength(chunks.length);
    // Rounded to 4dp for storage.
    expect(updated!.embeddings![0][1]).toBe(1);

    // Same model again → same object, no re-embedding.
    const before = asked.length;
    expect(await buildDocumentEmbeddings(ctx, updated!, 'm1')).toBe(updated);
    expect(asked.length).toBe(before);

    // A failing engine → null (keyword fallback stays).
    const bad = {
      embedding: async () => {
        throw new Error('native down');
      },
    };
    expect(await buildDocumentEmbeddings(bad, doc, 'm1')).toBeNull();

    const stored = withDocumentEmbeddings([doc], 'd1', vecs, 'm1');
    expect(stored[0].embeddings).toEqual(vecs);
    expect(stored[0].embeddingModelId).toBe('m1');
    expect(withDocumentEmbeddings([doc], 'nope', vecs, 'm1')[0]).toBe(doc);

    expect(embedTexts).toBeTruthy();
  });
});
