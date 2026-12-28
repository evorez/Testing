---
name: kotlin-expert
description: Review and write Kotlin where this project actually has Kotlin: native modules or patches that ship inside the Android shell. Reference-only until Kotlin sources exist in the tree. Use when a .kt file appears under app/android or in a patch; a native module or llama.rn contributor change needs Kotlin review; coroutine or lifecycle code inside a Kotlin bridge is proposed.
---

# Kotlin Expert

## Purpose
Review and write Kotlin where this project actually has Kotlin: native modules or patches that ship inside the Android shell. Reference-only until Kotlin sources exist in the tree.

## When to use
- A .kt file appears under app/android or in a patch.
- A native module or llama.rn contributor change needs Kotlin review.
- Coroutine or lifecycle code inside a Kotlin bridge is proposed.

## When to skip
- Skip when the change is pure TypeScript UI or store logic with no Android shell, lifecycle or native surface involved.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/android/`
- `app/patches/llama.rn+0.13.1.patch`
- `ARCHITECTURE.md`

## Step-by-step workflow
1. First verify Kotlin sources really exist in this tree; list them.
2. Check coroutine scope and cancellation rules for any async bridge work.
3. Check thread confinement: native inference work must not block the UI thread.
4. Match the surrounding RN bridge conventions instead of inventing new ones.
5. Require a release build or device run before calling native behaviour verified.

## Engineering best practices
- Prefer JS-layer fixes when the RN shell can own the behaviour.
- Never claim native behaviour from TypeScript results.
- Keep storage and lifecycle promises compatible across app restarts.
- Validate native changes through the CI release build or a device.

## Common failure patterns
- Writing Kotlin guidance as if the app UI were Kotlin (it is React Native TypeScript).
- Launching unstructured coroutines that outlive their owner.
- Calling blocking native work from the main thread.
- Claiming compile success without an Android toolchain run.

## Project-specific considerations
Honest scope note: today the Android folder is the standard React Native shell and the app logic is TypeScript. This skill is installed for the day native Kotlin joins the tree, and for reviewing upstream Kotlin in dependencies.

## Verification checklist
- The presence and location of real .kt sources is confirmed before any Kotlin claim.
- Lifecycle and cancellation behaviour is reviewed for bridge code.
- Verification comes from a Gradle build or device, not from reading.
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
5. If no Kotlin sources exist, say so and route the work to the TypeScript layers instead of pretending.
