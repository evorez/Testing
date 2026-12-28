# ROADMAP.md — Evorez Ai milestones

Ordered by authorization, not enthusiasm. "Next" always means the
highest-priority item the owner has actually authorized; noted-only
items wait for an explicit go.

## Delivered

| Milestone | State | Notes |
|---|---|---|
| v0.3.0 | Published | Earlier offline GGUF chat baseline. Immutable. |
| v0.4.0 | Published | Unified Models section (Hub discovery with likes/sizes/sorting, import), independent Appearance/Material axes, floating glass chrome, keyboard work. Immutable. |
| v0.4.1 | Published | Download/load/import hardening after on-device ENOENT: unique staging, de-duplication, verification, copy fallback, adapter detection, memory preflight. Immutable. |
| v0.5.0 | Published 2026-12-28 | Full iOS-style redesign (grouped Settings, custom switch/slider/segmented controls, enlarged composer), Android scroll-indicator removal, BYOK cloud providers (FreeModel, OpenRouter, Gemini, Groq, HF Router, NVIDIA, Cloudflare, Cerebras, custom) with XHR/SSE streaming, cloud models in Models and the picker, composer provider disclosure. Immutable. |

## Current milestone — Permanent engineering system V1

Install the repository-level system defined by the owner (this change):
the 13 project documents, 45 project skills, Claude Code hooks,
validator plus tests, and pipeline CI — preserving all existing code,
the vendored skills and the earlier pipeline core. Finish condition:
validator and pipeline tests green in CI, app gates still green, this
roadmap and the handoff updated with the real outcome. Closing that
condition is recorded in `IMPLEMENTATION_STATUS.md`, not rewritten
here.

## Next authorized steps (in order)

1. **Owner device verification pass** for v0.5.0 (the release is
   published; verification is the remaining evidence gap):
   Hub download completes and the model loads; scroll-indicator bar
   gone on Chat/Models/Settings; switch/slider/segmented feel;
   composer and keyboard behaviour; CloudScreen flow with the owner's
   own key (Test connection → pick model → Save → chat), including a
   FreeModel or OpenRouter free model. Screenshots back from the
   device close these items; until then they stay IMPLEMENTED, not
   VERIFIED, in `IMPLEMENTATION_STATUS.md`.
2. **Cloud model-loading UX improvement — NOTED ONLY.** Owner
   instruction on record: "Changes mat karna, sirf note kar." Scope
   when approved: fetching models automatically after key save/test
   instead of requiring a manual Test connection tap, and listing all
   of a provider's models in the catalogue instead of storing one
   selected model per provider. Requires an explicit owner go before
   any code changes. Tracked as KI-001 in `KNOWN_ISSUES.md`.
3. **v0.5.1** — the next version whenever step 1 or 2 produces fixes:
   new tag from a verified tree, never a moved v0.5.0 tag.

## Later candidates (not authorized yet)

- OS-keystore-backed storage for provider API keys (evaluation first;
  migration must preserve existing keys). See the secure-storage skill.
- Multimodal/vision evaluation against the pinned llama.rn's verified
  support and phone memory budgets. See the multimodal-ai skill.
- Retrieval/memory features, only with an offline-first design. See
  the rag-memory skill.
- A manual-trigger or local Android build path, if the owner ever
  wants builds without tags (release workflow currently cannot be
  dispatched from a feature branch).

## Standing rules

- Published releases are never replaced (see MASTER_SPEC EV-REQ-014).
- Device screenshots outrank sandbox renderings for visual and window
  behaviour; every device-found defect gets a regression test.
- Counts (tests, assertions, bytes) are regenerated from real runs at
  release time and written into TEST_REPORT.md from that output.
