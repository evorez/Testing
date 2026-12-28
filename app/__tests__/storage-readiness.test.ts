/**
 * Storage breakdown (043.1) + offline readiness (044.1/041.9).
 * Real signals only: filesystem numbers where the FS answers,
 * counts where it doesn't, unknowns labelled with repairs.
 */

import { buildStorageReport } from '../src/llama/storageReport';
import { buildReadinessReport } from '../src/llama/offlineReadiness';

const counts = {
  conversations: 3,
  messages: 42,
  documents: 2,
  memories: 5,
  templates: 1,
};

describe('storage report', () => {
  it('reports counts verbatim and filesystem numbers when available', async () => {
    const report = await buildStorageReport(counts);
    expect(report.counts).toEqual(counts);
    // jest.setup getFSInfo: 10 GB free.
    expect(report.freeBytes).toBe(10 * 1024 * 1024 * 1024);
    expect(report.modelsBytes).toBeGreaterThanOrEqual(0);
    expect(report.modelFiles).toBeGreaterThanOrEqual(0);
  });
});

describe('offline readiness', () => {
  it('flags low disk and missing models with repairs, honestly', async () => {
    const report = await buildReadinessReport({
      ...counts,
      allowNetworkTools: false,
    });
    const byId = Object.fromEntries(report.checks.map(c => [c.id, c]));
    // 10 GB free in the mock → disk fine.
    expect(byId.disk.status).toBe('ok');
    expect(byId.models.status).toBe('warn');
    expect(report.readyForLocalChat).toBe(false);
    // Mock recogniser available; TTS lists 2 voices.
    expect(byId.dictation.status).toBe('ok');
    expect(byId.tts.status).toBe('ok');
    expect(byId['network-gate'].detail).toContain('Off');
  });

  it('warns with a repair when free space runs low', async () => {
    const RNFS = require('@dr.pogodin/react-native-fs');
    const original = RNFS.getFSInfo;
    RNFS.getFSInfo.mockImplementation(async () => ({
      totalSpace: 64 * 1024 * 1024 * 1024,
      freeSpace: 8 * 1024 * 1024,
    }));
    try {
      const report = await buildReadinessReport({
        ...counts,
        allowNetworkTools: false,
      });
      const disk = report.checks.find(c => c.id === 'disk');
      expect(disk?.status).toBe('warn');
      expect(disk?.repair).toBeTruthy();
    } finally {
      RNFS.getFSInfo.mockImplementation(original);
    }
  });

  it('is ready when models exist, and says the gate is on', async () => {
    const report = await buildReadinessReport({
      ...counts,
      downloadedModelCount: 2,
      allowNetworkTools: true,
    });
    expect(report.readyForLocalChat).toBe(true);
    const models = report.checks.find(c => c.id === 'models');
    expect(models?.status).toBe('ok');
    expect(models?.detail).toContain('2');
    expect(
      report.checks.find(c => c.id === 'network-gate')?.detail,
    ).toContain('On');
  });
});
