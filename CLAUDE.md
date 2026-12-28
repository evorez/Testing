# CLAUDE.md

Guidance for Claude Code (and any other agent) working in this repository.

## Read this first

[`EXECUTION_PIPELINE.md`](EXECUTION_PIPELINE.md) — the universal execution
pipeline this project runs on. Read it before every substantial task and
follow it from analysis through verified completion. It is also referenced from
[`AGENTS.md`](AGENTS.md).

The pipeline file carries the project-specific rules too:

- **Mandatory entry (every request):** classify the request (types A–J in
  the pipeline), check the relevant status docs, and load only the
  applicable skills from `SKILLS_REGISTRY.md`. Casual messages stay
  lightweight; question-only requests never modify code. Claude Code
  sessions get this injected automatically by the hooks in `.claude/`
  (see `.claude/hooks/README.md`); everywhere else these files are the
  instruction-based fallback.
- **Recover state from files, not memory:** `SESSION_HANDOFF.md` (where
  work stopped), `IMPLEMENTATION_STATUS.md` (what is verified vs pending),
  `ROADMAP.md` (next authorized work), `KNOWN_ISSUES.md` (blockers).
  Verify recorded state against the actual repository before continuing.
- **UI and design work** is governed by the vendored skills in `skills/`
  (`ui-ux-pro-max` and `apple-design`) plus the project skills in
  `.claude/skills/`. Read the relevant skill before changing anything the
  user can see.
- **Android releases** are built by CI from a `v*` tag. Published tags
  (`v0.3.0`, `v0.4.0`, `v0.4.1`, `v0.5.0`) are immutable: never move or
  replace them. New fixes ship as a new version. Do not publish a release
  unless the user explicitly asks.
- **Verification gates**: `npx tsc --noEmit`, `npx eslint . --quiet`,
  `npx jest` — all from `app/` — plus
  `python3 scripts/verify_pipeline.py` and
  `python3 -m unittest discover -s tests` from the repository root
  whenever the engineering-system files themselves change.

## The project in one paragraph

Evorez Ai is a local-first AI assistant for Android. React Native 0.87 with
the new architecture; llama.rn 0.13.1 runs llama.cpp on the CPU; GGUF models
are downloaded from HuggingFace on first run (none are bundled in the APK);
`@dr.pogodin/react-native-fs` handles the filesystem; conversations and
settings persist through AsyncStorage. Since v0.5.0 the app can also talk to
bring-your-own-key cloud providers (OpenAI-compatible) when the user sets one
up and picks a cloud model; local models never leave the device either way.
The app must work with *any* GGUF, not only the curated catalog — the import
path reads the real metadata out of the file header. Current milestone and
pending device verification live in `IMPLEMENTATION_STATUS.md` and
`SESSION_HANDOFF.md`, not in this file.
