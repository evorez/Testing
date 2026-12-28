---
name: cloud-api-integration
description: Integrate OpenAI-compatible cloud providers correctly: model listing, SSE streaming over XHR, BYOK key handling, and error reporting that quotes the provider. Use when adding or fixing a provider preset; streaming tokens arriving duplicated, lumped or not at all; model list empty after a key is saved (the noted UX gap).
---

# Cloud API Integration

## Purpose
Integrate OpenAI-compatible cloud providers correctly: model listing, SSE streaming over XHR, BYOK key handling, and error reporting that quotes the provider.

## When to use
- Adding or fixing a provider preset.
- Streaming tokens arriving duplicated, lumped or not at all.
- Model list empty after a key is saved (the noted UX gap).

## When to skip
- Skip when no model, prompt, provider or generation path is touched by the request.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/llama/cloud/providers.ts`
- `app/src/llama/cloud/client.ts`
- `app/src/screens/CloudScreen.tsx`
- `app/src/agent/runner.ts`

## Step-by-step workflow
1. Use GET /models for listing and connection tests; POST /chat/completions with stream true for chat.
2. Read XHR progress as cumulative text and consume only the new bytes; whole-body reads duplicate tokens.
3. Keep partial SSE frames buffered until a newline completes them.
4. Surface the provider error message (error.message) instead of a generic failure.
5. Remember the current UX contract that must be explained honestly: models appear after Test connection, one selected model per provider is saved, and the composer discloses cloud routing.

## Engineering best practices
- One path for prompts and history across local and cloud routing.
- Fail with the provider's or parser's own words where available.
- Protect the local-first promise: disclosure follows the route.
- Test failure states (no key, permission off, truncated, adapter) as first-class cases.

## Common failure patterns
- Repeating cumulative response text as new tokens.
- Dropping a final frame that has no trailing newline.
- Swallowing the provider error body.
- Embedding any provider credential in the app (BYOK only, always).
- Claiming a free tier is unlimited.

## Project-specific considerations
Providers in tree: FreeModel, OpenRouter, Gemini, Groq, Hugging Face Router, NVIDIA, Cloudflare, Cerebras and custom OpenAI-compatible endpoints. FreeModel keys need one-time Telegram verification on the provider side. The known gap (key save alone does not auto-load models) is recorded in KNOWN_ISSUES and must not be fixed silently without owner approval, because the owner explicitly said note-only for that item.

## Verification checklist
- cloud-providers and cloud-chat tests pass.
- Streaming de-duplication is covered by tests with cumulative chunks and split frames.
- 401, 402 and 404 map to distinct, honest messages.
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
5. If a provider behaves off-spec, capture its exact response shape in a test fixture first, then adapt the client.
