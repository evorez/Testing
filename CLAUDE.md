# CLAUDE.md

Guidance for Claude Code (and any other agent) working in this repository.

## Read this first

[`EXECUTION_PIPELINE.md`](EXECUTION_PIPELINE.md) — the universal execution
pipeline this project runs on. Read it before every substantial task and
follow it from analysis through verified completion. It is also referenced from
[`AGENTS.md`](AGENTS.md).

The pipeline file carries the project-specific rules too:

- **UI and design work** is governed by the vendored skills in `skills/`
  (`ui-ux-pro-max` and `apple-design`). Read the relevant skill before
  changing anything the user can see.
- **Android releases** are built by CI from a `v*` tag. Do not move the
  `v0.2.0` tag or publish a release unless the user explicitly asks.
- **Verification gates**: `npx tsc --noEmit`, `npx eslint . --quiet`,
  `npx jest` — all from `app/`.

## The project in one paragraph

Evorez Ai is a fully offline AI assistant for Android. React Native 0.87 with
the new architecture; llama.rn 0.13.1 runs llama.cpp on the CPU; GGUF models
are downloaded from HuggingFace on first run (none are bundled in the APK);
`@dr.pogodin/react-native-fs` handles the filesystem; conversations and
settings persist through AsyncStorage. The app must work with *any* GGUF, not
only the curated catalog — the import path reads the real metadata out of the
file header.
