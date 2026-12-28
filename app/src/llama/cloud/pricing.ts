/**
 * Cloud cost honesty (V2 section 12 / EV-REQ-028.8).
 *
 * Providers publish pricing inconsistently: some list per-token
 * prices in `/models`, most do not. The rules here are strict:
 *
 *   - "Free" is said only on evidence: an explicit zero price for
 *     both directions, or the provider's documented `:free` ID
 *     convention. Unknown is never shown as free.
 *   - Token counts are estimates (chars/4) and are labelled as such
 *     everywhere they surface. There is no usage plumbing from
 *     providers on this stack, so spend is an estimate ledger, not
 *     a bill.
 *   - The daily limit counts only priced estimates; unpriced
 *     requests are counted separately and never silently treated
 *     as $0.
 */

export type PricedModel = {
  id: string;
  pricing?: { promptPerToken?: number; completionPerToken?: number };
};

export type CostClass = 'free' | 'paid' | 'unknown';

export function costClass(model: PricedModel | undefined): CostClass {
  if (!model) return 'unknown';
  const { promptPerToken, completionPerToken } = model.pricing ?? {};
  if (promptPerToken === 0 && completionPerToken === 0) return 'free';
  if (model.id.endsWith(':free')) return 'free';
  if (
    typeof promptPerToken === 'number' ||
    typeof completionPerToken === 'number'
  ) {
    return 'paid';
  }
  return 'unknown';
}

/** Rough token estimate: ~4 chars/token. Labelled wherever shown. */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * Estimated USD cost, or null when the price is unknown. Completion
 * is sized by `completionTokenCap` (the request's max tokens), so a
 * paid estimate is an upper bound for the send, said out loud.
 */
export function estimateCostUsd(
  model: PricedModel | undefined,
  promptText: string,
  completionTokenCap: number,
): number | null {
  if (!model) return null;
  if (costClass(model) === 'free') return 0;
  const { promptPerToken, completionPerToken } = model.pricing ?? {};
  if (
    typeof promptPerToken !== 'number' &&
    typeof completionPerToken !== 'number'
  ) {
    return null;
  }
  return (
    estimateTokens(promptText) * (promptPerToken ?? 0) +
    completionTokenCap * (completionPerToken ?? 0)
  );
}

export type SpendPolicy = {
  allowed: boolean;
  /** Plain-language reason when blocked. */
  reason?: string;
  class: CostClass;
};

export function evaluateSpendPolicy(args: {
  model: PricedModel | undefined;
  freeModelsOnly: boolean;
  /** Sum of today's priced estimates, USD. */
  spentTodayUsd: number;
  /** 0 = no limit. */
  dailyLimitUsd: number;
}): SpendPolicy {
  const cls = costClass(args.model);
  if (args.freeModelsOnly && cls !== 'free') {
    return {
      allowed: false,
      class: cls,
      reason:
        cls === 'paid'
          ? 'Free models only is on, and this model is paid. Pick a free model or turn the setting off.'
          : 'Free models only is on, and this model’s price is unknown — unknown is never treated as free. Pick a model listed as free or turn the setting off.',
    };
  }
  if (
    args.dailyLimitUsd > 0 &&
    args.spentTodayUsd >= args.dailyLimitUsd
  ) {
    return {
      allowed: false,
      class: cls,
      reason: `Today’s estimated cloud spend ($${args.spentTodayUsd.toFixed(
        2,
      )}) has reached your $${args.dailyLimitUsd.toFixed(
        2,
      )} daily limit. Raise it in Settings → Cloud spending.`,
    };
  }
  return { allowed: true, class: cls };
}

export function formatUsd(usd: number): string {
  if (usd < 0.01) return '<$0.01';
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}
