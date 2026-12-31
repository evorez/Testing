# IMPLEMENTATION_STATUS.md — what is real, what is pending

Status labels follow the pipeline: ✅ VERIFIED (implemented + relevant
verification passed), 🟡 IMPLEMENTED (code exists, required runtime or
device verification pending), 🔧 PARTIAL (required behaviour
incomplete), ⬜ PLANNED (not started), ❌ BLOCKED (concrete blocker).
Evidence details in `TEST_REPORT.md`; blockers in `KNOWN_ISSUES.md`.

Last refreshed for the current UI/privacy/control pass (2026-12-28). Branch:
`arena/5553fdb3-evorez-ai` (working tree; no commit or push). Published release:
v0.5.0 (2026-12-28, CI run 52245317538, APK 109,146,083 bytes).
Unreleased V2 work is on the branch, not in any published tag.

| Area | Status | Evidence | Still pending |
|---|---|---|---|
| Local GGUF inference (llama.rn) | 🟡 IMPLEMENTED | Jest suites pass; shipped in v0.5.0 | Owner-device chat with a downloaded/imported model after the v0.4.1 hardening (see download row) |
| Download / import / load / delete | 🟡 IMPLEMENTED | downloader, download-failures, load-failures, gguf, imported-model suites pass | Device re-confirmation that a Hub download completes and loads (old build showed raw ENOENT) — KI-003 |
| Unified Models + Hub discovery | 🟡 IMPLEMENTED | models-screen, discovery, hf, model-sort suites; preview assertions | Same device download confirmation; likes/sizes on live network |
| Solid home UI + connector shortcuts | 🟡 IMPLEMENTED | home-redesign, App/chat-header/find-in-chat suites; preview solid-surface assertion | Device screenshots and actual 120/144 Hz/motion measurement; provider shortcuts are not MCP servers |
| Appearance/Material themes | 🟡 IMPLEMENTED | Persisted System/Light/Dark, accent palette, bounded text size, reduced motion, opaque low-performance and solid/glass material; theme-contrast/rendered-contrast and appearance-preferences suites | Owner-device light/dark, accent, text-size and motion review |
| iOS controls + grouped Settings | 🟡 IMPLEMENTED | Assistant/Models/Personal/System/About hierarchy; real switches, sliders and segmented controls; ios-controls and settings-data-tools suites; expanded preview assertions | Device feel (drag, animation smoothness); left-chevron geometry review — KI-007 |
| Backup, restore, storage and privacy | 🟡 IMPLEMENTED | Validated secret-field-excluding backup format; reviewed restore preserving provider records; storage overview/export cleanup; privacy and download controls; backup/settings-data-tools suites | Device file-picker, export/restore and storage-cleanup verification |
| Chat composer + keyboard | 🟡 IMPLEMENTED | keyboard-inset tests; composer geometry in render tests. Keyboard layout was device-confirmed in an earlier build | Activity-exit behaviour unverified — KI-006; composer feel on device |
| Scroll-indicator removal | 🟡 IMPLEMENTED | scroll-indicator suite asserts the indicator is off on Chat, Models, Settings | Owner-device screenshot confirming the grey bar is gone — KI-002 |
| Cloud provider client (BYOK, SSE) | 🟡 IMPLEMENTED | cloud-providers suite (cumulative-chunk de-duplication, split frames, error mapping); shipped in v0.5.0 | Live chat on the owner's phone with their own key (OpenRouter `:free` or FreeModel) — KI-002 |
| Cloud model selection UX | 🔧 PARTIAL | ProviderDetail flow works; per-provider catalogues now fetch on picker/hub open + key-save (cached per provider+endpoint, configured model first) — P3 slice 1 local; cloud-catalog suite 6/6 | One *configured* model per provider remains by design; pagination/stale labelling partial; real-provider runs pending owner keys — KI-001 |
| V2 quoted replies (P1 first slice) | 🟡 IMPLEMENTED | quotes suite 14/14 (snapshot vs edits, byte-exact selection, once-only attributed assembly in both engines, jump-target lookup); full Jest 240 pass; preview 17 pass | Device swipe/long-press/jump feel unverified; assistant prose selection platform-limited — KI-009 |
| V2 cloud send preflight + disclosure scopes | 🟡 IMPLEMENTED | Every cloud send previews destination + exact parts; scope selector (new-message / message-quote default / last-10 / full-thread) with per-send widening, choice persisted; quotes scope matrix 5/5 | Cost estimates, Free Models Only, daily limits, Cloud Only/Hybrid/Manual modes remain P3 remainder; device flow pending |
| V2 scroll auto-follow + Latest | 🟡 IMPLEMENTED | ChatScreen follow logic in code; existing suites still pass | Device scroll behaviour unverified (no dedicated harness yet) |
| V2 native Kotlin baseline | ⬜ PLANNED | ADR-010 records the incremental strategy; nothing native claimed. Gradle wrapper 9.4.1 checked in; llama.cpp pinned+verified (docs/LLAMA_CPP_PIN.md: b13679 @ 3829b077); manual-dispatch android.yml prepared (no push triggers) | No Android SDK in sandbox; native compile/device must actually run before any claim — KI-010 |
| V2 P1 completion (stopped/back/drafts) | 🟡 IMPLEMENTED | reply-context suite 7/7: stopped partials labelled + marked on wire, Back-to-reply restores quote+text, per-conversation draft persistence | Device gestures/rotation pending — KI-002 |
| V2 P2 hub slices (fit/integrity/favorites/queue/picker) | 🟡 IMPLEMENTED | fit words on cards; download size+GGUF-magic+SHA-256 verification (discard on mismatch); favourites (hub section + picker section); searchable virtualized picker; persistent download queue records with crash-recovery Retry (no fake pause/resume) | Range-resume/Wi-Fi-only/ETA/notifications remain; device pending |
| V2 P3 cost policy | 🟡 IMPLEMENTED | pricing parse (unknown ≠ free), Free-models-only + daily-limit gates in preflight with reasons, estimated spend ledger; cloud-pricing suite 10/10 | Provider-published pricing only; estimates labelled; real-provider runs pending |
| V2 P8 voice + images | 🟡 IMPLEMENTED | voice in/out (device TTS read-aloud w/ speed+voice choice, dictation to draft-only, locales en-IN/hi-IN/en-US, honest recogniser copy); dictation behind network consent (036.8); image attach camera/library w/ capability guard (local + cloud-text refused before picker, local vision refused — projector not loaded), cloud vision wire parts + preflight row, transcript stores name only; mmproj companion downloads with model | Conversation mode (036.2), whisper.cpp offline (036.4), share intents/OCR (036.6), projector load/template checks (036.7), image generation (036.10) remain; native compile of 3 new libs + device pending |
| V2 P7 memory + documents | 🟡 IMPLEMENTED | opt-in memory (scopes, secret refusal, budget injection, sent-markers, context meter estimates); document library (text ingestion w/ limits, PDF/DOCX refused honestly, keyword retrieval labelled, Ask toggle, quotable passages, delete-with-chunks) | Embeddings, PDF/OCR extraction, temporary sessions remain; device pending |
| V2 P6 agents/tools/research | 🟡 IMPLEMENTED | 7 chat modes (+legacy migration, absolute network gate); bounded agent loop (turn/tool/clock budgets, labelled stops); research citations (source chip, reply-about-source, private-host guard); 6 editable agent presets applied to local+cloud turns | Plan editing, pause/resume/step-retry, MCP, more tools, agent import/share remain; device pending |
| V2 P5 performance | 🟡 IMPLEMENTED | profiles over real controls (+ Custom honesty, unavailable controls named with reasons); opt-in bounded local benchmark with stored conditions + cancel/reset (thermal/battery unknown, never guessed); measured-vs-estimated per-answer stats; Model Doctor with recovery actions | TTFT/prefill/backend/thermal metering and Vulkan/keep-alive remain stack-bound (KI-010); device runs pending |
| V2 P4 chat organisation | 🟡 IMPLEMENTED | branches from any message (provenance in drawer), edit-with-revisions, regenerate last answer (revision-archived), drawer title search, cross-chat quotes with picker + provenance notices, Markdown chat export to app storage, projects (chips, filing, cycles), find-in-chat with count/step/wrap | Sibling/critique variants, share-sheet/SAF export remain; device pending |
| Agent runner (local + cloud) | 🟡 IMPLEMENTED | cloud-chat suite (routing, key/model/prompt/history, Stop abort, permission gate); preview provider rows | Device chat through both engines |
| Real-screen preview harness | ✅ VERIFIED | 17 assertions pass at v0.5.0 (seven screens, controls, providers, gallery, chrome) | Pixel-level visual regression is impossible in-sandbox (no Chromium) — KI-005 |
| Published releases v0.3.0–v0.5.0 | ✅ VERIFIED | v0.5.0 CI: test job, native-artifact verification and APK build all succeeded; assets verified | — |
| App JS gates (tsc/lint/Jest) | ✅ VERIFIED at v0.5.0 (release) / 🟡 for V2 work | v0.5.0: 226 tests. Autonomous continuation (local, unpushed): tsc PASS, lint 0 errors, Jest 54 suites / 412 tests PASS, preview 17 PASS, pipeline validator PASS (45 skills; pipeline tests 14/14) | Device verification still pending for the new interactions |
| Permanent engineering system (docs, 45 skills, validator, CI) | ✅ VERIFIED (structure) | Validator PASS (45 skills, 0 warnings); 11/11 pipeline tests; structural evidence in TEST_REPORT.md; pipeline CI added (.github/workflows/pipeline.yml) | — |
| Claude Code hooks live integration | 🟡 IMPLEMENTED | Hook scripts verified by direct invocation with Claude-style JSON payloads (SessionStart context + handoff excerpt, UserPromptSubmit reminder, PostToolUse syntax block/allow, Stop dirty-block then allow) and by unit tests | Firing inside a real Claude Code session unverified — no Claude CLI in this sandbox — KI-004 |

