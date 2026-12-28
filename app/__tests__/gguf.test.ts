/**
 * GGUF metadata reader tests.
 *
 * The parser is what makes Evorez Ai model-agnostic, so it has to be right
 * about the container format. These tests build real GGUF headers byte by
 * byte and parse them back.
 */

import {
  decodeBase64,
  decodeUtf8,
  familyFromArchitecture,
  formatParams,
  readGgufMetadata,
} from '../src/llama/gguf';

const GGUF_MAGIC = 0x46554747; // "GGUF" little-endian

// GGUF value types
const T_UINT32 = 4;
const T_STRING = 8;
const T_ARRAY = 9;
const T_UINT64 = 10;

class ByteWriter {
  private chunks: number[] = [];

  u32(value: number) {
    this.chunks.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff);
    return this;
  }

  u64(value: number) {
    const lo = value >>> 0;
    const hi = Math.floor(value / 0x100000000) >>> 0;
    this.chunks.push(lo & 0xff, (lo >>> 8) & 0xff, (lo >>> 16) & 0xff, (lo >>> 24) & 0xff);
    this.chunks.push(hi & 0xff, (hi >>> 8) & 0xff, (hi >>> 16) & 0xff, (hi >>> 24) & 0xff);
    return this;
  }

  str(value: string) {
    const bytes = Array.from(utf8(value));
    this.u64(bytes.length);
    this.chunks.push(...bytes);
    return this;
  }

  bytes(): Uint8Array {
    return new Uint8Array(this.chunks);
  }
}

/** Build a minimal but valid GGUF v3 header. */
function buildGguf(
  kv: Array<
    | { key: string; type: number; value: number }
    | { key: string; type: number; value: string }
    | { key: string; type: number; arrayType: number; values: string[] }
  >,
): Uint8Array {
  const w = new ByteWriter();
  w.u32(GGUF_MAGIC);
  w.u32(3); // version
  w.u64(0); // tensor count
  w.u64(kv.length);

  kv.forEach(entry => {
    w.str(entry.key);
    w.u32(entry.type);
    if (entry.type === T_STRING) {
      w.str((entry as any).value);
    } else if (entry.type === T_ARRAY) {
      const arr = entry as any;
      w.u32(arr.arrayType);
      w.u64(arr.values.length);
      arr.values.forEach((v: string) => w.str(v));
    } else {
      if (entry.type === T_UINT64) w.u64((entry as any).value);
      else w.u32((entry as any).value);
    }
  });

  return w.bytes();
}

const B64 =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64-encode bytes the same way RNFS would return them (no Node APIs). */
function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)];
    out += b1 === undefined ? '=' : B64[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)];
    out += b2 === undefined ? '=' : B64[b2 & 63];
  }
  return out;
}

/** UTF-8 encode without relying on TextEncoder (not available in RN/Hermes). */
function utf8(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.codePointAt(i)!;
    if (code > 0xffff) i += 1;
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      out.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(out);
}

describe('base64 decoding', () => {
  it('decodes a known string', () => {
    expect(decodeBase64(toBase64(utf8('hello')))).toEqual(
      utf8('hello'),
    );
  });

  it('tolerates whitespace and line breaks (iOS returns those)', () => {
    const encoded = toBase64(utf8('hello world'));
    const wrapped = encoded.replace(/(.{8})/g, '$1\n');
    expect(decodeUtf8(decodeBase64(wrapped))).toBe('hello world');
  });

  it('decodes binary data including zero bytes', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(Array.from(decodeBase64(toBase64(bytes)))).toEqual(Array.from(bytes));
  });
});

describe('utf-8 decoding', () => {
  it('handles multi-byte characters', () => {
    const text = 'café — 日本語 🚀';
    expect(decodeUtf8(utf8(text))).toBe(text);
  });
});

