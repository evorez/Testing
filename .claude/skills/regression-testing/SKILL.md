---
name: regression-testing
description: Turn every found defect into a permanent guard: a test named for the failure, in the suite that owns the layer, before the fix is called done. Use when any bug fix, especially device-reported ones; refactors touching engine, cloud client, controls or theme; release candidates.
---

# Regression Testing

## Purpose
Turn every found defect into a permanent guard: a test named for the failure, in the suite that owns the layer, before the fix is called done.

## When to use
- Any bug fix, especially device-reported ones.
- Refactors touching engine, cloud client, controls or theme.
- Release candidates.

## When to skip
- Skip only the heavy parts for trivial doc-only edits; the validator and a diff read still apply.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/__tests__/load-failures.test.tsx`
- `app/__tests__/download-failures.test.ts`
- `app/__tests__/scroll-indicator.test.tsx`
- `app/__tests__/ios-controls.test.tsx`

## Step-by-step workflow
1. Reproduce the failure in a test first where the layer allows it.
2. Name the test for the user-visible failure, not the implementation detail.
3. Fix, then watch the new test pass and the full suite stay green.
4. Stress-run timing-sensitive suites when flakes were part of the history.
5. Keep the device-found list visible in KNOWN_ISSUES until the owner re-confirms on hardware.

## Engineering best practices
- Green means the cited command actually ran and passed.
- Regression tests are named for the user-visible failure.
- Counts and versions are regenerated, never carried forward.
- Blocked verification is reported as blocked, with the exact unblocker named.

## Common failure patterns
- A fix with no guard, regressing next release.
- Weakening an assertion to make the suite green (forbidden by the pipeline).
- Deleting a regression test during a refactor.
- Declaring a device bug fixed from a unit test alone.

## Project-specific considerations
House examples: scroll-indicator absence on Chat, Models and Settings; slider fill stopping at the knob centre; adapter imports refused at Load; cloud Stop actually aborting.

## Verification checklist
- Each fixed defect has a named regression test.
- Full suite green after the fix.
- Device re-confirmation tracked separately from test-green.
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
5. If a defect cannot be unit-tested (pure window behaviour), record the device check as pending instead of a fake test.
