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

## Autonomous V2 continuation — 2026-12-27 (local commits, NOT pushed)

Owner instruction for this phase: continue P1–P11 locally, commit
incrementally, do NOT push / trigger CI / publish. All evidence
below is local gates only; Android compilation and device
verification remain pending (KI-002/KI-010) and are not claimed.

| Slice (commit) | New tests | Gates at slice |
|---|---|---|
| P1 completion `4317726` (stopped label, back-to-reply, drafts) | reply-context 7/7 | Jest 247 PASS |
| Audit+CI foundation `5a100f7` (32-section audit EV-REQ-045..050, llama.cpp pin b13679@3829b077 verified upstream, manual-only android.yml) | validator definition-semantics fix `175df4b` +3 pipeline tests | validator PASS 45 skills |
| P2-A integrity+fit `ae8f74b` | fit 6/6, download-verification 6/6 | Jest 259 PASS |
| P2-B picker search/virtualize `a9ab155` | model-picker +2 | Jest 261 PASS |
| P2-C favourites `0f1848d` | favourites 3/3 (incl. hub heart press → persisted) | Jest 264 PASS |
| P2-D download queue `bb5f70b` | download-queue 4/4 | Jest 268 PASS |
| P3-1 cloud catalogues `299f460` | cloud-catalog 6/6 (key never stored; Local Only zero-network) | Jest 274 PASS |
| P3-2 disclosure scopes `0aa2ff8` | quotes scope matrix 5/5 | Jest 279 PASS |
| P3-3 cost policy `a4a9820` | cloud-pricing 10/10 | Jest 289 PASS |
| P4-1 branches `12fb290` | branches 5/5 | Jest 294 PASS |
| P4-2 edit revisions `b874534` | edit-revisions 4/4 | Jest 298 PASS |
| P4-3 drawer search `468243a` | drawer-search 3/3 | Jest 301 PASS |
| P4-4 regenerate `e18e380` | regenerate 2/2 | Jest 303 PASS |
| P4-5 cross-chat quotes `a83a696` | cross-chat-quote 4/4 | Jest 307 PASS |
| P4-6 chat export `da9ff59` | export-chat 3/3 | Jest 310 PASS |
| P4-7 projects `9b9e54c` | projects 6/6 | Jest 316 PASS |
| P4-8 find in chat `6821fa3` | find-in-chat 3/3 | Jest 319 PASS |
| P5-1 perf profiles `006813e` | perf-profiles 8/8 | Jest 327 PASS |
| P5-2 benchmark `40dc9e4` | benchmark 7/7 | Jest 334 PASS |
| P5-3 answer stats `f0acad8` | answer-stats 4/4 | Jest 338 PASS |
| P5-4 model doctor `b90f962` | model-doctor 8/8 | Jest 346 PASS |
| P6-1 modes `2d87577` | modes 10/10 | Jest 356 PASS |
| P6-2 agent limits `66e897f` | agent-limits 3/3 | Jest 359 PASS |
| P6-3 citations `b298b79` | citations 6/6 | Jest 365 PASS |
| P6-4 agents `c9c4012` | agents 7/7 | Jest 372 PASS |
| P7-1 memory `cc6b2c7` | memory 8/8 | Jest 380 PASS |
| P7-2 documents `8bdd0a9` | documents 7/7 | Jest 387 PASS |
| P7-3 context meter `3f0f342` | context-meter 3/3 | Jest 390 PASS |
| P8-1+2 voice+images `f23f77d` | voice 8/8, images 13/13 | Jest 411 PASS |
| P8-3 dictation gate `c633a71` | voice 9/9 (consent both states) | Jest 412 PASS |

Final local gates for the phase: `tsc --noEmit` PASS,
`eslint` 0 errors, Jest **54 suites / 412 tests PASS**, preview
check **17 assertions PASS**, pipeline validator PASS, pipeline
tests **14/14 PASS**. Branch `arena/c31ed2f6-testing` is ahead of
the pushed `de90b0d` by these local commits only; no push, no CI
run, no release was triggered. Published release remains v0.5.0.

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

## Solid home UI pass (2026-12-28)

| Check | Outcome |
|---|---|
| `cd app && npm run typecheck` | PASS |
| `cd app && npx eslint . --quiet` | PASS (0 errors) |
| `cd app && npm test -- --runInBand --silent` | PASS — 57 suites / 429 tests |
| `cd preview && npm run check` | PASS — seven screens and solid-surface assertion |

The preview build retains the existing large-chunk and web
`useNativeDriver` fallback warnings. No physical-device frame-rate,
motion, reduced-motion, or iOS 27 measurement was available; see KI-011.
The initial local verification pass did not perform a release; the subsequent
`v0.5.1` GitHub release is tracked separately.

## Settings and local-data management pass (2026-12-28)

| Check | Outcome |
|---|---|
| `cd app && npm run typecheck` | PASS |
| `cd app && npm run lint -- --quiet` | PASS (0 errors) |
| `cd app && npm test -- --runInBand --silent` | PASS — 82 suites / 576 tests |
| `cd preview && npm run check` | PASS — seven screens, new Settings destinations, Appearance controls and material assertion |

The Settings hierarchy now keeps Assistant, Models, Personal, System and
About destinations separate. Appearance has persisted accent, text-size,
reduced-motion, low-performance and material controls. Backup export uses
an allowlisted, validated format; provider credential fields and local model
binaries are excluded. Restore is reviewed and confirmed before local stores
are replaced, and current provider records are preserved. Storage cleanup is
limited to explicitly confirmed app export files.

These are sandbox/Jest and rendered-preview results only. No physical-device
visual, file-picker, restore, storage-cleanup, motion or performance
verification was performed. The preview retains the existing large-chunk and
web `useNativeDriver` fallback warnings.

## Current UI/privacy/control pass (2026-12-28)

Branch: `arena/5553fdb3-evorez-ai` (working tree; no commit or push).

| Check | Outcome |
|---|---|
| `cd app && npm run typecheck` | PASS |
| `cd app && npm run lint -- --quiet` | PASS — 0 errors |
| `cd app && npm test -- --runInBand` | PASS — 83 suites / 602 tests |
| Backup suite | PASS — 22 tests, including mocked AES-GCM tamper rejection, unavailable-Keystore fail-closed writes, parser validation and credential scrubbing |
| Conversation menu/persistence suite | PASS — 8 tests, including persisted pin and active-delete reload |
| `cd preview && npm run check` | PASS — all seven screens and control assertions (rendered-markup count varies with live preview data) |
| Chromium preview captures | 13 PNGs in `delivery/screenshots/`; phone-sized Model sheet and Drawer, all three performance profiles, and privacy/backup states visually reviewed |

These are source, mocked-native, Jest and real Chromium-preview results. They
are not physical-device evidence. Real Android Keystore encryption/decryption,
file-picker export/import, restore on device, native motion, benchmark and APK
verification remain pending. No Java/Android SDK/adb/emulator was available;
no debug CI run, APK, release signing or publication was performed.
