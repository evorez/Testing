import type { ModelEntry } from '../types';
import { fitEstimate } from './fit';

/**
 * A starter is a review suggestion, never a download instruction.
 *
 * The offer is deliberately conservative: it only considers a small
 * local model when both the file size and the planning memory estimate
 * are known to fit. Size, licence and cost are shown before the person
 * chooses to open Model Hub; selecting this offer never starts a
 * transfer or loads a model.
 */
export type StarterOffer = {
  model: ModelEntry;
  fitLabel: string;
  costLabel: string;
  consentLabel: string;
};

export const STARTER_PROMPTS = [
  'Explain photosynthesis to a beginner.',
  'Help me plan a calm weekend in Jammu.',
  'Write a short, friendly welcome message.',
] as const;

export function starterOfferFor(
  models: ModelEntry[],
  usableRamBytes?: number,
  contextSize = 2048,
): StarterOffer | null {
  const candidates = models
    .filter(model => !model.cloud && !model.localPath && model.file)
    .filter(model => (model.sizeBytes ?? 0) > 0)
    .filter(model => (model.sizeBytes ?? 0) <= 2 * 1024 ** 3)
    .sort((a, b) => (a.featuredRank ?? 999) - (b.featuredRank ?? 999));

  for (const model of candidates) {
    const estimate = fitEstimate(model.sizeBytes, usableRamBytes, {
      contextSize,
    });
    if (estimate.level === 'comfortable' || estimate.level === 'ok') {
      return {
        model,
        fitLabel: estimate.label,
        // A local GGUF has no API token charge. The transfer itself may
        // use data; that is disclosed by the download policy, not hidden.
        costLabel: 'Local inference · no API cost',
        consentLabel:
          'Nothing downloads automatically. Review size, licence and Download in Model Hub.',
      };
    }
  }
  return null;
}
