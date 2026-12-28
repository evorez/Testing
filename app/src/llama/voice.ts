import Tts from 'react-native-tts';
import Voice from '@react-native-voice/voice';

/**
 * Voice in/out (V2 section 20 / EV-REQ-036), capability-gated.
 *
 * Dictation uses the device speech recogniser (@react-native-voice)
 * and read-aloud uses the device TTS engine (react-native-tts).
 * Both are *device* services: on many phones the recogniser may
 * use the network — the UI says so instead of promising offline.
 * The microphone starts only from an explicit tap (036.9), and
 * transcripts land in the draft for review — never auto-sent
 * (036.5). Whisper.cpp offline transcription is a later native
 * milestone; nothing here pretends otherwise.
 */

export type VoiceInfo = { id: string; name: string; language: string };

export const SPEAK_CHAR_LIMIT = 6000;

export function speakableText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, 'A code block was omitted when reading aloud.')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_``#>|~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SPEAK_CHAR_LIMIT);
}

export async function listVoices(): Promise<VoiceInfo[]> {
  try {
    const voices = await Tts.voices();
    return (voices ?? [])
      .filter(v => !v.notInstalled)
      .map(v => ({
        id: v.id,
        name: v.name,
        language: v.language,
      }));
  } catch {
    return [];
  }
}

export async function speakText(
  text: string,
  opts: { rate: number; voiceId?: string | null },
): Promise<void> {
  const clean = speakableText(text);
  if (!clean) throw new Error('There is nothing to read aloud.');
  try {
    await Tts.setDefaultRate(opts.rate);
    if (opts.voiceId) {
      try {
        await Tts.setDefaultVoice(opts.voiceId);
      } catch {
        // Unknown voice id: fall back to the engine default.
      }
    }
    Tts.speak(clean);
  } catch (err) {
    throw new Error(
      `Read-aloud failed: ${(err as Error)?.message ?? 'the speech engine is unavailable on this device.'}`,
    );
  }
}

export async function stopSpeaking(): Promise<void> {
  try {
    await Tts.stop();
  } catch {
    // Already stopped.
  }
}

export async function speechRecognitionAvailable(): Promise<boolean> {
  try {
    return (await Voice.isAvailable()) === 1;
  } catch {
    return false;
  }
}

export type DictationHandlers = {
  onText: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
};

let dictationActive = false;

export async function startDictation(
  locale: string,
  handlers: DictationHandlers,
): Promise<void> {
  if (dictationActive) return;
  if (!(await speechRecognitionAvailable())) {
    throw new Error(
      'Speech recognition is not available on this device or build.',
    );
  }
  dictationActive = true;
  Voice.onSpeechResults = e => {
    const text = e.value?.[0]?.trim();
    if (text) handlers.onText(text);
  };
  Voice.onSpeechError = e => {
    dictationActive = false;
    const detail =
      (e.error as { message?: string } | undefined)?.message ??
      'Recognition failed.';
    handlers.onError(`Dictation stopped: ${detail}`);
    handlers.onEnd();
  };
  Voice.onSpeechEnd = () => {
    dictationActive = false;
    handlers.onEnd();
  };
  try {
    await Voice.start(locale);
  } catch (err) {
    dictationActive = false;
    throw new Error(
      `Dictation could not start: ${(err as Error)?.message ?? 'microphone permission may be denied.'}`,
    );
  }
}

export async function stopDictation(): Promise<void> {
  if (!dictationActive) return;
  try {
    await Voice.stop();
  } catch {
    // Already ended.
  }
  dictationActive = false;
}

export function isDictationActive(): boolean {
  return dictationActive;
}

/** Subscribe to natural speech completion (for clearing UI state). */
export function onSpeakingFinished(cb: () => void): () => void {
  try {
    const sub = Tts.addListener('tts-finish', cb);
    return () => {
      try {
        sub.remove();
      } catch {
        // gone already
      }
    };
  } catch {
    return () => {};
  }
}
