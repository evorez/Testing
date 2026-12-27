import * as fs from './fs';

/**
 * GGUF metadata reader.
 *
 * This is what makes Evorez Ai model-agnostic: instead of a hardcoded list of
 * "Llama this, Qwen that", we read the real metadata out of the file itself
 * and show the user the true name, architecture, parameter count and
 * quantisation. A model nobody has heard of, published yesterday, works
 * exactly like the ones we shipped in the catalog.
 *
 * We only materialise the handful of keys we care about and *skip* the rest
 * without decoding them. That matters: the tokenizer vocabulary is ~100k
 * strings and dominates the header, so decoding everything would mean
 * reading megabytes of text to display a model name.
 *
 * Layout (little-endian):
 *   magic "GGUF" | version | tensor_count | kv_count | kv pairs | tensor infos | pad | data
 *
 * v1 uses 32-bit counts/lengths, v2+ use 64-bit.
 */

const GGUF_MAGIC = 0x46554747; // "GGUF" read as LE u32

const enum GGUFType {
  UINT8 = 0,
  INT8 = 1,
  UINT16 = 2,
  INT16 = 3,
  UINT32 = 4,
  INT32 = 5,
  FLOAT32 = 6,
  BOOL = 7,
  STRING = 8,
  ARRAY = 9,
  UINT64 = 10,
  INT64 = 11,
  FLOAT64 = 12,
}

const FIXED_SIZES: Record<number, number> = {
  [GGUFType.UINT8]: 1,
  [GGUFType.INT8]: 1,
  [GGUFType.BOOL]: 1,
  [GGUFType.UINT16]: 2,
  [GGUFType.INT16]: 2,
  [GGUFType.UINT32]: 4,
  [GGUFType.INT32]: 4,
  [GGUFType.FLOAT32]: 4,
  [GGUFType.UINT64]: 8,
  [GGUFType.INT64]: 8,
  [GGUFType.FLOAT64]: 8,
};

const MAX_KV_COUNT = 8192;
const MAX_ARRAY_COUNT = 32 * 1024 * 1024;
const MAX_ARRAY_DEPTH = 4;
const MAX_KEY_LENGTH = 4096;
const MAX_STRING_LENGTH = 1024 * 1024;

/** llama.cpp's ggml_ftype enum → human-readable quantisation label. */
const FILE_TYPE_LABELS: Record<number, string> = {
  0: 'F32',
  1: 'F16',
  2: 'Q4_0',
  3: 'Q4_1',
  4: 'Q4_1_SOME_F16',
  7: 'Q8_0',
  8: 'Q5_0',
  9: 'Q5_1',
  10: 'Q2_K',
  11: 'Q3_K_S',
  12: 'Q3_K_M',
  13: 'Q3_K_L',
  14: 'Q4_K_S',
  15: 'Q4_K_M',
  16: 'Q5_K_S',
  17: 'Q5_K_M',
  18: 'Q6_K',
  19: 'IQ2_XXS',
  20: 'IQ2_XS',
  21: 'IQ3_XXS',
  22: 'IQ1_S',
  23: 'IQ4_NL',
  24: 'IQ3_S',
  25: 'IQ3_M',
  26: 'IQ2_S',
  27: 'IQ2_M',
  28: 'IQ4_XS',
  29: 'IQ1_M',
  30: 'BF16',
  31: 'Q4_0_4_4',
  32: 'Q4_0_4_8',
  33: 'Q4_0_8_8',
  34: 'TQ1_0',
  35: 'TQ2_0',
};

