# TEST_REPORT.md — verification evidence

Evidence is recorded exactly as produced. Structural validation of
the engineering system is reported separately from application
runtime evidence and is never presented as proof the app works.

## Evidence index

- App gates and suites: `app/package.json`
- Pipeline validator: `scripts/verify_pipeline.py`
- Pipeline behaviour tests: `tests/test_pipeline.py`
- Pipeline CI: `.github/workflows/pipeline.yml`
- App CI: `.github/workflows/ci.yml`
- Release workflow: `.github/workflows/release.yml`
- Preview assertions: `preview/scripts/check.mjs`
- Native artifact verification: `app/scripts/verify-native-artifacts.js`
- APK size report: `app/scripts/apk-size-report.js`
- Example project skill: `.claude/skills/cloud-api-integration/SKILL.md`

## v0.5.0 release evidence (2026-12-28)

From the published release run 52245317538 (all three jobs success):

| Check | Outcome |
|---|---|
| Typecheck, lint and test | PASS (26 Jest suites, 226 tests) |
| Verify published native artifacts | PASS |
| Build release APK | PASS |
| Published assets | Evorez.Ai.apk 109,146,083 bytes + apk-verification.md |
| Preview check (real screens, 17 assertions) | PASS at release tree |

Device evidence at release time: keyboard avoidance had been
device-confirmed in an earlier build. The v0.5.0 redesign, cloud chat
with a live key, Hub download completion, and scroll-indicator
removal were not yet device-confirmed (see KNOWN_ISSUES KI-002).

## Engineering-system installation evidence (2026-12-28)

Filled from the actual runs performed while installing this system.
Commands are quoted; outcomes are copied from their output.

| Check | Command | Outcome |
|---|---|---|
| Pipeline structure | python3 scripts/verify_pipeline.py | PASS — "45 skills, 0 warning(s)", exit 0 |
| Validator + hook tests | python3 -m unittest discover -s tests -v | PASS — 11 tests OK (validator behaviour, duplicate/missing detection, all four hooks) |
| TypeScript | npx tsc --noEmit (app/) | PASS |
| Lint | npx eslint . --quiet (app/) | PASS |
| Jest full suite | npx jest (app/) | PASS — 26 suites, 226 tests |
| Preview assertions | npm run check (preview/) | PASS — 17 assertions |
| Hook direct invocation | JSON payloads piped into each hook in .claude/hooks/ | PASS — UserPromptSubmit and SessionStart inject context (handoff excerpt present); PostToolUse blocks a deliberately broken Python file and allows a valid one; Stop blocks once on a dirty tree and allows on stop_hook_active (no loop) |

| Pipeline CI (validator + tests) | GitHub Actions run 52256155235 on commit 47a622d | PASS |
| App CI (typecheck/lint/Jest) | GitHub Actions run 52256155147 on commit 47a622d | PASS |

Live Claude Code session behaviour (event firing inside the editor)
is NOT covered by the rows above; see KI-004 in KNOWN_ISSUES.md.

## V2 P1 first slice evidence (2026-12-28)

Quoted replies end-to-end (swipe/long-press/accessibility reply,
selection excerpts, snapshot storage, once-only prompt assembly,
jump-to-source logic, cloud preflight builder) on the existing
React Native stack per ADR-010.

| Check | Command | Outcome |
|---|---|---|
| Quotes suite | npx jest __tests__/quotes.test.tsx (app/) | PASS — 14 tests (snapshot vs later edits, byte-exact selection incl. code whitespace, clamping, once-only attributed assembly for cloud, jump target found/missing, preflight parts with no secrets, card accessibility actions, composer chip removal) |
| TypeScript | npx tsc --noEmit (app/) | PASS |
| Lint | npx eslint . --quiet (app/) | PASS |
| Jest full suite | npx jest (app/) | PASS — 27 suites, 240 tests |
| Preview assertions | npm run check (preview/) | PASS — 17 assertions |

Not covered by the rows above (honestly pending, see
IMPLEMENTATION_STATUS.md): swipe/long-press feel and jump scrolling
on a real device, RN 0.87 prose-selection limits (KI-009), live
provider behaviour with a real key, and the native Kotlin baseline
(KI-010).

## Standing verification menu (by change type)

- TypeScript/logic: `npx tsc --noEmit`, `npx eslint . --quiet`,
  `npx jest` from the app directory.
- UI/screens: the preview check above, plus the relevant Jest suite;
  device screenshots for anything window- or pixel-level.
- Cloud client: cloud-providers and cloud-chat suites, plus a live
  owner-key chat on device before any "works" claim.
- Native/release: tag-driven release workflow only; read its
  verification report artifact before publishing language is used.
- Engineering-system files: the validator and pipeline tests rows
  above, also enforced by pipeline CI on every pull request.
