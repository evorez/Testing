---
name: dependency-analyzer
description: Audit what the project depends on, what each dependency is for, and what breaks if it moves, so upgrades and additions are deliberate. Use when adding, removing or upgrading a package; a build or install failure appears after a dependency change; evaluating a native dependency that needs the Android build to validate.
---

# Dependency Analyzer

## Purpose
Audit what the project depends on, what each dependency is for, and what breaks if it moves, so upgrades and additions are deliberate.

## When to use
- Adding, removing or upgrading a package.
- A build or install failure appears after a dependency change.
- Evaluating a native dependency that needs the Android build to validate.

## When to skip
- Skip when the request is casual conversation (Type A) or a pure question (Type B) and no engineering decision is actually being made.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/package.json`
- `app/package-lock.json`
- `app/patches/llama.rn+0.13.1.patch`
- `.github/workflows/release.yml`

## Step-by-step workflow
1. List direct dependencies and the feature each one carries.
2. Check native weight: anything with Android or native build inputs cannot be validated without the release build.
3. Check licence and maintenance status from the registry or upstream.
4. For llama.rn, confirm the patch in app/patches still applies to the pinned version.
5. Decide keep, upgrade or reject, and record what would break.

## Engineering best practices
- Evidence before opinion: quote the file, command or measurement behind each claim.
- Smallest sufficient response: match depth to the request type (A-J).
- State assumptions explicitly when proceeding without asking.
- Separate verified facts, estimates and unknowns in every summary.

## Common failure patterns
- Adding a native dependency that only the CI release build can validate, then assuming it works.
- Upgrading llama.rn without re-checking the patch.
- Pulling a large dependency for a two-line job.
- Trusting a version number from memory instead of the lockfile.

## Project-specific considerations
There is no local Android SDK here; the release workflow is the only native build path. RNLLAMA_SKIP_POSTINSTALL keeps JS jobs independent of the large native artifacts.

## Verification checklist
- The pinned versions are read from the lockfile, not memory.
- Native additions are flagged as needing a release build before they can be called verified.
- The patch-apply test still passes after any llama.rn change.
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
5. If a dependency cannot be validated in this environment, mark it blocked for runtime claims and keep the change out of release scope.