export type GgufMetadata = {
  /** `general.name` — the model's real name. */
  name?: string;
  /** `general.architecture` — e.g. "llama", "qwen3", "gemma3". */
  architecture?: string;
  /** `general.file_type` mapped to a label. */
  quant?: string;
  /** `general.parameter_count`. */
  parameterCount?: number;
  /** `general.size_label` — e.g. "3B". */
  sizeLabel?: string;
  /** `general.base_model` — upstream model this was derived from. */
  baseModel?: string;
  /** `general.finetune` */
  finetune?: string;
  /** True when the file carries a chat template (i.e. it's an instruct model). */
  hasChatTemplate: boolean;
  /**
   * True when the file is a LoRA adapter rather than a model.
   *
   * A GGUF adapter says so in `general.type`. It looks like a model on
   * disk and it is a perfectly good GGUF, but llama.cpp cannot load one
   * on its own — an adapter needs a base model to be applied to. Trying
   * anyway fails with a bare "Failed to load model", which says nothing
   * about why, so the app has to recognise the file and say it plainly.
   */
  isAdapter: boolean;
  /** GGUF container version. */
  version: number;
  /** True when the metadata suggests refusals were removed. */
  looksUncensored: boolean;
};

// ───────────────────────────── base64 ─────────────────────────────

const B64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Decode a base64 string to bytes.
 *
 * RNFS returns base64 with line breaks on iOS, so whitespace is stripped
 * first. Written by hand to avoid pulling in a dependency for ~30 lines.
 */
export function decodeBase64(input: string): Uint8Array {
  const clean = input.replace(/[^A-Za-z0-9+/]/g, '');
  const outputLength = Math.floor((clean.length * 3) / 4);
  const bytes = new Uint8Array(outputLength);

  let byteIndex = 0;
  let buffer = 0;
  let bits = 0;

  for (let i = 0; i < clean.length; i += 1) {
    const value = B64_CHARS.indexOf(clean[i]);
    if (value === -1) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[byteIndex] = (buffer >> bits) & 0xff;
      byteIndex += 1;
    }
  }

  return bytes.subarray(0, byteIndex);
}

/** UTF-8 decode. Hermes has no TextDecoder, so this is hand-rolled. */
export function decodeUtf8(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
      i += 1;
    } else if (b0 < 0xe0) {
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f));
      i += 2;
    } else if (b0 < 0xf0) {
      out += String.fromCharCode(
        ((b0 & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f),
      );
      i += 3;
    } else {
      const cp =
        ((b0 & 0x07) << 18) |
        ((bytes[i + 1] & 0x3f) << 12) |
        ((bytes[i + 2] & 0x3f) << 6) |
        (bytes[i + 3] & 0x3f);
      out += String.fromCodePoint(cp);
      i += 4;
    }
  }
  return out;
}

// ───────────────────────────── reader ─────────────────────────────

class ByteReader {
  private bytes: Uint8Array;
  private view: DataView;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get length(): number {
    return this.bytes.length;
  }

  u8(at: number): number {
    return this.view.getUint8(at);
  }

  u16(at: number): number {
    return this.view.getUint16(at, true);
  }

  u32(at: number): number {
    return this.view.getUint32(at, true);
  }

  i32(at: number): number {
    return this.view.getInt32(at, true);
  }

  u64(at: number): number {
    const lo = this.view.getUint32(at, true);
    const hi = this.view.getUint32(at + 4, true);
    const value = hi * 0x100000000 + lo;
    return value > Number.MAX_SAFE_INTEGER ? Number.MAX_SAFE_INTEGER : value;
  }

  f32(at: number): number {
    return this.view.getFloat32(at, true);
  }

  bytesAt(at: number, length: number): Uint8Array {
    return this.bytes.subarray(at, at + length);
  }

  stringAt(at: number, length: number): string {
    return decodeUtf8(this.bytesAt(at, length));
  }
}

/** Read the first `length` bytes of a file as a Uint8Array. */
async function readHead(path: string, length: number): Promise<Uint8Array> {
  const base64 = await fs.read(path, length, 0, 'base64');
  return decodeBase64(base64);
}

// ───────────────────────────── parser ─────────────────────────────

const WANTED_STRING_KEYS = [
  'general.name',
  'general.architecture',
  'general.size_label',
  'general.base_model',
  'general.finetune',
  'general.type',
];

const WANTED_NUMBER_KEYS = ['general.file_type', 'general.parameter_count'];

