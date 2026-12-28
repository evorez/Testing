---
name: root-cause-analysis
description: Establish evidence for why a failure happens, distinguish cause from symptom, and only then choose the fix. Use when a bug report, crash, wrong screenshot or failing check; the same symptom returns after an earlier fix; a failure whose cause is not obvious from the error text.
---

# Root Cause Analysis

## Purpose
Establish evidence for why a failure happens, distinguish cause from symptom, and only then choose the fix.

## When to use
- A bug report, crash, wrong screenshot or failing check.
- The same symptom returns after an earlier fix.
- A failure whose cause is not obvious from the error text.

## When to skip
- Skip when the request is casual conversation (Type A) or a pure question (Type B) and no engineering decision is actually being made.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `KNOWN_ISSUES.md`
- `app/__tests__/load-failures.test.tsx`
- `app/__tests__/downloader.test.ts`
- `app/__tests__/download-failures.test.ts`

## Step-by-step workflow
1. Reproduce or collect the concrete evidence first: message, screenshot, failing output.
2. List candidate causes and what evidence would separate them.
3. Bisect by layer: UI, store, engine, filesystem, network, provider.
4. Confirm the cause with a test or a measurement, not with a hunch.
5. Fix the cause, add regression coverage, and re-run the failing case.

## Engineering best practices
- Evidence before opinion: quote the file, command or measurement behind each claim.
- Smallest sufficient response: match depth to the request type (A-J).
- State assumptions explicitly when proceeding without asking.
- Separate verified facts, estimates and unknowns in every summary.

## Common failure patterns
- Fixing the symptom the user photographed instead of the mechanism behind it.
- Declaring victory from a unit test when the failure was on a real device.
- Repeating the identical failed fix (the loop rule: change strategy after evidence).
- Blaming the provider or the network without reading the response.

## Project-specific considerations
Worked example in this repo: the grey edge bar in device screenshots was traced by colour and position to the Android ScrollView indicator, then disabled on the affected screens with a regression test.

## Verification checklist
- The cause is demonstrated, not asserted.
- A regression test or device check covers the original failure.
- After three failed attempts on one cause, strategy changes and gets documented.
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
5. If evidence is unreachable (no device, no logs), record KNOWN_ISSUES entry, state what evidence is needed, and continue other independent work.
