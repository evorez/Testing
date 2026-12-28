# SESSION_HANDOFF.md — where work stopped

Read this after any context compaction, restart or agent handoff,
then verify it against the actual repository (git log/status, file
contents) before continuing. Do not rely on conversation history
alone, and do not restart completed milestones.

## Current milestone

V2 delivery. The owner's V2 master prompt (2026-12-28) is merged into
MASTER_SPEC.md (stable IDs EV-REQ-019..044, milestones P0–P11), and
the P1 opening-demo core has landed on the unreleased branch:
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

1. Owner-device verification (KI-002 plus V2 slice): Hub download +
   load, scroll-indicator bar gone, control feel, live cloud chat
   with the owner's own key, composer/keyboard — and the new
   opening-demo path on hardware: swipe/long-press to quote a
   reply, selection-quote a code block, header model switch with
   draft+quote intact, cloud preflight cancel (zero sends) and
   confirm (exactly one), tap sent quote to jump + highlight.
   Screenshots close items.
2. V2 P2 — Model Hub completion and reliable download/install
   (section 06/07 requirements in MASTER_SPEC) on top of the v0.4.1
   hardening.
3. V2 P3 — credential vault, full in-chat provider catalogues
   (pagination/cache/multi-model storage; this is KI-001, now
   explicitly authorized by the V2 prompt, superseding the earlier
   note-only direction), full preflight scopes and cost policy.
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
