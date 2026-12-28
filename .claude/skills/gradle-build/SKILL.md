---
name: gradle-build
description: Keep the Android Gradle build understandable and reproducible: wrapper, project files, signing inputs from CI, and the release assembly the workflow runs. Use when build configuration, wrapper or dependency resolution changes; the release APK build fails in CI; APK size or native artifact questions.
---

# Gradle Build

## Purpose
Keep the Android Gradle build understandable and reproducible: wrapper, project files, signing inputs from CI, and the release assembly the workflow runs.

## When to use
- Build configuration, wrapper or dependency resolution changes.
- The release APK build fails in CI.
- APK size or native artifact questions.

## When to skip
- Skip when the change is pure TypeScript UI or store logic with no Android shell, lifecycle or native surface involved.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/android/build.gradle`
- `app/android/settings.gradle`
- `app/android/gradle.properties`
- `.github/workflows/release.yml`
- `docs/BUILD_APK.md`

## Step-by-step workflow
1. Read the wrapper and project Gradle files before touching versions.
2. Check what CI injects (SDK packages, local.properties, signing) versus what lives in the repo.
3. Reproduce with the same command the workflow uses, and read the failing task output.
4. Watch native artifact size and the skip-postinstall switch used by JS jobs.
5. Record any build-input change in BUILD_APK notes or TEST_REPORT evidence.

## Engineering best practices
- Prefer JS-layer fixes when the RN shell can own the behaviour.
- Never claim native behaviour from TypeScript results.
- Keep storage and lifecycle promises compatible across app restarts.
- Validate native changes through the CI release build or a device.

## Common failure patterns
- Editing generated or wrapper files without understanding them.
- Assuming a local Gradle run exists here (there is no Android SDK in this sandbox).
- Breaking the patch-package postinstall step for llama.rn.
- Letting debug and release configurations drift apart silently.

## Project-specific considerations
Releases are built by CI from a v* tag. The APK bundles no models, which is why it is roughly 109 MB; docs/BUILD_APK.md explains the breakdown.

## Verification checklist
- The exact failing Gradle task is identified from real output.
- CI release build passes before release readiness is claimed.
- APK size report is regenerated when native inputs change.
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
5. Read the uploaded build log artifact, fix the named task, and re-run. Never weaken the workflow to force green.
