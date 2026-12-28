# CHANGELOG.md

User-visible release history. Published versions are immutable;
fixes after a release ship in the next version. Dates use the
release publication date where known; older entries predate this
file and summarize the shipped change set.

## [Unreleased]

### Added — V2 autonomous continuation (local, not yet released)

- Stopped replies keep their partial text, labelled "Stopped by
  you", and are marked stopped in later context; "Back to reply
  context" restores an earlier quote + text into the composer;
  drafts (text + quote) persist per conversation across restarts.
- Model hub: device-fit rating in words on every card; downloads
  verified (exact size, GGUF magic, SHA-256 when published) before
  a file is kept; favourites (heart) with hub + picker sections;
  a Downloads section remembers interrupted/failed downloads after
  the app restarts, with Retry (resumable pause is not faked).
- Chat model picker: searchable, virtualized, grouped
  (Favorites / On this device / In the cloud).
- Cloud: per-provider model catalogues fetch and cache (the key is
  never stored with them); every cloud send previews exactly what
  leaves the phone with a minimal-disclosure scope choice
  (message+quote by default, remembered).
- llama.cpp pinned and recorded (b13679); manual Android build
  workflow prepared (runs only when deliberately dispatched).

### Added — V2 first slice (P1 opening-demo core, not yet released)

- Quoted replies: swipe or long-press any message (or use the
  accessibility Reply actions) to quote it whole or by exact
  selection; the quote sits above the draft, renders inside the
  replying card, travels to the model exactly once as attributed
  quoted context, and taps jump back to the highlighted original.
- Cloud preflight for quoted sends: before a quoted message goes to
  a provider, a sheet shows the destination and the exact system,
  history, quote and new-message text that would leave the phone;
  cancelling sends nothing.
- Assistant replies carry the producing model's name; the thread
  auto-follows only at the bottom and offers a Latest jump while
  reading older messages.
- V2 specification merged into MASTER_SPEC.md (requirements with
  stable IDs and P0–P11 milestones) and ADR-010 recording the
  incremental delivery strategy on the shipped stack.

### Known limitations of this slice

- Assistant prose selection capture is platform-limited in RN 0.87
  (KI-009); code-block and user-text selections are byte-exact.
- Full preflight scopes, cost policy and multi-model provider
  catalogues are P3 (KI-001). Native Kotlin baseline not started
  (KI-010).

### Added — Permanent engineering system V1 (not yet released)

- Repository-level workflow installed: `CLAUDE.md`, `AGENTS.md`,
  `EXECUTION_PIPELINE.md`, `SKILLS_REGISTRY.md`, `MASTER_SPEC.md`,
  `ROADMAP.md`, `IMPLEMENTATION_STATUS.md`, `ARCHITECTURE.md`,
  `TEST_REPORT.md`, `KNOWN_ISSUES.md`, `DECISIONS.md`, this changelog,
  and `SESSION_HANDOFF.md`.
- 45 project skills under `.claude/skills/` (request analysis through
  release management), indexed in `SKILLS_REGISTRY.md`; the three
  pre-existing vendored skills are reused unchanged.
- Claude Code hooks (SessionStart, UserPromptSubmit, PostToolUse,
  Stop) in `.claude/settings.json` + `.claude/hooks/`, with an
  instruction-based fallback documented for non-Claude environments.
- `scripts/verify_pipeline.py` structural validator,
  `tests/test_pipeline.py` behaviour tests, and a dedicated pipeline
  CI workflow.
- Noted (owner instruction: note-only, no behaviour change): cloud
  models still require Test connection + manual select + Save; see
  KI-001 in `KNOWN_ISSUES.md`.

## [0.5.0] — 2026-12-28

Published. CI run 52245317538: JS gates, native-artifact verification
and APK build all succeeded (APK 109,146,083 bytes).

### Added

- Full iOS-style interface: grouped Settings with icon wells,
  Apple-style switches, segmented controls, draggable sliders
  (steppers removed), enlarged composer, floating Liquid Glass chrome.
- Android vertical scroll indicator hidden on Chat, Models and
  Settings (it was the grey bar standing on the screen edge in device
  screenshots), with a regression suite.
- Cloud providers with bring-your-own keys: FreeModel, OpenRouter,
  Gemini, Groq, Hugging Face Router, NVIDIA, Cloudflare, Cerebras and
  custom OpenAI-compatible endpoints; `/models` listing with manual
  model-id fallback; XHR/SSE streaming with cumulative-body
  de-duplication; configured cloud models listed under "In the cloud"
  in Models and in the chat model picker.
- Composer disclosure naming the provider while a cloud model is
  selected; Stop now aborts cloud requests.

### Fixed

- Slider fill stopping at the knob centre instead of overshooting;
  segmented capsule alignment against its inner row; switch animation
  split across native (knob) and JS (track colour) drivers.

## [0.4.1]

Published. Download/load/import hardening after an on-device raw
ENOENT: unique download staging, de-duplication, post-write
verification with copy fallback, GGUF adapter detection, memory
preflight before load, and specific user-readable failure messages.

## [0.4.0]

Published. Unified Models section work: HuggingFace discovery merged
with curated/local models, likes, live sizes and likes/size/name
ordering; independent Appearance (light/dark) and Material
(solid/glass) axes with floating glass chrome; Android keyboard
avoidance for the composer.

## [0.3.0]

Published. Earlier baseline: offline GGUF chat on Android with
catalogue downloads and import.
