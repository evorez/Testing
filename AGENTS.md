# AGENTS.md

This repository is **Evorez Ai** — a local-first, on-device AI chat app for
Android (React Native + llama.rn). Since v0.5.0 it also supports optional
bring-your-own-key cloud providers; that path is off until the user adds a
key and picks a cloud model, and local models never leave the device.

## Before you start

Read [`EXECUTION_PIPELINE.md`](EXECUTION_PIPELINE.md) and follow it for every
substantial task, from analysis through verified completion. It defines the
execution loop (understand → select method → analyze → execute → independent
review → verify → decide) and the core rules: evidence over assumptions,
correctness over speed, no fake completion.

The file also carries the project-specific rules that are easy to get wrong:
the Android release constraints, the skills that govern UI work, and the
verification gates.

Every request enters through the pipeline's mandatory entry step: classify
it (A–J), check `IMPLEMENTATION_STATUS.md` / `SESSION_HANDOFF.md` /
`KNOWN_ISSUES.md`, inspect relevant code, and load only the applicable
skills listed in `SKILLS_REGISTRY.md` (45 project skills in `.claude/skills/`
plus the vendored design skills). Short prompts do not skip this — but
casual messages (Type A) stay lightweight, and question-only requests
(Type B) must not modify code. Claude Code sessions additionally get the
`.claude/` hooks (SessionStart, UserPromptSubmit, PostToolUse, Stop);
other agents follow these files as the instruction-based fallback.
Validate the system files any time they change:
`python3 scripts/verify_pipeline.py` and
`python3 -m unittest discover -s tests`.

## Quick map

| Path | What it is |
|---|---|
| `app/` | The React Native app |
| `app/src/llama/` | llama.cpp engine, model downloader, GGUF reader, HuggingFace client |
| `app/src/llama/cloud/` | Provider presets and the OpenAI-compatible streaming client |
| `app/src/screens/` | Chat, Models (unified local + Hub + cloud), Cloud Models, Settings |
| `app/src/components/` | Composer, MessageBubble, Drawer, ModelPickerSheet, Markdown |
| `app/src/theme/` | Design tokens and the light/dark themes |
| `app/patches/` | The llama.rn patch (SoC regex + thinking tags) |
| `app/scripts/` | CI helpers: native artifact verification, APK size report |
| `skills/` | Vendored design skills — read before changing the UI |
| `.claude/skills/` | The 45 project skills (index: `SKILLS_REGISTRY.md`) |
| `.claude/hooks/` | Claude Code hooks + `settings.json` (fallback rules: their README) |
| `docs/BUILD_APK.md` | How to build the APK, and why it is 100 MB |

## Ground rules

- **Do not publish a release** unless the user asks; the `v*` tag drives the
  release workflow. Published tags (`v0.3.0`–`v0.5.0`) are immutable — ship
  fixes as a new version instead of moving a published tag.
- **Respect note-only instructions.** If the user says a finding is
  note-only (this happened for the cloud model-loading UX gap), record it
  in `KNOWN_ISSUES.md` and do not implement it until they say go.
- **Do not add native dependencies** without a way to run the Android build;
  there is no local Android SDK here, so the release workflow is the only
  build path and it cannot be dispatched from a feature branch.
- Keep the llama.rn patch applied to a pristine 0.13.1 — the test suite
  enforces it.
- The app must keep working with **any** GGUF model, not just the curated
  ones.
