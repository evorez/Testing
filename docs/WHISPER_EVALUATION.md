# whisper.cpp evaluation (EV-REQ-036.4)

Question: can dictation be transcribed fully offline with
whisper.cpp in this app, honestly?

## Findings (2026-12-28)

- **llama.rn 0.13.1** (this app's inference engine) builds
  llama.cpp only. Its Android CMake contains no whisper targets
  (checked `node_modules/llama.rn/android/CMakeLists.txt` and the
  package manifest). There is no whisper API to call.
- **Community React Native whisper bindings** (e.g. whisper.rn /
  react-native-whisper) vendor whisper.cpp + ggml via CMake and
  need their own native build slot under NDK 27 / RN 0.87, plus
  whisper model (GGML) download and management UX. None of that
  is compile-verified in this repository yet.
- **sherpa-onnx** is a viable alternative engine with the same
  vendoring cost and a larger binary.

## Decision

Not vendored in this cycle. Shipping an unverified native engine
Risks the working build (the project rule: compile-verified
batches only, revert what breaks). Dictation therefore remains
the device speech recogniser, explicitly labelled as possibly
online and blocked while network tools are off (EV-REQ-036.8) —
never described as offline.

## Adoption criteria (when a slot opens)

1. Pin whisper.cpp (or sherpa-onnx) to an exact commit; build it
   in the manual Android workflow until green, with the same
   clean-apply discipline as the other native patches.
2. Model management: small/medium GGML models via the existing
   verified download queue, with sizes shown before download.
3. UI: "Offline transcription" engine choice in Voice settings;
   transcript still lands in the draft only (EV-REQ-036.5).
4. The recogniser path stays as the labelled fallback, never the
   silent default when offline mode is chosen.
