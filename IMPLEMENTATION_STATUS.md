# IMPLEMENTATION_STATUS.md — what is real, what is pending

Status labels follow the pipeline: ✅ VERIFIED (implemented + relevant
verification passed), 🟡 IMPLEMENTED (code exists, required runtime or
device verification pending), 🔧 PARTIAL (required behaviour
incomplete), ⬜ PLANNED (not started), ❌ BLOCKED (concrete blocker).
Evidence details in `TEST_REPORT.md`; blockers in `KNOWN_ISSUES.md`.

Last refreshed at HEAD 38f816f + docs sync (2026-12-27). Branch:
`arena/c31ed2f6-testing`. Published release:
v0.5.0 (2026-12-28, CI run 52245317538, APK 109,146,083 bytes).
Unreleased V2 work is on the branch, not in any published tag.

| Area | Status | Evidence | Still pending |
|---|---|---|---|
| Local GGUF inference (llama.rn) | 🟡 IMPLEMENTED | Jest suites pass; shipped in v0.5.0 | Owner-device chat with a downloaded/imported model after the v0.4.1 hardening (see download row) |
| Download / import / load / delete | 🟡 IMPLEMENTED | downloader, download-failures, load-failures, gguf, imported-model suites pass | Device re-confirmation that a Hub download completes and loads (old build showed raw ENOENT) — KI-003 |
| Unified Models + Hub discovery | 🟡 IMPLEMENTED | models-screen, discovery, hf, model-sort suites; preview assertions | Same device download confirmation; likes/sizes on live network |
| Appearance/Material themes | 🟡 IMPLEMENTED | theme-contrast, rendered-contrast, glass-chrome tests; preview chrome assertion | Owner-device look in all four axis combinations |
| iOS controls + grouped Settings | 🟡 IMPLEMENTED | ios-controls suite (switch size/roles, slider steps/fill, segmented); preview: no steppers, 6 sliders, 4 switches | Device feel (drag, animation smoothness); left-chevron geometry review — KI-007 |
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
| V2 P8 voice + images | 🟡 IMPLEMENTED | voice in/out; dictation behind network consent (036.8); image attach w/ capability guard; cloud vision via preflight; mmproj companion downloads; local vision projector attaches at load when runtime supports it (036.7, media_paths turn 0); opt-in conversation mode loop (036.2: speak fresh reply once → dictate → local auto-send / cloud draft-stop) | whisper.cpp offline (036.4), share intents/OCR (036.6), image generation (036.10) remain; native compile of 3 new libs + device pending — gradle patches for jcenter/proguard/minSdk landed, manual Android run outcome pending verification |
| V2 P7 memory + documents | 🟡 IMPLEMENTED | opt-in memory; documents w/ on-device chunk embeddings (cosine, keyword fallback labelled); quotable passages; temporary sessions (memory-only, discarded on switch) | PDF/OCR extraction, multi-doc retrieval, in-answer source chips remain; device pending |
| V2 P6 agents/tools/research | 🟡 IMPLEMENTED | 7 chat modes (+legacy migration, absolute network gate); bounded agent loop (turn/tool/clock budgets, labelled stops); research citations (source chip, reply-about-source, private-host guard); 6 editable agent presets applied to local+cloud turns | Plan editing, pause/resume/step-retry, MCP, more tools, agent import/share remain; device pending |
| V2 P5 performance | 🟡 IMPLEMENTED | profiles over real controls (+ Custom honesty, unavailable controls named with reasons); opt-in bounded local benchmark with stored conditions + cancel/reset (thermal/battery unknown, never guessed); measured-vs-estimated per-answer stats; Model Doctor with recovery actions | TTFT/prefill/backend/thermal metering and Vulkan/keep-alive remain stack-bound (KI-010); device runs pending |
| V2 P4 chat organisation | 🟡 IMPLEMENTED | branches from any message (provenance in drawer), edit-with-revisions, regenerate last answer (revision-archived), drawer title search, cross-chat quotes with picker + provenance notices, Markdown chat export to app storage, projects (chips, filing, cycles), find-in-chat with count/step/wrap | Sibling/critique variants, share-sheet/SAF export remain; device pending |
| Agent runner (local + cloud) | 🟡 IMPLEMENTED | cloud-chat suite (routing, key/model/prompt/history, Stop abort, permission gate); preview provider rows | Device chat through both engines |
| Real-screen preview harness | ✅ VERIFIED | 17 assertions pass at v0.5.0 (seven screens, controls, providers, gallery, chrome) | Pixel-level visual regression is impossible in-sandbox (no Chromium) — KI-005 |
| Published releases v0.3.0–v0.5.0 | ✅ VERIFIED | v0.5.0 CI: test job, native-artifact verification and APK build all succeeded; assets verified | — |
| App JS gates (tsc/lint/Jest) | ✅ VERIFIED at v0.5.0 (release) / 🟡 for V2 work | v0.5.0: 226 tests. At HEAD: tsc PASS, lint 0 errors, Jest 494 PASS, preview 17 PASS, pipeline validator PASS (45 skills; pipeline tests 14/14) | Device verification still pending for the new interactions |
| V2 P9/P10 slices (presets/templates/slash/contrast/storage/readiness/overrides/ask-agent/settings-search/map/workbench) | 🟡 IMPLEMENTED | presets 037.1; templates+slash 037.3/037.4; contrast 038.5; storage 043.1 + readiness 044.1; overrides+stops 037.2; Ask agent 044.3; temp sessions 034.6; settings search 040.3; conversation map 044.4; answer workbench 044.2 (append-only versions, export) | Line diff/accept-reject in workbench remains; device pending |
| Encrypted backup (043.2–043.5) | 🟡 IMPLEMENTED | PBKDF2 600k + AES-256-GCM envelope (NIST/RFC-vector verified), preview-first restore, snapshot rollback, on-device keys preserved; keys/temp/embeddings excluded | Process-kill interrupted restore is device-side; device pending |
| Native vault/biometrics/OCR (027/041.1/036.6) | 🟡 IMPLEMENTED (compile verification in flight) | Own Kotlin modules: Keystore AES-GCM vault (settings at-rest encrypted, legacy migration), BiometricPrompt app lock (no-lockout by design), ML Kit OCR → labelled draft. JS facades + 13 tests pass | Manual Android run 52279961420 must go green before any native claim; device proof pending |
| Image generation gate (036.10) / whisper (036.4) | 🔧 PARTIAL (honest gates) | generate_image tool registered capability-closed (nothing generated/charged); whisper.cpp evaluated in docs/WHISPER_EVALUATION.md, facade refuses plainly | Provider wiring + whisper vendoring remain |
| Android manual builds | 🟡 | Run 52275202696 SUCCESS (artifact evorez-ai-manual-apk, 49.3MB, 4 .so verified) — gradle patches proven. Run 52279160493 in flight (launchable-activity smoke). Run 52279961420 in flight (new native modules) | Cold-launch on a real device/emulator still pending (KI-002); static smoke + JS cold-launch suite now guard the class |
| Permanent engineering system (docs, 45 skills, validator, CI) | ✅ VERIFIED (structure) | Validator PASS (45 skills, 0 warnings); 11/11 pipeline tests; structural evidence in TEST_REPORT.md; pipeline CI added (.github/workflows/pipeline.yml) | — |
| Claude Code hooks live integration | 🟡 IMPLEMENTED | Hook scripts verified by direct invocation with Claude-style JSON payloads (SessionStart context + handoff excerpt, UserPromptSubmit reminder, PostToolUse syntax block/allow, Stop dirty-block then allow) and by unit tests | Firing inside a real Claude Code session unverified — no Claude CLI in this sandbox — KI-004 |

## How to update this file

When a pending item closes, move its evidence here in the same commit:
command or run link for sandbox/CI proof, device screenshot reference
for hardware proof. Never upgrade a label on code existence alone.
