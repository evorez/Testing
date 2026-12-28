---
name: memory-optimization
description: Keep the app inside phone memory budgets: model weights, KV cache, download staging and image assets all accounted before they are allocated. Use when OOM or killed-during-load reports; context size or model-choice guidance; download staging and copy paths in the filesystem layer.
---

# Memory Optimization

## Purpose
Keep the app inside phone memory budgets: model weights, KV cache, download staging and image assets all accounted before they are allocated.

## When to use
- OOM or killed-during-load reports.
- Context size or model-choice guidance.
- Download staging and copy paths in the filesystem layer.

## When to skip
- Skip when there is no measurable cost being debated and no device evidence could be produced either way.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/llama/engine.ts`
- `app/src/llama/downloader.ts`
- `app/src/llama/fs.ts`
- `app/__tests__/load-failures.test.tsx`

## Step-by-step workflow
1. Budget honestly: file size plus KV cache for the chosen context plus runtime overhead.
2. Run the memory preflight before load and refuse with a helpful message instead of crashing.
3. Stage downloads uniquely and verify output before publishing a model file.
4. Clean up staging and partial files on failure paths.
5. Test failure behaviour with the load-failure and download-failure suites.

## Engineering best practices
- Measure under named conditions before and after changing one variable.
- Cancellation must terminate real work, not just hide progress.
- No polling loop without an exit; no retry without a visible state.
- Label estimates as estimates, always.

## Common failure patterns
- Shared staging paths racing between downloads (the device ENOENT class of bug).
- Accepting a truncated file because the progress bar finished.
- Large contexts as the silent default for big quants.
- Retaining contexts across model switches.

## Project-specific considerations
Keeps with history: unique staging, de-duplication, output verification and a copy fallback were built after a raw ENOENT reached the owner on device. The fix is test-verified; device re-confirmation remains tracked until the owner retries a Hub download.

## Verification checklist
- Preflight and failure messages match test expectations.
- Download staging is unique per attempt and verified after write.
- No partial file can masquerade as a complete model.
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
5. If memory numbers are estimates, label them estimates in code comments and docs.
