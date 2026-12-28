# DECISIONS.md — architecture and product decisions

Append-only. Superseding a decision means adding a new entry that
references the old one; never rewrite history silently.

## ADR-001 — One unified Models section (2026, pre-v0.4.0)

- **Decision:** Models and Discover merge into a single Models tab
  containing on-device models, Hub discovery/download, import, and
  (since v0.5.0) configured cloud models under "In the cloud".
- **Why:** users look for "a model" in one place; whether it lives on
  the phone is a detail of where it runs. Initial state shows useful
  Hub content without requiring a search.
- **Consequences:** ordering by likes, exact size both ways, and name
  applies across the downloadable catalogue; cloud entries reuse the
  same card/picker machinery as local ones.

## ADR-002 — Independent Appearance and Material axes

- **Decision:** light/dark (Appearance) and solid/glass (Material)
  resolve independently through theme tokens + ThemeProvider.
- **Why:** forcing them into one mode made glass either unavailable
  in dark or illegible in light. AMOLED-grade dark surfaces are a
  hard requirement in both materials.
- **Consequences:** every visual change is checked in four
  combinations; contrast tests cover text on all surfaces.

## ADR-003 — Any-GGUF support via header metadata

- **Decision:** imported models derive architecture, quant, size and
  context from the GGUF header parser; the curated catalogue is a
  convenience, never a gate. Adapter (LoRA) files are detected and
  refused as base models.
- **Why:** the product promise is "any GGUF on your phone", and
  filenames/catalogue entries lie about arbitrary user files.
- **Consequences:** parser edge cases are first-class tests (gguf,
  imported-model suites); import errors name the specific problem.

## ADR-004 — One OpenAI-compatible cloud client, XHR streaming

- **Decision:** a single client serves all providers (presets differ
  only by base URL, headers and free-tier copy). Streaming reads XHR
  progress events because React Native fetch cannot expose a
  streaming body; cumulative response text is consumed incrementally.
- **Why:** every chosen provider speaks OpenAI chat-completions SSE;
  one correct client beats nine adapters. Whole-body reads duplicate
  tokens — learned and locked in by tests.
- **Consequences:** provider quirks are preset-level configuration,
  not code forks; error bodies are surfaced verbatim.

## ADR-005 — BYOK only; cloud permission gate + composer disclosure

- **Decision:** no embedded credentials, ever. Keys are user-entered,
  masked, stored on-device, sent only to their provider. Cloud sends
  require key + explicit cloud-model selection + the permission
  switch; the composer names the provider while a cloud model is
  selected. The switch defaults on purely for backward compatibility.
- **Why:** the app's core promise is local-first privacy. Compatibility
  defaults must never silently route data, so gating plus disclosure
  carries the safety weight instead of the default's value.
- **Consequences:** routing tests assert blocked cases (no key,
  permission off) as strongly as success cases.

## ADR-006 — Custom iOS controls over platform-native ones

- **Decision:** switches, sliders and segmented controls are custom
  components (51×31 tracked switch; layout-aware quantized slider;
  measured-in-row segmented capsule) rather than React Native's
  platform Switch/stepper patterns.
- **Why:** RN's Switch renders the Android design on Android; the
  owner mandated Apple-style controls, look and behaviour, sliders
  only (no steppers), and correct geometry that platform controls do
  not provide.
- **Consequences:** motion drivers are chosen per property (native for
  transforms, JS for colours — the native driver silently refuses
  colour animation); accessibility behaviour is ours to test, and is.

## ADR-007 — Tag-driven CI releases; published tags immutable

- **Decision:** releases build in CI from `v*` tags; published tags
  (v0.3.0, v0.4.0, v0.4.1, v0.5.0) never move. Fixes ship as new
  versions. There is no local Android SDK in the development sandbox,
  so the release workflow is the only native build path.
- **Why:** reproducible artifacts and honest provenance beat local
  builds nobody can repeat; moving a published tag rewrites what
  users already downloaded.
- **Consequences:** pre-publish cancellation + deliberate retarget is
  the legitimate recovery (used for v0.5.0); post-publish mistakes
  become the next minor/patch release.

