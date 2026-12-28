---
name: build-verification
description: Prove builds instead of describing them: TypeScript, lint, Jest locally, and the CI release build plus artifact verification for anything native. Use when any change before commit; release candidates and tag builds; APK size or native artifact questions.
---

# Build Verification

## Purpose
Prove builds instead of describing them: TypeScript, lint, Jest locally, and the CI release build plus artifact verification for anything native.

## When to use
- Any change before commit.
- Release candidates and tag builds.
- APK size or native artifact questions.

## When to skip
- Skip only the heavy parts for trivial doc-only edits; the validator and a diff read still apply.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `.github/workflows/release.yml`
- `.github/workflows/ci.yml`
- `app/scripts/verify-native-artifacts.js`
- `app/scripts/apk-size-report.js`
- `docs/BUILD_APK.md`

## Step-by-step workflow
1. Run the JS gates from app/: typecheck, lint with --quiet, then Jest.
2. For native claims, use the release workflow: it is the only Android build path here (no local SDK).
3. Verify published artifacts with the repo scripts and read the size report.
4. Quote commands and outcomes exactly; a cancelled or pending run is not a pass.
5. Never mark blocked verification as passed.

## Engineering best practices
- Green means the cited command actually ran and passed.
- Regression tests are named for the user-visible failure.
- Counts and versions are regenerated, never carried forward.
- Blocked verification is reported as blocked, with the exact unblocker named.

## Common failure patterns
- Calling a cancelled workflow run a success.
- Claiming APK readiness from Jest alone.
- Skipping the preview check after UI changes.
- Moving a published tag to make an old build look current.

## Project-specific considerations
v0.5.0 shipped with all three release jobs green (typecheck/lint/test, native-artifact verification, APK build) and a 109,146,083-byte APK. That is the evidence bar for the next release.

## Verification checklist
- Gate outputs recorded in TEST_REPORT with real results.
- Release workflow conclusion is success before publishing language is used.
- APK asset size matches the verification report.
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
5. If CI is the only path and CI is red, the item is blocked; say which job and read its log artifact.
