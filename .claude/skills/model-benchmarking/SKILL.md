---
name: model-benchmarking
description: Measure model performance like an engineer: named device, named model and quant, warmed cache, thermal state recorded, numbers reproducible. Use when claims about tokens per second or load time; choosing defaults for context, threads or recommended models; comparing quants or providers for the catalogue guidance.
---

# Model Benchmarking

## Purpose
Measure model performance like an engineer: named device, named model and quant, warmed cache, thermal state recorded, numbers reproducible.

## When to use
- Claims about tokens per second or load time.
- Choosing defaults for context, threads or recommended models.
- Comparing quants or providers for the catalogue guidance.

## When to skip
- Skip when no model, prompt, provider or generation path is touched by the request.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/llama/engine.ts`
- `app/src/llama/catalog.ts`
- `README.md`
- `TEST_REPORT.md`

## Step-by-step workflow
1. Fix the measurement conditions: device, model file, quant, context, threads, prompt.
2. Warm up, then measure at least three runs and report the spread, not one lucky run.
3. Record thermal state and battery conditions; sustained runs throttle.
4. Separate load time, first-token latency and steady generation rate.
5. Publish numbers with conditions attached, or label them estimates.

## Engineering best practices
- One path for prompts and history across local and cloud routing.
- Fail with the provider's or parser's own words where available.
- Protect the local-first promise: disclosure follows the route.
- Test failure states (no key, permission off, truncated, adapter) as first-class cases.

## Common failure patterns
- One cold run quoted as the speed.
- Comparing devices without naming them.
- Benchmarking while downloads or indexing run in the background.
- Inventing percentages or speeds that were never measured.

## Project-specific considerations
The project rule is blunt: estimated performance is never presented as measured performance. Device screenshots and timings from the owner's phone outrank any sandbox number.

## Verification checklist
- Every number carries device, model, quant and run count.
- Throttled results are reported as throttled, not hidden.
- Catalogue recommendations trace to measurements or are labelled guidance.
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
5. If measurement is impossible here, write the benchmark protocol and mark results pending device evidence.
