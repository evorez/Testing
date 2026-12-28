---
name: multimodal-ai
description: Evaluate image and multimodal ambitions against what the silicon and runtime actually support today, without pretending gallery assets are model input. Use when adding image input or vision models to chat; claims that the Drive gallery images feed the model; choosing a multimodal GGUF for the catalogue.
---

# Multimodal AI

## Purpose
Evaluate image and multimodal ambitions against what the silicon and runtime actually support today, without pretending gallery assets are model input.

## When to use
- Adding image input or vision models to chat.
- Claims that the Drive gallery images feed the model.
- Choosing a multimodal GGUF for the catalogue.

## When to skip
- Skip when no model, prompt, provider or generation path is touched by the request.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `ARCHITECTURE.md`
- `app/src/llama/engine.ts`
- `app/src/screens/ChatScreen.tsx`
- `KNOWN_ISSUES.md`

## Step-by-step workflow
1. State today's truth: text chat over GGUF or cloud chat completions; gallery images are assets, not model context.
2. Verify vision support in the exact llama.rn version pinned, from upstream release notes or source.
3. Check model size and RAM cost on phone-class hardware before proposing bundling or downloads.
4. Design the UX contract first: attach, preview, remove, and what the provider receives if cloud.
5. Gate any cloud image sending behind the same permission and disclosure as text.

## Engineering best practices
- One path for prompts and history across local and cloud routing.
- Fail with the provider's or parser's own words where available.
- Protect the local-first promise: disclosure follows the route.
- Test failure states (no key, permission off, truncated, adapter) as first-class cases.

## Common failure patterns
- Marketing a vision feature that is only an image picker.
- Assuming a desktop vision demo fits phone memory.
- Sending images to a provider under a text-only consent.
- Adding a runtime the pinned llama.rn cannot run.

## Project-specific considerations
Capability gap, stated plainly: no vision input path exists in the app today. This skill exists so future work starts from evidence instead of enthusiasm.

## Verification checklist
- Capability claims match verified runtime support.
- Memory cost on device is estimated honestly, labelled if unmeasured.
- Consent and disclosure cover images explicitly.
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
5. If runtime support cannot be verified, record the gap in KNOWN_ISSUES and keep the feature out of promises.
