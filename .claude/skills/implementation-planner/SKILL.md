---
name: implementation-planner
description: Turn an accepted request into a short, sequenced plan: desired behaviour, affected components, risks, acceptance criteria and a verification strategy per slice. Use when multi-step features or fixes that span UI, store and engine; work resuming after a break, where the next slice must be chosen from evidence; any change likely to need more than one verification round.
---

# Implementation Planner

## Purpose
Turn an accepted request into a short, sequenced plan: desired behaviour, affected components, risks, acceptance criteria and a verification strategy per slice.

## When to use
- Multi-step features or fixes that span UI, store and engine.
- Work resuming after a break, where the next slice must be chosen from evidence.
- Any change likely to need more than one verification round.

## When to skip
- Skip when the request is casual conversation (Type A) or a pure question (Type B) and no engineering decision is actually being made.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `ROADMAP.md`
- `IMPLEMENTATION_STATUS.md`
- `SESSION_HANDOFF.md`
- `EXECUTION_PIPELINE.md`

## Step-by-step workflow
1. Define desired behaviour and acceptance criteria before steps.
2. Slice the work into increments that each end in a verifiable state.
3. Order slices by dependency, not by excitement.
4. Attach a verification command or device check to every slice.
5. Note risks and the rollback path for each risky slice.

## Engineering best practices
- Evidence before opinion: quote the file, command or measurement behind each claim.
- Smallest sufficient response: match depth to the request type (A-J).
- State assumptions explicitly when proceeding without asking.
- Separate verified facts, estimates and unknowns in every summary.

## Common failure patterns
- A long plan with no verification point until the very end.
- Sequencing UI polish before the data path it displays works.
- Planning around an assumed API that was never checked.
- Re-planning from conversation memory instead of the actual repository state.

## Project-specific considerations
Protocol: Type J (Continue) means read ROADMAP, SESSION_HANDOFF and git state, then take the highest-priority authorized unfinished task. The noted-but-not-authorized cloud model loading UX change stays out of slices until the owner says go.

## Verification checklist
- Every slice has an owner file set and a check.
- The highest-risk assumption is tested earliest.
- Resuming 'Continue' picks from ROADMAP and SESSION_HANDOFF, not from vibes.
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
5. If a slice fails verification, shrink it. Smaller verified slices beat one large unverified one.
