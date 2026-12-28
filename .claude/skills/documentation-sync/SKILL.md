---
name: documentation-sync
description: Keep every doc telling the same truth: README, status, changelog, handoff and decisions move together, with counts and versions regenerated from evidence. Use when any user-visible or structural change; version bumps and test-count changes; session handoffs and roadmap moves.
---

# Documentation Sync

## Purpose
Keep every doc telling the same truth: README, status, changelog, handoff and decisions move together, with counts and versions regenerated from evidence.

## When to use
- Any user-visible or structural change.
- Version bumps and test-count changes.
- Session handoffs and roadmap moves.

## When to skip
- Skip only the heavy parts for trivial doc-only edits; the validator and a diff read still apply.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `README.md`
- `IMPLEMENTATION_STATUS.md`
- `CHANGELOG.md`
- `SESSION_HANDOFF.md`
- `TEST_REPORT.md`

## Step-by-step workflow
1. Update the canonical doc for the change (README for behaviour, TEST_REPORT for evidence, CHANGELOG for versions).
2. Regenerate numbers by running the thing counted; never increment by memory.
3. Update SESSION_HANDOFF whenever milestone, blockers or next action move.
4. Record hard-to-reverse choices in DECISIONS with context and status.
5. Run the pipeline validator so doc and skill references resolve.

## Engineering best practices
- Green means the cited command actually ran and passed.
- Regression tests are named for the user-visible failure.
- Counts and versions are regenerated, never carried forward.
- Blocked verification is reported as blocked, with the exact unblocker named.

## Common failure patterns
- Test counts drifting from reality (221 became 224 became 226 across this project and docs chased it).
- Status labels claiming verification that is only implemented.
- Stale rules (an old file said no cloud and pinned v0.2.0 long after both changed).
- Handoff describing a branch state two commits behind.

## Project-specific considerations
Communication with the owner is natural Hinglish; repository docs stay in clear English so any agent can consume them. The pipeline files are the permanent memory across sessions and context compaction.

## Verification checklist
- Docs agree with the tree at the commit they ship in.
- Validator passes (files, skills, registry, references).
- Status labels follow the anti-fake-completion rules.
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
5. If a doc would require inventing a fact to stay current, mark the fact pending instead of filling the gap.
