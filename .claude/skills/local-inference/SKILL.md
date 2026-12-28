---
name: local-inference
description: Run models on the phone well: sizing the model and context to the device, keeping generation responsive, and failing honestly when a model does not fit. Use when choosing context size, thread count or quant defaults; slow first token or generation on modest phones; models that OOM or get killed during load on device.
---

# Local Inference

## Purpose
Run models on the phone well: sizing the model and context to the device, keeping generation responsive, and failing honestly when a model does not fit.

## When to use
- Choosing context size, thread count or quant defaults.
- Slow first token or generation on modest phones.
- Models that OOM or get killed during load on device.

## When to skip
- Skip when no model, prompt, provider or generation path is touched by the request.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/llama/engine.ts`
- `app/src/store/settings.ts`
- `app/src/screens/ModelsScreen.tsx`
- `README.md`

## Step-by-step workflow
1. Estimate memory honestly: weights plus KV cache plus overhead, per quant and context.
2. Warn before load when the estimate exceeds comfortable device memory.
3. Keep first-token latency visible: UI must show thinking state, not a frozen screen.
4. Measure on the slowest realistic device class, not the flagship on the desk.
5. Record measured numbers with device and model named; estimates stay labelled as estimates.

## Engineering best practices
- One path for prompts and history across local and cloud routing.
- Fail with the provider's or parser's own words where available.
- Protect the local-first promise: disclosure follows the route.
- Test failure states (no key, permission off, truncated, adapter) as first-class cases.

## Common failure patterns
- Recommending a model size from desktop intuition.
- Letting Vulkan or GPU hopes substitute for CPU reality on this build path.
- Silent OOM kills presented as app crashes without explanation.
- Benchmarking with the screen off and thermal state unknown.

## Project-specific considerations
llama.rn runs llama.cpp on CPU in this project. The catalogue guidance in README exists because model choice is a memory decision first and a quality decision second.

## Verification checklist
- Memory preflight matches the load-failure test expectations.
- Defaults are justified by measured device behaviour or labelled estimates.
- Failure messages tell the user what to change (smaller quant, shorter context).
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
5. Reduce context or quant first, measure again. If the device cannot run the model, say so in the UI copy path rather than crashing.
