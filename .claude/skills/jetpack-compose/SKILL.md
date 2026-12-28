---
name: jetpack-compose
description: Apply Compose expertise only where Compose genuinely belongs. In this repository the UI is React Native, so this skill is reference-only and its RN equivalents are named explicitly. Use when a native Compose screen or module is being added to the Android shell; reviewing a Compose snippet proposed for a native bridge feature; comparing RN rendering behaviour with Compose concepts for a native decision.
---

# Jetpack Compose

## Purpose
Apply Compose expertise only where Compose genuinely belongs. In this repository the UI is React Native, so this skill is reference-only and its RN equivalents are named explicitly.

## When to use
- A native Compose screen or module is being added to the Android shell.
- Reviewing a Compose snippet proposed for a native bridge feature.
- Comparing RN rendering behaviour with Compose concepts for a native decision.

## When to skip
- Skip when the change is pure TypeScript UI or store logic with no Android shell, lifecycle or native surface involved.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/screens/ChatScreen.tsx`
- `app/src/screens/ModelsScreen.tsx`
- `app/src/screens/SettingsScreen.tsx`
- `ARCHITECTURE.md`

## Step-by-step workflow
1. Confirm whether Compose code exists in the tree at all before applying anything.
2. If it does not, map the intent to the RN equivalent: screens, components, theme tokens.
3. For genuine Compose work, review state hoisting, recomposition triggers and lifecycle owner.
4. Keep the single-source-of-truth rule: state lives in the store, UI observes it.
5. Validate with a Gradle build or device evidence, never by analogy alone.

## Engineering best practices
- Prefer JS-layer fixes when the RN shell can own the behaviour.
- Never claim native behaviour from TypeScript results.
- Keep storage and lifecycle promises compatible across app restarts.
- Validate native changes through the CI release build or a device.

## Common failure patterns
- Rewriting RN screens mentally as Compose and calling it a plan.
- Claiming Compose performance behaviour for a React Native screen.
- Adding Compose infrastructure for a behaviour change the JS layer already owns.
- Forgetting predictive back, inset and lifecycle differences between stacks.

## Project-specific considerations
Project truth: every user-visible screen is React Native TypeScript under app/src/screens. This skill exists so a future native Compose module gets competent review, and so nobody mistakes RN work for Compose work now.

## Verification checklist
- Stack reality is stated in the work: RN today, Compose only if introduced.
- Any Compose change is verified by an actual Android build.
- RN screens keep their existing component and theme conventions.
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
5. If the task is a current screen change, use premium-ui-design, design-system and compose-performance (RN rendering) instead.
