/**
 * Offline readiness report (V2 section 28 / EV-REQ-044.1, reusing
 * the 041.9 check). Each row is measured at press time; unknowns
 * say so and name the repair. Nothing here touches the network:
 * a report that needs the network to tell you whether you can
 * work offline would be useless.
 */

import { buildStorageReport, type StorageReport } from './storageReport';
import { listVoices, speechRecognitionAvailable } from './voice';

export type ReadinessStatus = 'ok' | 'warn' | 'unknown';

export type ReadinessCheck = {
  id: string;
  label: string;
  status: ReadinessStatus;
  detail: string;
  /** What to do about a non-ok row, in plain words. */
  repair?: string;
};

export type ReadinessReport = {
  checks: ReadinessCheck[];
  storage: StorageReport;
  readyForLocalChat: boolean;
};

const LOW_DISK_BYTES = 256 * 1024 * 1024;

export async function buildReadinessReport(args: {
  conversations: number;
  messages: number;
  documents: number;
  memories: number;
  templates: number;
  downloadedModelCount?: number;
  allowNetworkTools: boolean;
}): Promise<ReadinessReport> {
  const [storage, recogniser, voices] = await Promise.all([
    buildStorageReport(args),
    speechRecognitionAvailable().catch(() => null),
    listVoices().catch(() => null),
  ]);

  const checks: ReadinessCheck[] = [];

  if (storage.freeBytes === undefined) {
    checks.push({
      id: 'disk',
      label: 'Free storage',
      status: 'unknown',
      detail: 'This device did not report free space.',
    });
  } else if (storage.freeBytes < LOW_DISK_BYTES) {
    checks.push({
      id: 'disk',
      label: 'Free storage',
      status: 'warn',
      detail: 'Less than 256 MB free — downloads may fail part-way.',
      repair: 'Delete a model you no longer use in the Models tab.',
    });
  } else {
    checks.push({
      id: 'disk',
      label: 'Free storage',
      status: 'ok',
      detail: 'Plenty of room for models and downloads.',
    });
  }

  const modelCount = args.downloadedModelCount ?? storage.modelFiles;
  checks.push(
    modelCount > 0
      ? {
          id: 'models',
          label: 'On-device models',
          status: 'ok',
          detail: `${modelCount} model file${modelCount === 1 ? '' : 's'} on this phone.`,
        }
      : {
          id: 'models',
          label: 'On-device models',
          status: 'warn',
          detail: 'No model files found — local chat has nothing to run.',
          repair: 'Download a model in the Models tab (needs network once).',
        },
  );

  if (storage.stagingBytes > 0) {
    checks.push({
      id: 'staging',
      label: 'Interrupted downloads',
      status: 'warn',
      detail:
        'Partial files from stopped downloads are taking space. ' +
        'The download queue can retry or dismiss them.',
      repair: 'Open Models → Download queue and dismiss old partials.',
    });
  }

  checks.push(
    recogniser === null
      ? {
          id: 'dictation',
          label: 'Dictation',
          status: 'unknown',
          detail:
            'Could not ask the device recogniser right now. Even when ' +
            'present, some recognisers use the network — offline ' +
            'dictation is not promised.',
        }
      : recogniser
        ? {
            id: 'dictation',
            label: 'Dictation',
            status: 'ok',
            detail:
              'A speech recogniser is present. It may still use ' +
              'the network; with network tools off, dictation stays ' +
              'off too.',
          }
        : {
            id: 'dictation',
            label: 'Speech recogniser',
            status: 'warn',
            detail: 'No speech recogniser was found on this device.',
            repair: 'Type instead — read-aloud (below) still works.',
          },
  );

  checks.push(
    voices === null
      ? {
          id: 'tts',
          label: 'Read-aloud voices',
          status: 'unknown',
          detail: 'Could not list voices right now.',
        }
      : voices.length > 0
        ? {
            id: 'tts',
            label: 'Read-aloud voices',
            status: 'ok',
            detail: `${voices.length} voice${voices.length === 1 ? '' : 's'} available on-device.`,
          }
        : {
            id: 'tts',
            label: 'Read-aloud voices',
            status: 'warn',
            detail: 'The device reports no TTS voices installed.',
            repair:
              'Install a voice in Android Settings → Accessibility → Text-to-speech.',
          },
  );

  checks.push({
    id: 'network-gate',
    label: 'Network tools',
    status: 'ok',
    detail: args.allowNetworkTools
      ? 'On: agent web tools and dictation may use the network.'
      : 'Off: local chat, models and files work fully offline.',
  });

  return {
    checks,
    storage,
    readyForLocalChat: modelCount > 0,
  };
}
