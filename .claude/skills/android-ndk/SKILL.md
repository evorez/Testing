---
name: android-ndk
description: Reason about the native side that llama.cpp reaches on Android through llama.rn: prebuilt artifacts, ABIs, and what can and cannot be rebuilt from this repository. Use when llama.rn native artifact problems, ABI or .so issues; questions about rebuilding llama.cpp instead of using prebuilt artifacts; native library size or loading failures on device.
---

# Android NDK

## Purpose
Reason about the native side that llama.cpp reaches on Android through llama.rn: prebuilt artifacts, ABIs, and what can and cannot be rebuilt from this repository.

## When to use
- Llama.rn native artifact problems, ABI or .so issues.
- Questions about rebuilding llama.cpp instead of using prebuilt artifacts.
- Native library size or loading failures on device.

## When to skip
- Skip when the change is pure TypeScript UI or store logic with no Android shell, lifecycle or native surface involved.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/patches/llama.rn+0.13.1.patch`
- `app/scripts/verify-native-artifacts.js`
- `.github/workflows/release.yml`
- `docs/BUILD_APK.md`

## Step-by-step workflow
1. Identify whether the artifact in question is prebuilt upstream or built here.
2. Check the verification script expectations for each ABI artifact.
3. Confirm the llama.rn patch still applies to the pinned 0.13.1 before blaming natives.
4. State plainly when a fix needs an upstream rebuild this repo cannot do.
5. Use device or release-build evidence for any native-loading claim.

## Engineering best practices
- Prefer JS-layer fixes when the RN shell can own the behaviour.
- Never claim native behaviour from TypeScript results.
- Keep storage and lifecycle promises compatible across app restarts.
- Validate native changes through the CI release build or a device.

## Common failure patterns
- Promising an NDK rebuild path that this project does not have.
- Debugging JS symptoms in native code without evidence.
- Skipping ABI coverage checks because one device worked.
- Letting patched native behaviour drift from the pinned version.

## Project-specific considerations
This app consumes llama.rn 0.13.1 prebuilt native artifacts and carries exactly one patch file for them. The NDK skill here is mostly about not lying about that boundary.

## Verification checklist
- Prebuilt versus locally built is answered with evidence.
- Native artifact verification passes in CI.
- Unfixable-here items are marked blocked with the exact upstream need.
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
5. If the fault is upstream, document it in KNOWN_ISSUES with versions and the failing evidence, and route effort to workarounds in JS.