describe('GGUF metadata parsing', () => {
  it('reads name, architecture, quant and parameter count', async () => {
    const header = buildGguf([
      { key: 'general.architecture', type: T_STRING, value: 'qwen3' },
      { key: 'general.name', type: T_STRING, value: 'Qwen3 1.7B Abliterated' },
      { key: 'general.file_type', type: T_UINT32, value: 15 }, // Q4_K_M
      { key: 'general.parameter_count', type: T_UINT64, value: 1728215296 },
      { key: 'general.size_label', type: T_STRING, value: '1.7B' },
    ]);

    // Mock the filesystem read to return our synthetic header.
    const rnfs = require('@dr.pogodin/react-native-fs');
    rnfs.read.mockResolvedValue(toBase64(header));
    rnfs.stat.mockResolvedValue({ size: header.length });

    const meta = await readGgufMetadata('/tmp/model.gguf');

    expect(meta).not.toBeNull();
    expect(meta!.name).toBe('Qwen3 1.7B Abliterated');
    expect(meta!.architecture).toBe('qwen3');
    expect(meta!.quant).toBe('Q4_K_M');
    expect(meta!.parameterCount).toBe(1728215296);
    expect(meta!.sizeLabel).toBe('1.7B');
    expect(meta!.version).toBe(3);
  });

  it('recognises a LoRA adapter, which cannot be loaded on its own', async () => {
    // A GGUF adapter says so in general.type. It is a real GGUF file,
    // and llama.cpp refuses to load it — so the app has to know what it
    // is looking at before it offers a Load button.
    const header = buildGguf([
      { key: 'general.architecture', type: T_STRING, value: 'llama' },
      { key: 'general.name', type: T_STRING, value: 'Muse Glimmer 1.5 30B' },
      { key: 'general.type', type: T_STRING, value: 'adapter' },
      { key: 'general.finetune', type: T_STRING, value: 'LoRA' },
    ]);

    const rnfs = require('@dr.pogodin/react-native-fs');
    rnfs.read.mockResolvedValue(toBase64(header));
    rnfs.stat.mockResolvedValue({ size: header.length });

    const meta = await readGgufMetadata('/tmp/adapter.gguf');

    expect(meta!.isAdapter).toBe(true);
  });

  it('treats an ordinary model as a model', async () => {
    const header = buildGguf([
      { key: 'general.architecture', type: T_STRING, value: 'qwen3' },
      { key: 'general.name', type: T_STRING, value: 'Qwen3 8B' },
      { key: 'general.type', type: T_STRING, value: 'model' },
    ]);

    const rnfs = require('@dr.pogodin/react-native-fs');
    rnfs.read.mockResolvedValue(toBase64(header));
    rnfs.stat.mockResolvedValue({ size: header.length });

    const meta = await readGgufMetadata('/tmp/model.gguf');

    expect(meta!.isAdapter).toBe(false);
  });

  it('detects a chat template', async () => {
    const header = buildGguf([
      { key: 'general.architecture', type: T_STRING, value: 'llama' },
      { key: 'tokenizer.chat_template', type: T_STRING, value: '{{ bos_token }}' },
    ]);

    const rnfs = require('@dr.pogodin/react-native-fs');
    rnfs.read.mockResolvedValue(toBase64(header));
    rnfs.stat.mockResolvedValue({ size: header.length });

    const meta = await readGgufMetadata('/tmp/model.gguf');
    expect(meta!.hasChatTemplate).toBe(true);
  });

  it('skips a huge tokenizer vocabulary without decoding it', async () => {
    const vocab = Array.from({ length: 5000 }, (_, i) => `token_${i}`);
    const header = buildGguf([
      { key: 'general.architecture', type: T_STRING, value: 'llama' },
      { key: 'general.name', type: T_STRING, value: 'Test' },
      {
        key: 'tokenizer.ggml.tokens',
        type: T_ARRAY,
        arrayType: T_STRING,
        values: vocab,
      },
      { key: 'general.file_type', type: T_UINT32, value: 15 },
    ]);

    const rnfs = require('@dr.pogodin/react-native-fs');
    rnfs.read.mockResolvedValue(toBase64(header));
    rnfs.stat.mockResolvedValue({ size: header.length });

    const meta = await readGgufMetadata('/tmp/model.gguf');
    expect(meta!.name).toBe('Test');
    expect(meta!.quant).toBe('Q4_K_M');
  });

  it('flags abliterated models by name', async () => {
    const header = buildGguf([
      { key: 'general.architecture', type: T_STRING, value: 'llama' },
      { key: 'general.name', type: T_STRING, value: 'Llama 3.2 1B Abliterated' },
    ]);

    const rnfs = require('@dr.pogodin/react-native-fs');
    rnfs.read.mockResolvedValue(toBase64(header));
    rnfs.stat.mockResolvedValue({ size: header.length });

    const meta = await readGgufMetadata('/tmp/model.gguf');
    expect(meta!.looksUncensored).toBe(true);
  });

  it('returns null for a file that is not a GGUF', async () => {
    const rnfs = require('@dr.pogodin/react-native-fs');
    rnfs.read.mockResolvedValue(toBase64(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])));
    rnfs.stat.mockResolvedValue({ size: 8 });

    expect(await readGgufMetadata('/tmp/not-a-model.bin')).toBeNull();
  });
});

describe('helpers', () => {
  it('formats parameter counts', () => {
    expect(formatParams(3214048224)).toBe('3.21B');
    expect(formatParams(1728215296)).toBe('1.73B');
    expect(formatParams(350000000)).toBe('350M');
    expect(formatParams(undefined)).toBeUndefined();
  });

  it('derives a display family from the architecture', () => {
    expect(familyFromArchitecture('qwen3')).toBe('Qwen');
    expect(familyFromArchitecture('gemma3')).toBe('Gemma');
    expect(familyFromArchitecture('llama')).toBe('Llama');
    expect(familyFromArchitecture('smollm2')).toBe('SmolLM');
    expect(familyFromArchitecture('lfm2')).toBe('LFM');
    expect(familyFromArchitecture(undefined)).toBe('Unknown');
  });
});
