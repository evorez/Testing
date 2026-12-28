---
name: android-expert
description: Work on the Android host of this React Native app: the Gradle project, manifest, activity and native module wiring that llama.rn and RNFS plug into. Use when AndroidManifest changes, permissions, MainActivity or application id work; the app fails to install, launch or reach the native modules on Android; edge-to-edge, keyboard or splash behaviour on Android.
---

# Android Expert

## Purpose
Work on the Android host of this React Native app: the Gradle project, manifest, activity and native module wiring that llama.rn and RNFS plug into.

## When to use
- AndroidManifest changes, permissions, MainActivity or application id work.
- The app fails to install, launch or reach the native modules on Android.
- Edge-to-edge, keyboard or splash behaviour on Android.

## When to skip
- Skip when the change is pure TypeScript UI or store logic with no Android shell, lifecycle or native surface involved.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/android/`
- `app/android/build.gradle`
- `app/src/llama/fs.ts`
- `app/src/screens/ChatScreen.tsx`

## Step-by-step workflow
1. Confirm what is standard React Native shell versus project-owned native code.
2. Check manifest entries against the features used (storage, network for downloads).
3. Verify package and namespace consistency across Gradle files.
4. Remember there is no local Android SDK here: native claims need the CI release build or a device.
5. Keep JS-side workarounds (filesystem, keyboard insets) in JS where they belong.

## Engineering best practices
- Prefer JS-layer fixes when the RN shell can own the behaviour.
- Never claim native behaviour from TypeScript results.
- Keep storage and lifecycle promises compatible across app restarts.
- Validate native changes through the CI release build or a device.

## Common failure patterns
- Assuming a Kotlin or Compose codebase exists under app/android (it is the RN shell).
- Claiming a native change works because TypeScript passed.
- Adding a native dependency without a release-build validation path.
- Breaking the edge-to-edge keyboard behaviour while touching window flags.

## Project-specific considerations
Keyboard avoidance on Android was fixed JS-side with safe-area aware composer padding; device screenshots are the authority for window behaviour, not source reading.

## Verification checklist
- Native shell files are identified accurately before editing.
- Any native runtime claim is backed by the release build or a device run.
- JS gates still pass (tsc, eslint, jest).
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
5. Fall back to JS-level fixes when the shell does not need to change. If native validation is impossible here, mark the item blocked pending CI or device evidence.
