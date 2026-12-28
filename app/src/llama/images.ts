/**
 * Image attachments (V2 section 20 / EV-REQ-036.6, 036.7).
 *
 * Capability honesty is the core rule here:
 *   - A cloud model receives the image only when it is known to
 *     accept one. Unknown means refused — never "send and hope".
 *   - A local model refuses images in this build even when it is a
 *     vision model with its mmproj projector downloaded: the
 *     projector is not loaded into the session yet (036.7), and
 *     pretending to see an image we never showed the model to
 *     would be a fabricated answer.
 *   - The image data itself never enters the stored transcript;
 *     only its name is kept with the message.
 */

import type { ModelEntry } from '../types';

/** Hard cap on one attachment; providers reject larger payloads. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export type AttachedImage = {
  name: string;
  /** `data:<mime>;base64,…` ready for the wire (cloud). */
  dataUrl: string;
  /** On-device file path for local vision (`media_paths`). */
  path?: string;
  sizeBytes: number;
};

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
};

/** Heuristic vision-capability guess for a cloud model id. */
export function cloudModelLooksVision(modelId: string): boolean {
  const id = modelId.toLowerCase();
  return /vision|llava|pixtral|internvl|molmo|cogvlm|gpt-4o|gpt-4\.1|gpt-5|claude|gemini|(^|[-_./])vl($|[-_./\d])|-vl-|qwen.*vl/.test(
    id,
  );
}

/**
 * Why this model cannot take an image, or null when it can.
 * Refusals are written for the chat surface, plainly.
 */
export function imageRefusalFor(
  model: ModelEntry,
  opts?: { visionReady?: boolean },
): string | null {
  if (model.cloud) {
    if (!cloudModelLooksVision(model.cloud.modelId)) {
      return (
        `"${model.name}" does not appear to accept images. Pick a ` +
        'vision-capable cloud model, or remove the attachment.'
      );
    }
    return null;
  }
  if (model.vision) {
    if (opts?.visionReady) return null;
    return (
      `"${model.name}" is a vision model, but its image projector ` +
      '(mmproj) is not loaded — it may be missing from this device, ' +
      'or this model/architecture combo is not supported here. ' +
      'Re-download the model to fetch the projector with it, or use ' +
      'a vision-capable cloud model instead.'
    );
  }
  return (
    `"${model.name}" cannot read images. Pick a vision-capable cloud ` +
    'model to send one.'
  );
}

/** Build the wire-ready attachment, or a plain refusal reason. */
export function toAttachedImage(args: {
  fileName?: string;
  base64?: string;
  sizeBytes?: number;
  /** Source uri (image-picker asset.uri); stored as a plain path. */
  uri?: string;
}): AttachedImage | { error: string } {
  const name = args.fileName?.trim() || 'image';
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const mime = MIME_BY_EXT[ext];
  if (!mime) {
    return {
      error:
        `"${name}" is not a supported image type. Use JPG, PNG, ` +
        'WebP, GIF or HEIC.',
    };
  }
  if (!args.base64) {
    return { error: 'That image came back empty — try another one.' };
  }
  const approxBytes = args.sizeBytes ?? Math.floor(args.base64.length * 0.75);
  if (approxBytes > MAX_IMAGE_BYTES) {
    return {
      error:
        `"${name}" is ${(approxBytes / 1024 / 1024).toFixed(1)} MB — too ` +
        `large to attach (limit ${(MAX_IMAGE_BYTES / 1024 / 1024).toFixed(0)} MB).`,
    };
  }
  const path = args.uri
    ? decodeURIComponent(args.uri.replace(/^file:\/\//, ''))
    : undefined;
  return {
    name,
    dataUrl: `data:${mime};base64,${args.base64}`,
    ...(path ? { path } : {}),
    sizeBytes: approxBytes,
  };
}
