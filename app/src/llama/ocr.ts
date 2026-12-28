/**
 * On-device OCR facade (V2 section 20 / EV-REQ-036.6).
 *
 * Reads printed text from an image file with ML Kit's bundled
 * model — offline, and deliberately distinct from multimodal
 * vision: OCR returns the text that is in the picture; it does
 * not describe or reason about it. When the native module is
 * absent the error says so plainly.
 */

import { NativeModules } from 'react-native';

type OcrNative = {
  recognize(path: string): Promise<string>;
};

function native(): OcrNative | undefined {
  return (NativeModules as Record<string, unknown> | undefined)?.[
    'EvorezOcr'
  ] as OcrNative | undefined;
}

export function ocrAvailable(): boolean {
  return !!native()?.recognize;
}

/** Extract printed text from an image file (path or file:// URI). */
export async function ocrImageText(path: string): Promise<string> {
  const mod = native();
  if (!mod) {
    throw new Error(
      'On-device OCR is not available in this build. Attaching the image for a vision model still works where supported.',
    );
  }
  const text = await mod.recognize(path);
  return text ?? '';
}
