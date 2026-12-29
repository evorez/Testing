/**
 * Model Doctor (V2 section 09 / EV-REQ-025.7).
 *
 *   1. Pure diagnosis: missing file, wrong size, no checksum,
 *      oversized-for-RAM (with the lower-context offer only when
 *      context is actually large), load failure, missing cloud
 *      key, nothing downloaded — each an actionable finding.
 *   2. A clean device reports healthy, with the honest caveat
 *      that checks cannot prove a model will load.
 *   3. Settings UI: Run checks surfaces findings and wires the
 *      recovery action.
 */

import React from 'react';
import { diagnose, type DoctorCandidate } from '../src/llama/doctor';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';
import {
  collectText,
  findByLabel,
  press,
  render,
  waitFor,
} from '../test-utils/render';
import type { ModelEntry } from '../src/types';

function entry(extra: Partial<ModelEntry> = {}): ModelEntry {
  return {
    id: 'm1',
    name: 'Qwen3 4B',
    repo: 'org/repo',
    file: 'qwen.gguf',
    params: '4B',
    quant: 'Q4_K_M',
    family: 'Qwen',
    license: 'Apache-2.0',
    uncensored: false,
    sizeBytes: 2_500_000_000,
    sha256: 'abc123',
    localPath: '/docs/qwen.gguf',
    ...extra,
  };
}

function base(overrides: Partial<Parameters<typeof diagnose>[0]> = {}) {
  return {
    candidates: [] as DoctorCandidate[],
    downloadedCount: 1,
    usableRamMb: 6000,
    contextSize: 2048,
    lastLoadError: null,
    selectedModelName: null,
    cloudKeyMissingFor: null,
    ...overrides,
  };
}

describe('diagnose', () => {
  it('flags a missing file with a recovery action', () => {
    const findings = diagnose(
      base({ candidates: [{ entry: entry(), actualBytes: null }], downloadedCount: 0 }),
    );
    const f = findings.find(x => x.id === 'missing:m1');
    expect(f?.severity).toBe('error');
    expect(f?.action?.kind).toBe('open-models');
  });

  it('flags a size mismatch as likely corrupt', () => {
    const findings = diagnose(
      base({
        candidates: [{ entry: entry(), actualBytes: 1_000_000_000 }],
      }),
    );
    const f = findings.find(x => x.id === 'size:m1');
    expect(f?.severity).toBe('error');
    expect(f?.detail).toContain('truncated or corrupt');
  });

  it('warns once (aggregated) when no checksum is on record', () => {
    const findings = diagnose(
      base({
        candidates: [
          { entry: entry({ sha256: undefined }), actualBytes: 2_500_000_000 },
          {
            entry: entry({ id: 'm2', name: 'Gemma 4 E2B', sha256: undefined }),
            actualBytes: 2_500_000_000,
          },
        ],
      }),
    );
    const hashFindings = findings.filter(x => x.id.startsWith('hash:'));
    expect(hashFindings).toHaveLength(1);
    expect(hashFindings[0].severity).toBe('warning');
    expect(hashFindings[0].title).toContain('2 downloaded models');
    expect(hashFindings[0].detail).toContain('Qwen3 4B');
  });

  it('offers lower-context only when context is large', () => {
    const big = entry({ sizeBytes: 20_000_000_000 });
    const withLargeCtx = diagnose(
      base({
        candidates: [{ entry: big, actualBytes: 20_000_000_000 }],
        contextSize: 8192,
      }),
    );
    expect(
      withLargeCtx.find(x => x.id === 'ram:m1')?.action?.kind,
    ).toBe('lower-context');

    const withSmallCtx = diagnose(
      base({
        candidates: [{ entry: big, actualBytes: 20_000_000_000 }],
        contextSize: 2048,
      }),
    );
    const ram = withSmallCtx.find(x => x.id === 'ram:m1');
    expect(ram?.severity).toBe('warning');
    expect(ram?.action).toBeUndefined();
  });

  it('surfaces load failure and missing cloud key as errors first', () => {
    const findings = diagnose(
      base({
        lastLoadError: 'Loading timed out.',
        selectedModelName: 'Qwen3 4B',
        cloudKeyMissingFor: 'Gemini 2.5 Flash',
      }),
    );
    expect(findings[0].severity).toBe('error');
    expect(findings.map(f => f.id)).toContain('load-error');
    expect(findings.map(f => f.id)).toContain('cloud-key');
    expect(
      findings.find(f => f.id === 'cloud-key')?.action?.kind,
    ).toBe('open-cloud');
  });

  it('says no problems found — with the caveat — when all is well', () => {
    const findings = diagnose(
      base({
        candidates: [{ entry: entry(), actualBytes: 2_500_000_000 }],
      }),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('ok');
    expect(findings[0].detail).toContain('cannot prove a model will load');
  });

  it('guides an empty device to Model Hub', () => {
    const findings = diagnose(base({ downloadedCount: 0 }));
    const f = findings.find(x => x.id === 'none-downloaded');
    expect(f?.severity).toBe('info');
    expect(f?.action?.kind).toBe('open-models');
  });
});

const RNFS = require('@dr.pogodin/react-native-fs');

describe('the Settings doctor UI', () => {
  it('runs checks on demand and wires the recovery action', async () => {
    // No model files exist in this environment.
    RNFS.stat.mockImplementation(async () => {
      throw new Error('ENOENT');
    });
    const onOpenModels = jest.fn();
    const { tree } = await render(
      <AppProvider>
        <ThemeProvider override="light" material="solid">
          <SettingsScreen category="doctor" onOpenModels={onOpenModels} />
        </ThemeProvider>
      </AppProvider>,
    );

    await press(findByLabel(tree.toJSON(), 'Run model doctor checks'));
    await waitFor(() =>
      collectText(tree.toJSON()).join(' ').includes('No local models'),
    );

    await press(
      findByLabel(
        tree.toJSON(),
        'Open Model Hub — No local models on this device yet',
      ),
    );
    expect(onOpenModels).toHaveBeenCalled();
  });
});
