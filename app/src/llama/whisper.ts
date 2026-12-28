/**
 * Offline transcription facade (V2 section 20 / EV-REQ-036.4).
 *
 * whisper.cpp is evaluated (docs/WHISPER_EVALUATION.md) but NOT
 * vendored in this build: llama.rn ships llama.cpp only, and the
 * community whisper bindings add a second native build (CMake/
 * ggml) whose compatibility with this RN/NDK combination is
 * unverified. Until a compile-verified integration lands, this
 * facade refuses honestly — dictation uses the device speech
 * recogniser, labelled as possibly-online per EV-REQ-036.8.
 */

export async function transcribeOfflineAudio(_path: string): Promise<string> {
  throw new Error(
    'Offline transcription (whisper.cpp) is not included in this build. ' +
      'Dictation uses the device speech recogniser, which may use the network.',
  );
}
