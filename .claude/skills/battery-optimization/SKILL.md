---
name: battery-optimization
description: Keep battery cost deliberate: downloads, streaming and background work should finish promptly, stop when cancelled, and never spin idle. Use when long downloads or streams draining the phone; background behaviour questions; idle wakeups or polling loops in new code.
---

# Battery Optimization

## Purpose
Keep battery cost deliberate: downloads, streaming and background work should finish promptly, stop when cancelled, and never spin idle.

## When to use
- Long downloads or streams draining the phone.
- Background behaviour questions.
- Idle wakeups or polling loops in new code.

## When to skip
- Skip when there is no measurable cost being debated and no device evidence could be produced either way.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/llama/downloader.ts`
- `app/src/llama/cloud/client.ts`
- `app/src/agent/runner.ts`

## Step-by-step workflow
1. Audit every interval and watcher: the cloud abort watcher must clear on loadend, and similar loops must have an exit.
2. Downloads should resume or fail cleanly, not retry-spin.
3. Stop must actually cancel network and generation work.
4. Prefer event-driven progress (XHR progress, engine callbacks) over polling.
5. Measure drain only on device; in the sandbox, verify lifecycle logic by test.

## Engineering best practices
- Measure under named conditions before and after changing one variable.
- Cancellation must terminate real work, not just hide progress.
- No polling loop without an exit; no retry without a visible state.
- Label estimates as estimates, always.

## Common failure patterns
- A watcher interval that outlives its request.
- Retry loops without backoff or a user-visible state.
- Tokens arriving after Stop because cancellation only hid the UI.
- Background downloads the user forgot about.

## Project-specific considerations
The cloud client already demonstrates the pattern: a 150 ms abort watcher cleared on loadend. New long-lived work must show the same discipline in review.

## Verification checklist
- Cancellation paths are test-covered (cloud stop, download cancel).
- No polling loop lacks a termination condition.
- Battery claims are labelled unmeasured until device evidence exists.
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
5. If drain is reported without device data, list the exact measurements needed instead of guessing.
