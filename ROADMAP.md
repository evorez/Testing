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

## Current milestone — V2 delivery (P0 audit done, P1 first slice landed)

The owner's V2 master prompt (2026-12-28) is merged into
MASTER_SPEC.md as the V2 requirement set (stable IDs, P0–P11
milestones, acceptance evidence per requirement). Delivery follows
ADR-010: V2 behaviour lands incrementally on the shipped React
Native stack first — no parallel rewrite, no duplicate app.

Done in the first slice: P0 audit (repo state re-verified, app gates
green, V2 merged into the spec) and the P1 opening-demo core —
quoted replies on both sides (swipe, long-press tray, accessibility
Reply / Reply-to-selection, byte-exact code and user-text selection),
snapshot quotes rendered inside replying cards with tap-to-jump and
highlight, quote-aware prompt assembly in the single runner, the
cloud send preflight showing exactly what leaves the device before
one consented send, assistant model labels, and bottom-only
auto-follow with a Latest chip. Verified by 14 new quote tests
(240 Jest tests total) and the preview check; device gesture/jump/
preflight feel is pending owner verification (KI-002).
Permanent engineering system V1 (previous milestone) is complete:
validator, skills, hooks and pipeline CI all green.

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
2. **V2 P2 — Model Hub and reliable download/install.** One indexed
   catalogue across Discover/Recommended/Installed/Downloads/Cloud/
   Favorites/Imported with official HF APIs, filters, fit ratings,
   and the persistent download queue of section 07. Builds directly
   on the v0.4.1 hardening; device download confirmation (KI-003)
   rides along with the first P2 device pass.
3. **V2 P3 — Vault, full in-chat model switching, cost preflight.**
   Keystore-backed credential storage, per-provider catalogue
   adapters (pagination/cache/partial errors), multi-model storage
   per provider, full preflight scopes and cost policy. The owner's
   V2 prompt explicitly authorizes this scope, superseding the
   earlier note-only direction on KI-001; implementation has not
   started yet.
4. **Next release** whenever a verified slice is ready to ship: new
   tag from a verified tree, never a moved published tag. The V2
   target remains 1.0.0 at P11; intermediate versions are assigned
   at release time.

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
