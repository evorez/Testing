---
name: compose-performance
description: Protect frame quality in this React Native UI (the Compose name is kept from the requested registry; there is no Jetpack Compose in the current tree). Use when scroll jank, slow screens or typing lag in the composer; re-render storms from context changes; heavy lists in Models or conversations.
---

# Compose Performance

## Purpose
Protect frame quality in this React Native UI (the Compose name is kept from the requested registry; there is no Jetpack Compose in the current tree).

## When to use
- Scroll jank, slow screens or typing lag in the composer.
- Re-render storms from context changes.
- Heavy lists in Models or conversations.

## When to skip
- Skip when nothing user-visible changes and no control behaviour is affected.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/screens/ChatScreen.tsx`
- `app/src/screens/ModelsScreen.tsx`
- `app/src/screens/SettingsScreen.tsx`
- `app/src/store/AppContext.tsx`

## Step-by-step workflow
1. Profile by layer first: what re-renders, what recomputes, what blocks the JS thread.
2. Memoize row components and derived lists where identity is stable.
3. Keep streaming token updates from re-rendering the whole screen tree.
4. Avoid layout-thrashing animated properties in scrolling content.
5. Measure before and after with the same screen and data; report conditions.

## Engineering best practices
- Tokens and components over one-off values; the theme is the system.
- Both appearance axes and both materials, every time.
- 44 pt class targets and honest disabled states.
- Device screenshots outrank sandbox renderings; encode found defects as tests.

## Common failure patterns
- Optimizing by folklore without a measured bottleneck.
- Live-streaming text into state that re-renders every row.
- Unbounded lists rendering every model or message at once where virtualization is warranted.
- Calling RN jank a Compose recomposition problem.

## Project-specific considerations
Honest scope: Jetpack Compose does not exist in this codebase; the namesake skill maps to React Native render performance in screens and components. If Compose ever enters the Android shell, the same evidence-first method applies there.

## Verification checklist
- The bottleneck is named with evidence.
- Before/after behaviour is compared under the same conditions.
- No visual regression in the preview check.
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
5. If no profiler evidence is available, use the preview and tests for correctness and label performance unverified.
