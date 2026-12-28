---
name: prompt-engineering
description: Treat prompts as product code: system prompt, persona settings and message shaping are versioned, testable behaviour, not decoration. Use when system prompt or persona changes; cloud and local answers diverging because prompt assembly differs; tool-use instructions in the runner.
---

# Prompt Engineering

## Purpose
Treat prompts as product code: system prompt, persona settings and message shaping are versioned, testable behaviour, not decoration.

## When to use
- System prompt or persona changes.
- Cloud and local answers diverging because prompt assembly differs.
- Tool-use instructions in the runner.

## When to skip
- Skip when no model, prompt, provider or generation path is touched by the request.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/agent/runner.ts`
- `app/src/store/settings.ts`
- `app/src/screens/SettingsScreen.tsx`
- `app/__tests__/cloud-chat.test.tsx`

## Step-by-step workflow
1. Find the single place prompts are assembled; keep local and cloud on it.
2. Check persona and memory settings actually reach the assembled prompt.
3. Keep instructions provider-neutral: OpenAI-compatible chat shape only.
4. Test assembly with unit tests (history order, roles, system placement).
5. Change wording deliberately and note behaviour impact in TEST_REPORT or CHANGELOG.

## Engineering best practices
- One path for prompts and history across local and cloud routing.
- Fail with the provider's or parser's own words where available.
- Protect the local-first promise: disclosure follows the route.
- Test failure states (no key, permission off, truncated, adapter) as first-class cases.

## Common failure patterns
- Per-screen prompt strings diverging from the runner.
- Provider-specific prompt hacks leaking into shared assembly.
- Persona text that claims capabilities the app does not have.
- Tuning prompts by vibes with no before/after sample.

## Project-specific considerations
The cloud path sends the same system prompt and history as local, which the cloud-chat tests assert. Prompt changes are behaviour changes and deserve the same verification as code.

## Verification checklist
- One assembly path serves both engines (cloud-chat tests).
- Settings-driven persona is visibly reflected in assembled messages.
- No prompt claims offline or privacy properties the route does not have.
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
5. If quality varies by provider, fix assembly first, then provider specifics, and say which layer changed.