/**
 * Parse the metadata of a local GGUF file.
 * Returns null when the file isn't a GGUF (or is unreadable) rather than
 * throwing — callers treat "no metadata" as "unknown model".
 */
export async function readGgufMetadata(
  path: string,
): Promise<GgufMetadata | null> {
  try {
    const fileSize = Number((await fs.stat(path)).size);
    if (!fileSize || fileSize < 24) return null;

    // Metadata is at the front of the file. 4 MB covers every model we've
    // seen; grow if a header turns out to be bigger.
    let head = await readHead(path, Math.min(fileSize, 4 * 1024 * 1024));
    let metadata = tryParse(head);
    if (metadata === 'truncated' && head.length < fileSize) {
      head = await readHead(path, Math.min(fileSize, 24 * 1024 * 1024));
      metadata = tryParse(head);
    }
    if (metadata === 'truncated' || metadata === null) return null;
    return metadata;
  } catch {
    return null;
  }
}

type ParseOutcome = GgufMetadata | 'truncated' | null;

function tryParse(bytes: Uint8Array): ParseOutcome {
  const reader = new ByteReader(bytes);

  if (reader.length < 8) return 'truncated';
  if (reader.u32(0) !== GGUF_MAGIC) return null;

  const version = reader.u32(4);
  if (version < 1 || version > 3) return null;

  const readLen = (at: number): [number, number] =>
    version === 1 ? [reader.u32(at), at + 4] : [reader.u64(at), at + 8];

  let offset = 8;
  let tensorCount = 0;
  let kvCount = 0;
  [tensorCount, offset] = readLen(offset);
  [kvCount, offset] = readLen(offset);

  if (kvCount > MAX_KV_COUNT || tensorCount > 100000) return null;

  const strings: Record<string, string> = {};
  const numbers: Record<string, number> = {};
  let hasChatTemplate = false;

  const readNumber = (type: number, at: number): number => {
    switch (type) {
      case GGUFType.UINT8:
        return reader.u8(at);
      case GGUFType.INT8:
        return (reader.u8(at) << 24) >> 24;
      case GGUFType.BOOL:
        return reader.u8(at) ? 1 : 0;
      case GGUFType.UINT16:
        return reader.u16(at);
      case GGUFType.INT16:
        return (reader.u16(at) << 16) >> 16;
      case GGUFType.UINT32:
        return reader.u32(at);
      case GGUFType.INT32:
        return reader.i32(at);
      case GGUFType.FLOAT32:
        return reader.f32(at);
      case GGUFType.UINT64:
        return reader.u64(at);
      case GGUFType.INT64:
        return reader.u64(at);
      default:
        return 0;
    }
  };

  /** Skip a value without materialising it. */
  const skipValue = (type: number, at: number, depth: number): number => {
    const fixed = FIXED_SIZES[type];
    if (fixed !== undefined) return at + fixed;

    if (type === GGUFType.STRING) {
      const [strLen, next] = readLen(at);
      return next + strLen;
    }

    if (type === GGUFType.ARRAY) {
      if (depth >= MAX_ARRAY_DEPTH) throw new Error('array nesting too deep');
      const elemType = reader.u32(at);
      const [count, next] = readLen(at + 4);
      if (count > MAX_ARRAY_COUNT) throw new Error('array count too large');
      const elemFixed = FIXED_SIZES[elemType];
      if (elemFixed !== undefined) return next + count * elemFixed;
      let cursor = next;
      for (let i = 0; i < count; i += 1) {
        cursor = skipValue(elemType, cursor, depth + 1);
      }
      return cursor;
    }

    throw new Error(`unknown gguf value type ${type}`);
  };

  for (let i = 0; i < kvCount; i += 1) {
    if (offset + 8 > reader.length) return 'truncated';

    const [keyLen, afterLen] = readLen(offset);
    if (keyLen > MAX_KEY_LENGTH) return null;
    if (afterLen + keyLen + 4 > reader.length) return 'truncated';

    const key = reader.stringAt(afterLen, keyLen);
    const valueType = reader.u32(afterLen + keyLen);
    const valueAt = afterLen + keyLen + 4;

    if (valueType === GGUFType.STRING) {
      const [strLen, strAt] = readLen(valueAt);
      if (strLen > MAX_STRING_LENGTH) {
        offset = skipValue(valueType, valueAt, 0);
        continue;
      }
      if (strAt + strLen > reader.length) return 'truncated';
      if (key === 'tokenizer.chat_template') {
        hasChatTemplate = true;
      } else if (WANTED_STRING_KEYS.includes(key)) {
        strings[key] = reader.stringAt(strAt, strLen);
      }
      offset = strAt + strLen;
      continue;
    }

    if (valueType === GGUFType.ARRAY) {
      offset = skipValue(valueType, valueAt, 0);
      continue;
    }

    if (offset + 12 > reader.length && FIXED_SIZES[valueType] === 8) {
      return 'truncated';
    }

    if (WANTED_NUMBER_KEYS.includes(key)) {
      numbers[key] = readNumber(valueType, valueAt);
    }
    offset = skipValue(valueType, valueAt, 0);
  }

  const fileType = numbers['general.file_type'];
  const name = strings['general.name'];
  const baseModel = strings['general.base_model'];
  const finetune = strings['general.finetune'];

  const haystack = [name, baseModel, finetune, strings['general.size_label']]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const type = strings['general.type'];

  return {
    name,
    architecture: strings['general.architecture'],
    quant: fileType !== undefined ? FILE_TYPE_LABELS[fileType] : undefined,
    parameterCount: numbers['general.parameter_count'],
    sizeLabel: strings['general.size_label'],
    baseModel,
    finetune,
    hasChatTemplate,
    // `general.type` is "model" for an ordinary model and "adapter" for a
    // LoRA. Some adapters leave it out, so the name is checked too —
    // every LoRA file says so somewhere in it.
    isAdapter:
      type?.toLowerCase() === 'adapter' ||
      (!type && /lora|adapter/i.test(haystack)),
    version,
    looksUncensored:
      /abliterat|uncensor|heretic|decensor|unfiltered|nsfw|ardhen|eva|limerisk/i.test(
        haystack,
      ),
  };
}

