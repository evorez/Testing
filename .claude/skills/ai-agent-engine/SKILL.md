---
name: ai-agent-engine
description: Keep the agent turn engine coherent: local and cloud routing, tool use, stop/cancel semantics, and history shaping in one runner. Use when changes to how a chat turn is executed; Stop button not cancelling a cloud request; tool calls or system prompt assembly in the runner.
---

# AI Agent Engine

## Purpose
Keep the agent turn engine coherent: local and cloud routing, tool use, stop/cancel semantics, and history shaping in one runner.

## When to use
- Changes to how a chat turn is executed.
- Stop button not cancelling a cloud request.
- Tool calls or system prompt assembly in the runner.

## When to skip
- Skip when no model, prompt, provider or generation path is touched by the request.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/agent/runner.ts`
- `app/src/agent/tools.ts`
- `app/src/screens/ChatScreen.tsx`
- `app/__tests__/cloud-chat.test.tsx`

## Step-by-step workflow
1. Trace one turn end to end: composer, gate checks, runner, engine or cloud client, UI deltas.
2. Verify the cloud gate: provider configured, model selected, permission switch on.
3. Make Stop flip the same abort signal for local and cloud paths.
4. Keep history and system prompt assembly identical across local and cloud routing.
5. Test routing decisions in cloud-chat tests before touching screens.

## Engineering best practices
- One path for prompts and history across local and cloud routing.
- Fail with the provider's or parser's own words where available.
- Protect the local-first promise: disclosure follows the route.
- Test failure states (no key, permission off, truncated, adapter) as first-class cases.

## Common failure patterns
- A cloud turn sent without a key or with permission off.
- Stop that only hides the spinner while tokens keep arriving.
- Local-only assumptions leaking into the cloud path (or vice versa).
- Secrets or keys appearing in prompts, logs or tool arguments.

## Project-specific considerations
ChatScreen owns the permission gate and passes a turn signal the runner and cloud client honour. The composer names the provider while a cloud model is selected, by design.

## Verification checklist
- Routing tests cover local, cloud, missing key and permission-off cases.
- Stop aborts both engines (tested for cloud).
- Composer disclosure matches the actual route.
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
5. If routing misbehaves, reproduce in the runner tests first; screen-level symptoms usually start upstream.
