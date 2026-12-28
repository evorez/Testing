# SESSION_HANDOFF.md — where work stopped

Read this after any context compaction, restart or agent handoff,
then verify it against the actual repository (git log/status, file
contents) before continuing. Do not rely on conversation history
alone, and do not restart completed milestones.

## Current milestone

V2 delivery. The owner's V2 master prompt (2026-12-28) is merged into
MASTER_SPEC.md (stable IDs EV-REQ-019..050 after the 32-section
audit, milestones P0–P11), and the P1 opening-demo core has landed
on the unreleased branch:
quoted replies (swipe/long-press/accessibility, byte-exact code and
user-text selections, snapshot storage, tap-to-jump with highlight),
quote-aware prompt assembly in the single runner, the cloud
preflight preview for quoted sends, assistant model labels, and
bottom-only auto-follow with a Latest chip. Delivery strategy for
the native-Kotlin baseline is ADR-010 (incremental on the shipped
React Native stack; native migration as a later CI-verified
milestone). Permanent engineering system V1 (previous milestone) is
complete and green in CI.

## Working state

- Branch: `arena/c31ed2f6-testing` (base commit 7aebbf4 of main;
  PR #1 open against main).
- Last verified application implementation: commit 2d8d911
  ("The README counts and the note about the composer"), tagged and
  published as **v0.5.0** on 2026-12-28.
- Last successful release build: workflow run 52245317538 — all jobs
  green; Evorez.Ai.apk 109,146,083 bytes plus apk-verification.md.
- App gates at v0.5.0: TypeScript PASS, ESLint PASS, Jest
  26 suites / 226 tests PASS, preview 17 assertions PASS.
- V2 P1 slice gates (2026-12-28, this branch): TypeScript PASS,
  ESLint PASS, Jest 27 suites / 240 tests PASS (14 new quote tests),
  preview 17 assertions PASS. Not yet in any published tag.
- Engineering-system installation re-verified the same gates locally
  on 2026-12-28 (all PASS, same counts) plus: pipeline validator
  PASS (45 skills, 0 warnings), pipeline tests 11/11 PASS, hooks
  verified by direct invocation. On the pushed installation commit
  (47a622d) both PR checks went green: pipeline validation
  (run 52256155235) and app CI typecheck/lint/test
  (run 52256155147).
- This installation commit is the new HEAD; confirm with git log
  rather than trusting this line blindly.

## Pending requirements (in priority order)

0. **Local-only continuation (2026-12-27):** per the owner's
   autonomous-development instruction, P1 was completed and
   P2 (fit, integrity, picker search/virtualization, favourites,
   persistent download queue) plus P3 slices 1–2 (per-provider
   cloud catalogues, disclosure scopes) were built as LOCAL
   commits on this branch: 4317726, 5a100f7, ae8f74b, a9ab155,
   0f1848d, 175df4b, bb5f70b, 299f460, 0aa2ff8, a4a9820, 12fb290,
   b874534, 468243a, e18e380, a83a696, da9ff59, 9b9e54c, 6821fa3
   (+ docs syncs). P8 (voice/images): f23f77d, c633a71.
   Since then (same autonomous instruction): PR #1 merged to main
   (6b07c5b). Commits 15920c9 (vision), f02285e (CI fix), 0fd5a19
   (embeddings), 345742c (conversation mode + jcenter patches),
   06416d1 (presets), 32bf110 (templates+slash), 30d52f8 (voice
   gradle patches), 1d4c1eb (contrast audit token fixes),
   1d9c895 (storage+readiness), 5da582b (temporary sessions),
   35ccd0a (per-model overrides+stops), 6c21241 (Ask agent).
   Gates at HEAD: tsc PASS, eslint 0 errors, Jest 453 PASS,
   preview 17 PASS, validator PASS, pipeline tests 14/14.
   Android runs: 52275202696 SUCCESS (gradle patches).
   52279160493 + 52279961420 FAILED at Metro bundling
   (asmcrypto require('crypto') static resolve) — the lesson:
   Jest-green ≠ bundle-green; fixed via metro.config.js crypto
   stub (metro/empty.js), bundle verified locally.
   **52283101898 SUCCESS from 28af6ff** — all steps green incl.
   new Kotlin modules and the aapt2 launchable-activity smoke;
   artifact evorez-ai-manual-apk 60,557,827 B id 18046851553.
   That APK is the fresh build from the latest app code (only
   docs changed after). Artifact bytes cannot be downloaded
   inside the sandbox (blob host outside allowlist) — CI
   verified contents server-side. Gates at HEAD: Jest 494 PASS.
   Remaining: P8 remainders (whisper.cpp, share intents/OCR,
   image gen), P9 remainders (settings search 040.3, panel
   collapsibles), P10/P11 slices, device verification. Vault
   (EV-REQ-027) still blocked on native/Keystore (KI-010).
1. Owner-device verification (KI-002 plus V2 slice): Hub download +
   load, scroll-indicator bar gone, control feel, live cloud chat
   with the owner's own key, composer/keyboard — and the new
   opening-demo path on hardware: swipe/long-press to quote a
   reply, selection-quote a code block, header model switch with
   draft+quote intact, cloud preflight cancel (zero sends) and
   confirm (exactly one), tap sent quote to jump + highlight.
   Screenshots close items.
2. V2 P2 remainder — range-resume only with matching validators
   (native append unverifiable locally), Wi-Fi-only confirmations,
   ETA/notifications, hub filters parity (section 06/07 residuals
   in the MASTER_SPEC audit).
3. V2 P3 remainder — credential vault (EV-REQ-027, blocked on
   native/Keystore milestone, KI-010), catalogue pagination +
   stale labelling, cost policy (Free Models Only, daily limits,
   cost dashboard), Cloud Only/Hybrid/Manual modes.
4. Next release once a verified slice is ready: new tag from a
   verified tree; published tags never move. V2 target is 1.0.0 at
   P11 per the spec header.

## Known failures and blockers

- KI-001 cloud model-loading UX gap (above).
- KI-002 device verification pending for the v0.5.0 redesign/cloud.
- KI-003 Hub download ENOENT fix is test-verified, device-unconfirmed.
- KI-004 hooks not live-verified in a real Claude Code session (no
  Claude CLI in the sandbox; docs fetch blocked).
- KI-005 no headless Chromium; visual regression is assertion-based.
- KI-006 keyboard activity-exit behaviour unverified.
- KI-007 back-chevron icon geometry wants a visual review on device.
- KI-008 provider free tiers drift over time; copy is a snapshot.
- KI-009 assistant prose selection capture is platform-limited in
  RN 0.87 (code/user selections are byte-exact via TextInput).
- KI-010 native Kotlin baseline not started; no Android SDK here,
  so native compilation is CI-only (ADR-010 strategy).

Full text and unblockers: `KNOWN_ISSUES.md`.

## Relevant source locations

- Entry rules: `CLAUDE.md`, `AGENTS.md`, `EXECUTION_PIPELINE.md`
- Skills: `SKILLS_REGISTRY.md`, `.claude/skills/`, vendored `skills/`
- Hooks: `.claude/settings.json`, `.claude/hooks/`
- Validation: `scripts/verify_pipeline.py`, `tests/test_pipeline.py`,
  `.github/workflows/pipeline.yml`
- Product: `MASTER_SPEC.md`, `ARCHITECTURE.md`, `DECISIONS.md`
- App code: `app/src/screens/`, `app/src/components/`,
  `app/src/store/`, `app/src/llama/` (+ `cloud/`), `app/src/theme/`
- Evidence: `TEST_REPORT.md`, `IMPLEMENTATION_STATUS.md`, `CHANGELOG.md`

## Unfinished changes at handoff time

The V2 P1 slice described above (application changes under app/ plus
spec/docs sync). The cancelled v0.5.1 duplicate-APK prepare commit
was reverted (9958739) and its unpublished tag deleted when the
owner redirected to the V2 prompt; v0.5.0 remains the last published
release. If git status shows anything else dirty, treat it as
foreign work: inspect before touching, per source-protection rules
in the pipeline.

## Next recommended action

After this handoff: confirm CI is green on the pushed P1 slice,
present the Hinglish report to the owner, and continue to P2 — or
first take the owner's device screenshots for pending item 1 if
they arrive. Do not start the native skeleton (KI-010) or P3
catalogue work speculatively ahead of P2 ordering without owner
direction.