// ───────────────────────────── helpers ─────────────────────────────

/** Human-readable parameter count, e.g. 3214048224 → "3.21B". */
export function formatParams(count?: number): string | undefined {
  if (!count || count <= 0) return undefined;
  if (count >= 1e9) return `${(count / 1e9).toFixed(2)}B`;
  if (count >= 1e6) return `${(count / 1e6).toFixed(0)}M`;
  return `${count}`;
}

/** Derive a display family from the GGUF architecture string. */
export function familyFromArchitecture(architecture?: string): string {
  if (!architecture) return 'Unknown';
  const arch = architecture.toLowerCase();
  if (arch.includes('qwen')) return 'Qwen';
  if (arch.includes('gemma')) return 'Gemma';
  if (arch.includes('llama')) return 'Llama';
  if (arch.includes('mistral')) return 'Mistral';
  if (arch.includes('mixtral')) return 'Mixtral';
  if (arch.includes('phi')) return 'Phi';
  if (arch.includes('smol')) return 'SmolLM';
  if (arch.includes('granite')) return 'Granite';
  if (arch.includes('deepseek')) return 'DeepSeek';
  if (arch.includes('glm')) return 'GLM';
  if (arch.includes('minicpm')) return 'MiniCPM';
  if (arch.includes('lfm')) return 'LFM';
  if (arch.includes('olmo')) return 'OLMo';
  if (arch.includes('exaone')) return 'EXAONE';
  if (arch.includes('tinyllama')) return 'TinyLlama';
  if (arch.includes('starcoder')) return 'StarCoder';
  if (arch.includes('danube')) return 'Danube';
  return architecture.charAt(0).toUpperCase() + architecture.slice(1);
}
