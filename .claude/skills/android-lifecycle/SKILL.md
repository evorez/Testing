---
name: android-lifecycle
description: Reason about Android activity lifecycle, edge-to-edge layout and keyboard behaviour for this app, where the composer and model loading are lifecycle-sensitive. Use when keyboard covers the composer or the layout jumps when it opens; the app is backgrounded during a download or generation and state is lost; edge-to-edge insets or window flags are being changed.
---

# Android Lifecycle

## Purpose
Reason about Android activity lifecycle, edge-to-edge layout and keyboard behaviour for this app, where the composer and model loading are lifecycle-sensitive.

## When to use
- Keyboard covers the composer or the layout jumps when it opens.
- The app is backgrounded during a download or generation and state is lost.
- Edge-to-edge insets or window flags are being changed.

## When to skip
- Skip when the change is pure TypeScript UI or store logic with no Android shell, lifecycle or native surface involved.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/screens/ChatScreen.tsx`
- `app/src/components/Composer.tsx`
- `app/App.tsx`
- `app/__tests__/keyboard-inset.test.tsx`

## Step-by-step workflow
1. Identify which layer owns the behaviour: activity flags, safe-area insets, or JS layout.
2. Check what survives backgrounding: persisted settings and conversations versus in-memory engine state.
3. Verify the composer path with the inset tests first, then demand device evidence for window behaviour.
4. Test rotation, split-screen and gesture navigation assumptions against device screenshots when available.
5. Keep activity-exit behaviour explicitly listed as unverified until a device confirms it.

## Engineering best practices
- Prefer JS-layer fixes when the RN shell can own the behaviour.
- Never claim native behaviour from TypeScript results.
- Keep storage and lifecycle promises compatible across app restarts.
- Validate native changes through the CI release build or a device.

## Common failure patterns
- Trusting JS tests as proof of Android window behaviour.
- Losing the selected model or conversation because only memory held it.
- Fixing keyboard overlap by shrinking the composer (a previously rejected outcome).
- Assuming iOS behaviour carries over to Android edge-to-edge.

## Project-specific considerations
Physical evidence so far: keyboard avoidance is visibly correct on device; activity-exit behaviour remains unverified and is tracked in KNOWN_ISSUES.

## Verification checklist
- Ownership of the fix is correctly placed (JS insets vs activity flags).
- Keyboard inset tests pass; physical layout is still labelled unverified without a device.
- Persisted state survives recreate.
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
5. Bisect with the root-cause-analysis skill. If the device is the only way to confirm, say exactly which screenshot or action is needed.
