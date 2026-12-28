---
name: release-management
description: Publish deliberately: tags are immutable once released, notes describe user-visible truth, and every release is built by CI from the tag it claims. Use when cutting or announcing a version; moving or retagging after a cancelled build; post-release fixes that need a new version number.
---

# Release Management

## Purpose
Publish deliberately: tags are immutable once released, notes describe user-visible truth, and every release is built by CI from the tag it claims.

## When to use
- Cutting or announcing a version.
- Moving or retagging after a cancelled build.
- Post-release fixes that need a new version number.

## When to skip
- Skip only the heavy parts for trivial doc-only edits; the validator and a diff read still apply.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `.github/workflows/release.yml`
- `CHANGELOG.md`
- `DECISIONS.md`
- `README.md`

## Step-by-step workflow
1. Confirm the tree is green (JS gates, preview, pipeline validation) before tagging.
2. Tag the exact commit the release will build; if a pre-publish run is cancelled, move the unreleased tag deliberately and re-run.
3. Write release notes from shipped behaviour only; changelog updated in the same change.
4. Verify assets after publish (APK present, size sane, verification report attached).
5. Post-release fixes go in the next version (for example v0.5.1), never by rewriting a published release.

## Engineering best practices
- Green means the cited command actually ran and passed.
- Regression tests are named for the user-visible failure.
- Counts and versions are regenerated, never carried forward.
- Blocked verification is reported as blocked, with the exact unblocker named.

## Common failure patterns
- Moving a published tag (v0.3.0, v0.4.0, v0.4.1 and now v0.5.0 are published and stay put).
- Publishing from a dirty or unverified tree.
- Notes claiming device verification that never happened.
- Force-pushing tags without checking the run state first.

## Project-specific considerations
Standing owner rule: published releases are never replaced. Fixes after v0.5.0 belong to v0.5.1 or later, built the same way.

## Verification checklist
- Tag target commit is the verified tree.
- Workflow concludes success and assets exist with sane sizes.
- CHANGELOG, README counts and release notes agree.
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
5. If a release run is cancelled before publishing, the tag is not yet a release: retargeting it to a newer verified commit is the established, honest path used for v0.5.0.
