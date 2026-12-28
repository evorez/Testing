---
name: impact-analysis
description: Trace what a proposed change will affect beyond the file being edited: call sites, persisted data, tests, previews, docs and release behaviour. Use when any change touching shared store, theme, engine or cloud client code; renaming or reshaping types used across screens; changes that could alter stored settings or selected-model restoration.
---

# Impact Analysis

## Purpose
Trace what a proposed change will affect beyond the file being edited: call sites, persisted data, tests, previews, docs and release behaviour.

## When to use
- Any change touching shared store, theme, engine or cloud client code.
- Renaming or reshaping types used across screens.
- Changes that could alter stored settings or selected-model restoration.

## When to skip
- Skip when the request is casual conversation (Type A) or a pure question (Type B) and no engineering decision is actually being made.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/store/AppContext.tsx`
- `app/src/types.ts`
- `app/src/theme/index.ts`
- `TEST_REPORT.md`

## Step-by-step workflow
1. Find every call site and consumer of the thing being changed.
2. Check persisted shapes and restore paths (settings, conversations, selected model).
3. List tests, preview assertions and docs that encode the current behaviour.
4. Name the regression surface explicitly before editing.
5. Decide the verification set from that surface, not from habit.

## Engineering best practices
- Evidence before opinion: quote the file, command or measurement behind each claim.
- Smallest sufficient response: match depth to the request type (A-J).
- State assumptions explicitly when proceeding without asking.
- Separate verified facts, estimates and unknowns in every summary.

## Common failure patterns
- Editing a shared type and only running the nearest test.
- Forgetting that the preview renders the real screens and can break.
- Changing a default that silently alters behaviour for existing installs.
- Assuming a cloud model id parses the same way as a local one.

## Project-specific considerations
Settings loading is deliberately legacy-tolerant: old saved shapes must keep loading. Selected cloud models are restored through restoreCloudModel, so id format changes are compatibility changes.

## Verification checklist
- Call sites, persistence and restore paths are enumerated.
- Tests and preview checks covering the blast radius are selected.
- Existing installs keep working (tolerant readers where needed).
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
5. If impact turns out wider than the plan, stop, widen the verification set, and update the plan before continuing.