## Current UI/privacy/control pass (2026-12-28)

- **Scoped assistant/Tools removal:** 🟡 IMPLEMENTED. The homepage no longer
  exposes per-reply Tools, while assistant switching and the global/per-agent
  network ceiling are covered by turn-level tests. Device interaction remains
  pending.
- **Encrypted-only backup:** 🟡 IMPLEMENTED. Export writes an encrypted
  envelope only after successful encryption; import rejects plaintext,
  malformed files and authenticated-decryption failures, then retains the
  existing review/confirm restore flow and current provider records. Real
  Android Keystore and file-picker verification remain pending.
- **Switch/slider motion and glass bubbles:** 🟡 IMPLEMENTED. Focused control
  tests and Chromium captures pass; physical-device motion and blur feel remain
  pending.
- **Model scopes and assistant switching:** 🟡 IMPLEMENTED. Per-reply, New
  chats and Pin behavior, agent-pinned model restoration and provider-key
  preservation have focused coverage; native/device confirmation remains
  pending.
- **Pin/Delete persistence:** ✅ VERIFIED at the store/Jest level. Pin order,
  reload and active-delete persistence pass; device UI confirmation remains
  pending.
- **Debug Android path:** 🟡 IMPLEMENTED, not run. The manual workflow is
  debug-only and uses Node 22; no CI dispatch, APK, release signing or
  publication occurred.

Current gate evidence and screenshot paths are recorded in `TEST_REPORT.md`.

## How to update this file

When a pending item closes, move its evidence here in the same commit:
command or run link for sandbox/CI proof, device screenshot reference
for hardware proof. Never upgrade a label on code existence alone.
