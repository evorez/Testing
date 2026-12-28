/**
 * Cloud cost honesty (V2 section 12 / EV-REQ-028.8).
 *
 *   1. "Free" only on evidence (explicit zero pricing both ways, or
 *      the documented `:free` ID). Unknown is never free.
 *   2. Estimates say so: tokens ~chars/4, paid cost is an upper
 *      bound at the request's token cap.
 *   3. Policy: Free-models-only blocks paid AND unknown; the daily
 *      limit blocks at/over today's priced estimate.
 *   4. The spend ledger counts unpriced requests without costing
 *      them at $0.
 *   5. Settings load tolerantly; `/models` pricing strings parse.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  costClass,
  estimateCostUsd,
  estimateTokens,
  evaluateSpendPolicy,
} from '../src/llama/cloud/pricing';
import { summarizeToday, type SpendRecord } from '../src/store/cloudSpend';
import { listModels } from '../src/llama/cloud/client';
import { loadSettings } from '../src/store/settings';

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
});

describe('costClass', () => {
  it('is free only on explicit zero pricing or a :free id', () => {
    expect(
      costClass({
        id: 'x',
        pricing: { promptPerToken: 0, completionPerToken: 0 },
      }),
    ).toBe('free');
    expect(costClass({ id: 'openai/gpt-5:free' })).toBe('free');
  });

  it('is paid when a price is published, unknown otherwise', () => {
    expect(
      costClass({ id: 'x', pricing: { promptPerToken: 0.000003 } }),
    ).toBe('paid');
    expect(costClass({ id: 'x' })).toBe('unknown');
    expect(costClass(undefined)).toBe('unknown');
  });
});

describe('estimates', () => {
  it('counts tokens at ~4 chars each, empty is zero', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('123456789')).toBe(3);
  });

  it('costs a paid send as an upper bound at the token cap', () => {
    const model = {
      id: 'x',
      pricing: { promptPerToken: 0.001, completionPerToken: 0.002 },
    };
    // 8 chars -> 2 prompt tokens; cap 100 completion tokens.
    expect(estimateCostUsd(model, '12345678', 100)).toBeCloseTo(
      2 * 0.001 + 100 * 0.002,
    );
  });

  it('returns 0 for a free model and null for unknown pricing', () => {
    expect(estimateCostUsd({ id: 'x:free' }, 'hello', 10)).toBe(0);
    expect(estimateCostUsd({ id: 'x' }, 'hello', 10)).toBeNull();
    expect(estimateCostUsd(undefined, 'hello', 10)).toBeNull();
  });
});

describe('evaluateSpendPolicy', () => {
  const paid = { id: 'x', pricing: { promptPerToken: 1 } };
  const free = { id: 'x:free' };

  it('free-models-only blocks paid and unknown, allows free', () => {
    expect(
      evaluateSpendPolicy({
        model: paid,
        freeModelsOnly: true,
        spentTodayUsd: 0,
        dailyLimitUsd: 0,
      }).allowed,
    ).toBe(false);
    const unknown = evaluateSpendPolicy({
      model: { id: 'x' },
      freeModelsOnly: true,
      spentTodayUsd: 0,
      dailyLimitUsd: 0,
    });
    expect(unknown.allowed).toBe(false);
    expect(unknown.reason).toContain('unknown');
    expect(
      evaluateSpendPolicy({
        model: free,
        freeModelsOnly: true,
        spentTodayUsd: 0,
        dailyLimitUsd: 0,
      }).allowed,
    ).toBe(true);
  });

  it('blocks at the daily limit, allows under it or with no limit', () => {
    expect(
      evaluateSpendPolicy({
        model: paid,
        freeModelsOnly: false,
        spentTodayUsd: 5,
        dailyLimitUsd: 5,
      }).allowed,
    ).toBe(false);
    expect(
      evaluateSpendPolicy({
        model: paid,
        freeModelsOnly: false,
        spentTodayUsd: 4.99,
        dailyLimitUsd: 5,
      }).allowed,
    ).toBe(true);
    expect(
      evaluateSpendPolicy({
        model: paid,
        freeModelsOnly: false,
        spentTodayUsd: 500,
        dailyLimitUsd: 0,
      }).allowed,
    ).toBe(true);
  });
});

describe('summarizeToday', () => {
  it('sums priced estimates and counts unpriced separately', () => {
    const now = new Date('2026-12-27T15:00:00').getTime();
    const rec = (
      atOffsetMs: number,
      estimatedUsd: number | null,
    ): SpendRecord => ({
      at: now + atOffsetMs,
      providerId: 'openrouter',
      modelId: 'x',
      promptTokens: 10,
      completionTokens: 5,
      estimatedUsd,
    });
    const summary = summarizeToday(
      [
        rec(-60_000, 0.5),
        rec(-30_000, null),
        rec(-20_000, 0.25),
        rec(-24 * 3600_000, 99), // yesterday — excluded
      ],
      now,
    );
    expect(summary.knownUsd).toBeCloseTo(0.75);
    expect(summary.unpricedRequests).toBe(1);
    expect(summary.requests).toBe(3);
  });
});

describe('settings guards', () => {
  it('defaults freeModelsOnly off and limit 0, tolerates corruption', async () => {
    store.set('phoneai.settings.v1', JSON.stringify({}));
    let s = await loadSettings();
    expect(s.freeModelsOnly).toBe(false);
    expect(s.dailyLimitUsd).toBe(0);

    store.set(
      'phoneai.settings.v1',
      JSON.stringify({ freeModelsOnly: true, dailyLimitUsd: 7 }),
    );
    s = await loadSettings();
    expect(s.freeModelsOnly).toBe(true);
    expect(s.dailyLimitUsd).toBe(7);

    store.set(
      'phoneai.settings.v1',
      JSON.stringify({ freeModelsOnly: 'yes', dailyLimitUsd: -50 }),
    );
    s = await loadSettings();
    expect(s.freeModelsOnly).toBe(false);
    expect(s.dailyLimitUsd).toBe(0);
  });
});

describe('listModels pricing', () => {
  it('parses published per-token prices, leaves absent pricing absent', async () => {
    (global.fetch as jest.Mock).mockImplementation(async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          data: [
            {
              id: 'free/one',
              pricing: { prompt: '0', completion: '0' },
            },
            {
              id: 'paid/one',
              pricing: { prompt: '0.000003', completion: '0.000015' },
            },
            { id: 'mystery/one' },
          ],
        }),
    }));

    const models = await listModels('openrouter', 'sk-test');
    expect(models[0].pricing).toEqual({
      promptPerToken: 0,
      completionPerToken: 0,
    });
    expect(models[1].pricing?.promptPerToken).toBeCloseTo(0.000003);
    expect(models[1].pricing?.completionPerToken).toBeCloseTo(0.000015);
    expect(models[2].pricing).toBeUndefined();
    expect(costClass(models[0])).toBe('free');
    expect(costClass(models[2])).toBe('unknown');
  });
});
