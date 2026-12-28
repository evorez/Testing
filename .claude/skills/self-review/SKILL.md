---
name: self-review
description: Review the complete diff with fresh eyes against the original request before claiming completion: correctness, integration, dead code, edge cases, security, privacy and maintainability. Use when every implementation request, after verification runs; before committing or publishing anything; when the fix grew beyond the original request.
---

# Self Review

## Purpose
Review the complete diff with fresh eyes against the original request before claiming completion: correctness, integration, dead code, edge cases, security, privacy and maintainability.

## When to use
- Every implementation request, after verification runs.
- Before committing or publishing anything.
- When the fix grew beyond the original request.

## When to skip
- Skip when the request is casual conversation (Type A) or a pure question (Type B) and no engineering decision is actually being made.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `EXECUTION_PIPELINE.md`
- `TEST_REPORT.md`
- `IMPLEMENTATION_STATUS.md`

## Step-by-step workflow
1. Read the diff as a reviewer who did not write it.
2. Check each original requirement off against evidence, not intention.
3. Look for dead code, missing integration, unhandled failure states and resource leaks.
4. Re-check security and privacy: keys, prompts leaving the device, stored data.
5. Fix what the review finds, then re-run the affected checks.

## Engineering best practices
- Evidence before opinion: quote the file, command or measurement behind each claim.
- Smallest sufficient response: match depth to the request type (A-J).
- State assumptions explicitly when proceeding without asking.
- Separate verified facts, estimates and unknowns in every summary.

## Common failure patterns
- Reviewing only the files you meant to change and missing a side effect.
- Letting a comment or test name claim behaviour the code does not have.
- Leaving provisional glyphs, stubs or debug paths in shipped code.
- Marking a gate passed because a related check passed.

## Project-specific considerations
Catches in this repo's history include a slider fill overshooting the knob, a segmented capsule measured against the wrong edge, and a switch asking the native driver to animate a colour it cannot animate. Small geometry and driver details are exactly what self-review exists for.

## Verification checklist
- Diff read end to end; unintended changes removed.
- Gate table in the final report matches reality (PASS, FAIL, BLOCKED or NOT APPLICABLE).
- Verification re-run after review fixes.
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
5. If the review finds a defect outside the original scope, fix it when it is small and related; otherwise record it in KNOWN_ISSUES and report it, do not silently expand scope.