## ADR-008 — Permanent engineering system V1 (2026-12-28)

- **Decision:** install the 13-document system (this file included),
  45 project skills under `.claude/skills/`, Claude Code hooks under
  `.claude/`, `scripts/verify_pipeline.py` + `tests/test_pipeline.py`,
  and pipeline CI — preserving the earlier pipeline core and vendored
  skills, and correcting stale statements (offline-only, v0.2.0 rule)
  rather than deleting history.
- **Why:** every future request must enter through one canonical
  workflow that survives sessions and context compaction, with skills
  loaded progressively and completion claims tied to evidence labels.
- **Consequences:** structural validation runs in CI on every PR;
  stack-mismatched skills (Kotlin, Compose, Room, NDK/JNI, vision,
  RAG) are honestly marked reference-only; hook enforcement is
  instruction-based fallback outside Claude Code until KI-004 closes.

## ADR-009 — Reuse vendored skills; project skills stay project-scoped

- **Decision:** `skills/ui-ux-pro-max`, `skills/apple-design` and
  `skills/phone-llm` remain the vendored authorities for their
  domains. The 45 new skills route to them where relevant and never
  claim to be official or built-in vendor skills.
- **Why:** falsely claiming provenance breaks trust and maintenance;
  the vendored data (design search, HIG guidance) is already curated
  and indexed in SKILLS_REGISTRY.md.
- **Consequences:** registry availability distinguishes Installed
  (project), Installed (vendored) and reference-only entries.

## ADR-010 — V2 delivery strategy: incremental on the shipped stack, native as a later migration (2026-12-28)

- **Context:** The V2 specification prescribes a native Kotlin /
  Jetpack Compose baseline (Room, DataStore, WorkManager, Keystore,
  NDK/CMake/JNI, upstream llama.cpp). The shipped, published app is
  React Native + llama.rn with 226 passing tests at v0.5.0. There is
  no Android SDK in the development sandbox, so a Kotlin build can
  only be verified through CI. V2 section 01 simultaneously requires
  preserving working features, avoiding a rewrite and duplicate
  implementations, and delivering the opening demonstration path in
  the first working slice.
- **Decision:** Deliver V2 behaviour incrementally on the existing
  stack first (P1 quoted replies and cloud preflight slice), reusing
  the runner, engine, cloud client and stores. Treat the native
  baseline as a subsequent migration milestone: it starts from a
  CI-verifiable native skeleton and reuses the data contracts proven
  here (stable message/quote ids, snapshot excerpts, route identity
  as configuration ID + exact model ID), replacing the shell
  module-by-module rather than by flag-day rewrite. Until that
  migration exists, stack-bound V2 items (Room migrations, Keystore
  storage, 16 KB native page checks) are recorded as gaps against
  the current implementation, not claimed.
- **Why:** a parallel native rewrite would duplicate every working
  feature, discard 240 tests of verified behaviour, and could not be
  compile-verified in this environment — the exact failure mode the
  anti-rewrite and no-fake-completion rules exist for.
- **Consequences:** MASTER_SPEC V2 requirements are behavioural and
  bind whichever stack ships them; IMPLEMENTATION_STATUS labels the
  native baseline as not started (KI-010) instead of implied.

## ADR-011 — Quote storage contract: snapshot excerpt + source reference (2026-12-28)

- **Decision:** A quote stores both an immutable excerpt snapshot
  (the exact approved text, including whitespace) and a separate
  sourceMessageId reference. Prompt assembly formats the excerpt
  once, inside the user's turn, as attributed quoted context. Edits
  to the source never rewrite the snapshot; deletion of the source
  makes jump-to-source report unavailable instead of guessing.
- **Why:** V2 section 16 requires both exactness at send time and
  restorability of provenance later; a live index-based link gives
  neither (indices shift, edits rewrite history).
- **Consequences:** wireContentFor is the single formatting point for
  stored user messages; backup scope must include quote references
  and snapshots (tracked under the backup requirement, P10).
