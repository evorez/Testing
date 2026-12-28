# CHANGELOG.md

User-visible release history. Published versions are immutable;
fixes after a release ship in the next version. Dates use the
release publication date where known; older entries predate this
file and summarize the shipped change set.

## [Unreleased]

Nothing yet.

## [0.5.1] — 2026-12-28

Separate APK build requested by the owner, built by CI from this tag
and published as its own release (v0.5.0 remains untouched).

### Added — Permanent engineering system V1 (repository tooling)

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

### Notes

- No application source changes since v0.5.0: the app code in this APK
  is identical to v0.5.0 (2d8d911). Everything added since is
  repository documentation and tooling, which does not change the
  installed app's behaviour. This release exists so the current tree
  has its own separate, downloadable APK.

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
