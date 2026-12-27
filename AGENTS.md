# AGENTS.md

This repository is **Evorez Ai** — an offline, on-device AI chat app for
Android. React Native + llama.rn, no cloud, no API keys.

## Before you start

Read [`EXECUTION_PIPELINE.md`](EXECUTION_PIPELINE.md) and follow it for every
substantial task, from analysis through verified completion. It defines the
execution loop (understand → select method → analyze → execute → independent
review → verify → decide) and the core rules: evidence over assumptions,
correctness over speed, no fake completion.

The file also carries the project-specific rules that are easy to get wrong:
the Android release constraints, the skills that govern UI work, and the
verification gates.

## Quick map

| Path | What it is |
|---|---|
| `app/` | The React Native app |
| `app/src/llama/` | llama.cpp engine, model downloader, GGUF reader, HuggingFace client |
| `app/src/screens/` | Chat, Discover, Models, Settings |
| `app/src/components/` | Composer, MessageBubble, Drawer, ModelPickerSheet, Markdown |
| `app/src/theme/` | Design tokens and the light/dark themes |
| `app/patches/` | The llama.rn patch (SoC regex + thinking tags) |
| `app/scripts/` | CI helpers: native artifact verification, APK size report |
| `skills/` | Vendored design skills — read before changing the UI |
| `docs/BUILD_APK.md` | How to build the APK, and why it is 100 MB |

## Ground rules

- **Do not publish a release** or move the `v0.2.0` tag unless the user asks.
  The tag drives the release workflow.
- **Do not add native dependencies** without a way to run the Android build;
  there is no local Android SDK here, so the release workflow is the only
  build path and it cannot be dispatched from a feature branch.
- Keep the llama.rn patch applied to a pristine 0.13.1 — the test suite
  enforces it.
- The app must keep working with **any** GGUF model, not just the curated
  ones.
