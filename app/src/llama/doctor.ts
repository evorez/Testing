import type { ModelEntry } from '../types';
import * as fs from './fs';
import { modelLocalPath } from './downloader';
import { formatBytes } from '../theme';

/**
 * Model Doctor (V2 section 09 / EV-REQ-025.7): checks the model
 * files on this device and turns each problem into an action the
 * person can actually take. It checks what can be checked without
 * loading anything — presence, size, checksum-on-record, memory
 * fit — and says plainly that a clean report cannot prove a model
 * will load. No finding is invented; silence means "checked, OK".
 */

export type DoctorSeverity = 'error' | 'warning' | 'info' | 'ok';

export type DoctorActionKind =
  | 'open-models'
  | 'open-cloud'
  | 'lower-context'
  | 'retry-load';

export type DoctorFinding = {
  id: string;
  severity: DoctorSeverity;
  title: string;
  detail: string;
  action?: { kind: DoctorActionKind; label: string };
};

export type DoctorCandidate = {
  entry: ModelEntry;
  /** Bytes on disk, or null when the file is not there. */
  actualBytes: number | null;
};

export type DoctorInput = {
  candidates: DoctorCandidate[];
  /** Downloaded local models among the candidates (file present). */
  downloadedCount: number;
  usableRamMb: number;
  contextSize: number;
  lastLoadError: string | null;
  selectedModelName: string | null;
  /** Set when the selected cloud model has no API key configured. */
  cloudKeyMissingFor: string | null;
};

const SEVERITY_ORDER: Record<DoctorSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
  ok: 3,
};

export function diagnose(input: DoctorInput): DoctorFinding[] {
  const findings: DoctorFinding[] = [];
  const unverified: string[] = [];

  for (const { entry, actualBytes } of input.candidates) {
    if (actualBytes === null) {
      findings.push({
        id: `missing:${entry.id}`,
        severity: 'error',
        title: `${entry.name} is missing`,
        detail:
          'Evorez Ai thinks this model was downloaded, but its file is not on the device. Download it again from Model Hub.',
        action: { kind: 'open-models', label: 'Open Model Hub' },
      });
      continue;
    }
    if (entry.sizeBytes && actualBytes !== entry.sizeBytes) {
      findings.push({
        id: `size:${entry.id}`,
        severity: 'error',
        title: `${entry.name} has the wrong size`,
        detail: `${formatBytes(actualBytes)} on disk, ${formatBytes(entry.sizeBytes)} expected — the file is likely truncated or corrupt. Delete and download it again.`,
        action: { kind: 'open-models', label: 'Open Model Hub' },
      });
    }
    if (!entry.sha256) {
      unverified.push(entry.name);
    }
    const usableBytes = input.usableRamMb * 1024 * 1024;
    if (
      entry.sizeBytes &&
      usableBytes > 0 &&
      entry.sizeBytes > usableBytes
    ) {
      findings.push({
        id: `ram:${entry.id}`,
        severity: 'warning',
        title: `${entry.name} is very large for this phone`,
        detail: `${formatBytes(entry.sizeBytes)} against about ${input.usableRamMb} MB usually free. Expect slow loads; a smaller context uses less memory.`,
        ...(input.contextSize > 2048
          ? {
              action: {
                kind: 'lower-context' as const,
                label: 'Lower context to 2048',
              },
            }
          : {}),
      });
    }
  }

  // One aggregated warning, not one per model: the catalogue's
  // static entries carry no checksum, so a per-model alarm would
  // drown every real finding on a healthy device.
  if (unverified.length > 0) {
    findings.push({
      id: 'hash:aggregate',
      severity: 'warning',
      title: `${unverified.length} downloaded model${unverified.length === 1 ? '' : 's'} without a checksum on record`,
      detail: `${unverified.join(', ')} — there is no trusted SHA-256 for ${
        unverified.length === 1 ? 'this file' : 'these files'
      }, so they cannot be verified. They may still be fine; this only means Evorez Ai cannot prove it. Re-downloading from Model Hub records a checksum when the publisher provides one.`,
    });
  }

  if (input.lastLoadError) {
    findings.push({
      id: 'load-error',
      severity: 'error',
      title: `Last load failed${input.selectedModelName ? ` (${input.selectedModelName})` : ''}`,
      detail: input.lastLoadError,
      action: { kind: 'retry-load', label: 'Try loading again' },
    });
  }

  if (input.cloudKeyMissingFor) {
    findings.push({
      id: 'cloud-key',
      severity: 'error',
      title: `${input.cloudKeyMissingFor} needs an API key`,
      detail:
        'This cloud model is selected, but its provider has no key saved. Nothing will be sent until one is added.',
      action: { kind: 'open-cloud', label: 'Add API key' },
    });
  }

  if (input.downloadedCount === 0 && !input.cloudKeyMissingFor) {
    findings.push({
      id: 'none-downloaded',
      severity: 'info',
      title: 'No local models on this device yet',
      detail:
        'Download a model from Model Hub to chat fully offline. Cloud models also work once a provider key is added.',
      action: { kind: 'open-models', label: 'Open Model Hub' },
    });
  }

  findings.sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  );

  if (findings.length === 0) {
    findings.push({
      id: 'healthy',
      severity: 'ok',
      title: 'No problems found',
      detail:
        'Model files are present, sizes match, and memory fit looks reasonable. These checks cannot prove a model will load — only loading it does.',
    });
  }
  return findings;
}

/**
 * Stat every local candidate (catalogue + imported + selected).
 * Explicitly run from a button — stat-ing files is real work and
 * the Doctor never runs silently.
 */
export async function collectCandidates(
  entries: ModelEntry[],
): Promise<DoctorCandidate[]> {
  const seen = new Set<string>();
  const candidates: DoctorCandidate[] = [];
  for (const entry of entries) {
    if (entry.cloud || seen.has(entry.id)) continue;
    seen.add(entry.id);
    const path = modelLocalPath(entry);
    let actualBytes: number | null = null;
    try {
      actualBytes = (await fs.fileSize(path)) ?? null;
    } catch {
      actualBytes = null;
    }
    // A catalogue entry that was never downloaded is not a
    // problem. Only files that are present, or that the app
    // believes it downloaded (localPath recorded), are candidates
    // — everything else would read as hundreds of false alarms.
    if (actualBytes === null && !entry.localPath) continue;
    candidates.push({ entry, actualBytes });
  }
  return candidates;
}
