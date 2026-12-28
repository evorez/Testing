---
name: request-analyzer
description: Classify every incoming request, restate the intended outcome, constraints and acceptance criteria, and pick the execution path before any code is touched. Use when short or ambiguous requests such as 'Continue', 'Fix it', 'Make it better', 'LFG'; a new task starts and the real goal is not yet explicit; the same words could mean a question, a bug fix, or a feature.
---

# Request Analyzer

## Purpose
Classify every incoming request, restate the intended outcome, constraints and acceptance criteria, and pick the execution path before any code is touched.

## When to use
- Short or ambiguous requests such as 'Continue', 'Fix it', 'Make it better', 'LFG'.
- A new task starts and the real goal is not yet explicit.
- The same words could mean a question, a bug fix, or a feature.

## When to skip
- Skip when the request is casual conversation (Type A) or a pure question (Type B) and no engineering decision is actually being made.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `EXECUTION_PIPELINE.md`
- `SESSION_HANDOFF.md`
- `MASTER_SPEC.md`

## Step-by-step workflow
1. Run the mandatory entry checks silently: pipeline, project instructions, current status.
2. Classify the request into types A to J in EXECUTION_PIPELINE.md.
3. Write down outcome, constraints, non-goals and acceptance criteria in one short plan.
4. Decide what is missing: proceed with a stated assumption, or ask one focused question when the consequence is real.
5. Select the smallest set of relevant skills and name the execution path.

## Engineering best practices
- Evidence before opinion: quote the file, command or measurement behind each claim.
- Smallest sufficient response: match depth to the request type (A-J).
- State assumptions explicitly when proceeding without asking.
- Separate verified facts, estimates and unknowns in every summary.

## Common failure patterns
- Treating 'Continue' as permission to pick any unfinished work at random.
- Running a full repository audit for a greeting (Type A stays lightweight).
- Modifying code when the user only asked a question (Type B).
- Skipping classification because the message is short.

## Project-specific considerations
This project is driven in Hinglish and short bursts. Casual messages get a natural reply; only implementation requests enter the full loop. The previous instruction 'Changes mat karna, sirf note kar' is a hard constraint of Type B handling.

## Verification checklist
- The classification and outcome are stated before implementation starts.
- Acceptance criteria are checkable, not adjectives like 'better' or 'fast'.
- A question-only request produced no file changes.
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
5. If the request is ambiguous and consequential, ask one focused question and stop. Otherwise proceed and state the assumption in the plan.
