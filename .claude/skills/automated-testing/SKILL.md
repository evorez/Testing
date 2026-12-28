---
name: automated-testing
description: Keep the Jest suite and preview check trustworthy: fast, deterministic, polling-based waits, and assertions that describe behaviour a user can see. Use when adding or fixing any test; flaky timing failures; new screens, controls or providers needing coverage.
---

# Automated Testing

## Purpose
Keep the Jest suite and preview check trustworthy: fast, deterministic, polling-based waits, and assertions that describe behaviour a user can see.

## When to use
- Adding or fixing any test.
- Flaky timing failures.
- New screens, controls or providers needing coverage.

## When to skip
- Skip only the heavy parts for trivial doc-only edits; the validator and a diff read still apply.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/package.json`
- `app/__tests__/cloud-providers.test.ts`
- `app/__tests__/ios-controls.test.tsx`
- `preview/scripts/check.mjs`

## Step-by-step workflow
1. Prefer the smallest test that proves the behaviour (unit for parsers and clients, render tests for screens).
2. Use polling waits over fixed sleeps; the suite was hardened this way after timing flakes.
3. Mock at the native boundary (RNFS, llama, XHR) and assert user-visible outcomes.
4. Keep the preview check in sync when screens or controls change.
5. Run the focused suite, then the full suite, and quote real counts.

## Engineering best practices
- Green means the cited command actually ran and passed.
- Regression tests are named for the user-visible failure.
- Counts and versions are regenerated, never carried forward.
- Blocked verification is reported as blocked, with the exact unblocker named.

## Common failure patterns
- Fixed sleeps that flake under load.
- Assertions on internals that break during refactors without protecting behaviour.
- Mock scoping bugs that leak calls between tests (reset in beforeEach).
- Calling Jest's missing matchers without checking this Jest version supports them.

## Project-specific considerations
Current gate: 26 suites and 226 tests at v0.5.0, plus a 17-assertion preview check. Counts in docs must be regenerated from real runs, never carried forward by habit.

## Verification checklist
- New behaviour has a test that fails without the change.
- Full suite green with counts quoted from actual output.
- Preview check green when UI surfaces changed.
- Applicable pipeline gates were run and each is honestly PASS, FAIL, BLOCKED or NOT APPLICABLE.

## Expected evidence
- Commands actually run with their outcomes (counts quoted from output, not memory).
- Diff summary of files changed, or an explicit no-change statement for question-only work.
- Remaining unverified behaviour named plainly, with the device or CI evidence that would close it.

## Completion criteria
- The requested outcome works through the real application path, not a stub or simulation.
- Relevant tests pass and no requested functionality was removed to get green.
- Documentation that describes the change was updated in the same pass.

## Failure recovery procedure
1. Read the actual failure output before changing anything.
2. Reconsider the assumption the failure disproves; select an additional skill if the cause sits in another domain.
3. Revise the approach and re-run verification. Do not repeat the identical failed action.
4. After three unsuccessful attempts on the same root cause, do a deeper diagnosis and change strategy.
5. If a test cannot run in this environment (for example a headless browser), say so and cover the layer that can run.
