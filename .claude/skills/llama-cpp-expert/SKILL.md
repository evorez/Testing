---
name: llama-cpp-expert
description: Operate llama.cpp through llama.rn competently: context creation, sampling parameters, token generation, stop behaviour and model switching. Use when generation quality, speed or context problems in local chat; model load failures or context creation errors; changing context size, threads or sampling defaults.
---

# llama.cpp Expert

## Purpose
Operate llama.cpp through llama.rn competently: context creation, sampling parameters, token generation, stop behaviour and model switching.

## When to use
- Generation quality, speed or context problems in local chat.
- Model load failures or context creation errors.
- Changing context size, threads or sampling defaults.

## When to skip
- Skip when no model, prompt, provider or generation path is touched by the request.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/llama/engine.ts`
- `app/src/agent/runner.ts`
- `app/src/store/settings.ts`

## Step-by-step workflow
1. Trace the path from selected model to context creation to generation.
2. Check parameter plumbing: settings values must actually reach the engine calls.
3. Separate load memory from runtime KV memory when diagnosing failures.
4. Honour Stop: a cancelled turn must stop generation, local and cloud alike.
5. Validate parameter changes against the load-failure tests, then device-check if available.

## Engineering best practices
- One path for prompts and history across local and cloud routing.
- Fail with the provider's or parser's own words where available.
- Protect the local-first promise: disclosure follows the route.
- Test failure states (no key, permission off, truncated, adapter) as first-class cases.

## Common failure patterns
- Tuning parameters nobody verified reach the engine.
- Recreating contexts wastefully on every send.
- Ignoring VRAM-equivalent pressure (RAM, KV cache) until the device kills the app.
- Treating simulated or mocked tokens as inference evidence.

## Project-specific considerations
Engine lifecycle lives behind app/src/llama/engine.ts and the runner. Memory preflight before load was added after device download and load failures; keep it honest about which numbers are measured.

## Verification checklist
- Parameter flow from settings to engine is demonstrated in code and tests.
- Load failures surface as useful messages, not raw native errors.
- Stop behaviour works in runner tests.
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
5. If a parameter has no measurable effect on device, say so and keep the default simple.
