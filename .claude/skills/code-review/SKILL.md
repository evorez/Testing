---
name: code-review
description: Review changes as the owner would experience them: diff first, behaviour second, style last, with security and privacy checked before approval language. Use when before any commit or release; reviewing contributor or upstream patches; the final-review step of the master loop.
---

# Code Review

## Purpose
Review changes as the owner would experience them: diff first, behaviour second, style last, with security and privacy checked before approval language.

## When to use
- Before any commit or release.
- Reviewing contributor or upstream patches.
- The final-review step of the master loop.

## When to skip
- Skip only the heavy parts for trivial doc-only edits; the validator and a diff read still apply.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `EXECUTION_PIPELINE.md`
- `DECISIONS.md`
- `TEST_REPORT.md`

## Step-by-step workflow
1. Read the full diff, including files you did not intend to touch.
2. Check the original request line by line against the diff.
3. Hunt dead code, stale comments, provisional glyphs and debug paths.
4. Check failure states: offline, wrong key, cancelled, truncated, permission off.
5. Confirm verification evidence exists for every claim in the summary.

## Engineering best practices
- Green means the cited command actually ran and passed.
- Regression tests are named for the user-visible failure.
- Counts and versions are regenerated, never carried forward.
- Blocked verification is reported as blocked, with the exact unblocker named.

## Common failure patterns
- Approving on a green checkmark without reading the diff.
- Missing a second-order effect in persistence or restore paths.
- Style nits crowding out a behavioural defect.
- Letting scope quietly expand beyond the request.

## Project-specific considerations
The pipeline's final review is a fresh pass independent of the implementation plan. Several shipped defects (slider fill geometry, segmented alignment, native-driver colour) were exactly the class this step exists to catch.

## Verification checklist
- Review findings are fixed or recorded as known issues.
- Gate table matches evidence.
- Nothing claimed verified without a run behind it.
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
5. If the review uncovers a related small defect, fix it in scope; if it is large, record and report rather than expanding silently.
