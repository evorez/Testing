# SESSION_HANDOFF.md — where work stopped

Read this after any context compaction, restart or agent handoff,
then verify it against the actual repository (git log/status, file
contents) before continuing. Do not rely on conversation history
alone, and do not restart completed milestones.

## Current milestone

Permanent engineering system V1 installation (owner-authorized on
2026-12-28): the 13 project documents, 45 project skills, Claude Code
hooks, validator + tests and pipeline CI, installed on top of the
published v0.5.0 tree without changing application behaviour.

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

1. Owner-device verification of v0.5.0 (KI-002): Hub download + load,
   scroll-indicator bar gone, control feel, live cloud chat with the
   owner's own key, composer/keyboard. Screenshots close items.
2. Cloud model-loading UX improvement (KI-001): **NOTED ONLY** by
   explicit owner instruction ("Changes mat karna, sirf note kr").
   Auto-fetching models after key save and multi-model catalogue
   support require a fresh explicit go before any code changes.
3. Next release (v0.5.1) once fixes from (1) or (2) exist: new tag
   from a verified tree; published tags never move.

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

The engineering-system installation itself. Application source under
`app/` is untouched by this milestone (documentation, skills, hooks
and CI only), so the v0.5.0 runtime behaviour is unchanged. If git
status shows anything else dirty, treat it as foreign work: inspect
before touching, per source-protection rules in the pipeline.

## Next recommended action

After this handoff: confirm pipeline CI is green on the pushed
branch, present the installation report to the owner, and wait for
the device verification in pending item 1 (or an explicit go on
item 2). Do not start v0.5.1 fixes speculatively.
