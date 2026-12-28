---
name: cpp-jni
description: Review the C++ and JNI surface that llama.cpp exposes through llama.rn, and the one patch this repository carries against it. Use when changes to app/patches/llama.rn+0.13.1.patch; crashes inside native inference that JS evidence points to; contributor or upstream JNI changes affecting context lifecycle.
---

# C++ and JNI

## Purpose
Review the C++ and JNI surface that llama.cpp exposes through llama.rn, and the one patch this repository carries against it.

## When to use
- Changes to app/patches/llama.rn+0.13.1.patch.
- Crashes inside native inference that JS evidence points to.
- Contributor or upstream JNI changes affecting context lifecycle.

## When to skip
- Skip when the change is pure TypeScript UI or store logic with no Android shell, lifecycle or native surface involved.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/patches/llama.rn+0.13.1.patch`
- `app/__tests__/llama-rn-patch.test.ts`
- `app/src/llama/engine.ts`

## Step-by-step workflow
1. Read the patch and the patch test before proposing any native change.
2. Check context ownership: creation, reuse and disposal from the JS engine wrapper.
3. Look for thread-safety and callback-lifetime hazards at the JNI boundary.
4. Keep the patch minimal, applied to pristine 0.13.1, and covered by the patch test.
5. Require release-build or device evidence for native behaviour claims.

## Engineering best practices
- Prefer JS-layer fixes when the RN shell can own the behaviour.
- Never claim native behaviour from TypeScript results.
- Keep storage and lifecycle promises compatible across app restarts.
- Validate native changes through the CI release build or a device.

## Common failure patterns
- Stacking speculative native edits on an untested patch.
- Leaking contexts across model switches.
- Calling native code from the wrong thread.
- Editing node_modules output instead of the patch file.

## Project-specific considerations
The repository carries a single patch: SoC regex plus thinking-tag handling for llama.rn 0.13.1. That patch discipline is a release gate, not a style preference.

## Verification checklist
- The patch applies cleanly to pristine 0.13.1 (test green).
- Context lifecycle in engine.ts matches the native expectations.
- No native claim is made from TypeScript results.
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
5. If a native fix is needed, first prove with JS-side evidence that the boundary is at fault; otherwise fix in TypeScript.
