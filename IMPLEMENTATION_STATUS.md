# IMPLEMENTATION_STATUS.md — what is real, what is pending

Status labels follow the pipeline: ✅ VERIFIED (implemented + relevant
verification passed), 🟡 IMPLEMENTED (code exists, required runtime or
device verification pending), 🔧 PARTIAL (required behaviour
incomplete), ⬜ PLANNED (not started), ❌ BLOCKED (concrete blocker).
Evidence details in `TEST_REPORT.md`; blockers in `KNOWN_ISSUES.md`.

Last refreshed at the v0.5.0 engineering-system installation
(2026-12-28). Branch: `arena/c31ed2f6-testing`. Published release:
v0.5.0 (2026-12-28, CI run 52245317538, APK 109,146,083 bytes).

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
| Cloud model selection UX | 🔧 PARTIAL | ProviderDetail flow works (Test connection → list → select → Save); cloud-chat and provider tests pass | Known gap by design today: no auto-fetch on key save, one saved model per provider. Owner said note-only; fix awaits explicit go — KI-001 |
| Agent runner (local + cloud) | 🟡 IMPLEMENTED | cloud-chat suite (routing, key/model/prompt/history, Stop abort, permission gate); preview provider rows | Device chat through both engines |
| Real-screen preview harness | ✅ VERIFIED | 17 assertions pass at v0.5.0 (seven screens, controls, providers, gallery, chrome) | Pixel-level visual regression is impossible in-sandbox (no Chromium) — KI-005 |
| Published releases v0.3.0–v0.5.0 | ✅ VERIFIED | v0.5.0 CI: test job, native-artifact verification and APK build all succeeded; assets verified | — |
| App JS gates (tsc/lint/Jest) | ✅ VERIFIED at v0.5.0 | 25→26 suites, 226 tests passing at release; re-run at this install (see TEST_REPORT.md) | — |
| Permanent engineering system (docs, 45 skills, validator, CI) | ✅ VERIFIED (structure) | Validator PASS (45 skills, 0 warnings); 11/11 pipeline tests; structural evidence in TEST_REPORT.md; pipeline CI added (.github/workflows/pipeline.yml) | — |
| Claude Code hooks live integration | 🟡 IMPLEMENTED | Hook scripts verified by direct invocation with Claude-style JSON payloads (SessionStart context + handoff excerpt, UserPromptSubmit reminder, PostToolUse syntax block/allow, Stop dirty-block then allow) and by unit tests | Firing inside a real Claude Code session unverified — no Claude CLI in this sandbox — KI-004 |

## How to update this file

When a pending item closes, move its evidence here in the same commit:
command or run link for sandbox/CI proof, device screenshot reference
for hardware proof. Never upgrade a label on code existence alone.
