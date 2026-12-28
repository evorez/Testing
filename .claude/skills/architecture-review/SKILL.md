---
name: architecture-review
description: Review component boundaries, data flow and persistence before changes, so new work fits the existing architecture instead of fighting it. Use when a feature touches more than one layer (screen, store, engine, cloud, persistence); a proposed change would alter stored settings or conversation shape; refactoring or adding a provider, model source or screen.
---

# Architecture Review

## Purpose
Review component boundaries, data flow and persistence before changes, so new work fits the existing architecture instead of fighting it.

## When to use
- A feature touches more than one layer (screen, store, engine, cloud, persistence).
- A proposed change would alter stored settings or conversation shape.
- Refactoring or adding a provider, model source or screen.

## When to skip
- Skip when the request is casual conversation (Type A) or a pure question (Type B) and no engineering decision is actually being made.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `ARCHITECTURE.md`
- `DECISIONS.md`
- `app/src/store/settings.ts`
- `app/src/store/AppContext.tsx`

## Step-by-step workflow
1. Map the components and call sites the change will cross.
2. Identify where state lives, who owns it, and how it is persisted and restored.
3. Check backward compatibility for stored data and model ids (including cloud: ids).
4. Compare the smallest fitting option against structural alternatives.
5. Record the decision and its reason in DECISIONS.md when the choice is hard to reverse.

## Engineering best practices
- Evidence before opinion: quote the file, command or measurement behind each claim.
- Smallest sufficient response: match depth to the request type (A-J).
- State assumptions explicitly when proceeding without asking.
- Separate verified facts, estimates and unknowns in every summary.

## Common failure patterns
- Adding a new subsystem for a one-off need.
- Changing a persisted shape without a migration or a tolerant reader.
- Letting a screen talk to a provider directly, bypassing the runner and gates.
- Confusing a local model entry with a cloud model entry.

## Project-specific considerations
Context lives in AppContext, inference behind the engine and cloud client, and screens stay declarative. Cloud ids encode provider and model, and parsing must survive model ids that contain colons.

## Verification checklist
- The change has a named home in the existing layers.
- Persistence compatibility is answered explicitly.
- Hard-to-reverse choices have a decision record.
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
5. Re-draw the affected slice with the architecture skill inputs. If ownership is unclear, stop and decide ownership before writing code.
