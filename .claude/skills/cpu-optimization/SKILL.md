---
name: cpu-optimization
description: Optimize inference and app CPU use from measurements: thread counts, context work and background tasks sized to modest phone silicon. Use when slow token generation or hot, throttling phones; thread or context defaults under discussion; background download or indexing cost.
---

# CPU Optimization

## Purpose
Optimize inference and app CPU use from measurements: thread counts, context work and background tasks sized to modest phone silicon.

## When to use
- Slow token generation or hot, throttling phones.
- Thread or context defaults under discussion.
- Background download or indexing cost.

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
- `app/src/store/settings.ts`
- `README.md`

## Step-by-step workflow
1. Measure first: tokens per second and load time under named conditions.
2. Tune thread count against the device class the catalogue targets, not the flagship.
3. Keep downloads and parsing off the interaction path where the platform allows.
4. Watch thermal state: sustained load invalidates short benchmarks.
5. Change one variable at a time and re-measure.

## Engineering best practices
- Measure under named conditions before and after changing one variable.
- Cancellation must terminate real work, not just hide progress.
- No polling loop without an exit; no retry without a visible state.
- Label estimates as estimates, always.

## Common failure patterns
- More threads assumed better on every SoC.
- Benchmarks during thermal throttle quoted as steady-state.
- Busy work on the JS thread during streaming.
- Optimizing a path generation never takes.

## Project-specific considerations
llama.rn runs llama.cpp on CPU here; recommendations in README are guidance labelled as such unless measured on the owner's device class.

## Verification checklist
- Measurements name device, model, quant and thermals.
- A/B results decide the default, one variable at a time.
- Regression tests still pass after engine changes.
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
5. If no device measurement is possible, write the protocol and mark the optimization unverified.
