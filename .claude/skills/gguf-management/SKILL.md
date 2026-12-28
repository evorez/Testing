---
name: gguf-management
description: Handle GGUF files correctly: read real metadata from the header, validate imports, detect adapters, and never trust a filename. Use when importing arbitrary .gguf files in Models; wrong architecture, quant or size display for a model; adapter or split-file models that cannot load directly.
---

# GGUF Management

## Purpose
Handle GGUF files correctly: read real metadata from the header, validate imports, detect adapters, and never trust a filename.

## When to use
- Importing arbitrary .gguf files in Models.
- Wrong architecture, quant or size display for a model.
- Adapter or split-file models that cannot load directly.

## When to skip
- Skip when no model, prompt, provider or generation path is touched by the request.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/llama/gguf.ts`
- `app/src/llama/catalog.ts`
- `app/src/llama/discovery.ts`
- `app/__tests__/gguf.test.ts`

## Step-by-step workflow
1. Parse metadata from the GGUF header; filenames are decoration.
2. Detect LoRA adapter files and refuse to present them as loadable base models.
3. Verify downloaded size against the expected size before marking complete.
4. Keep import errors specific: wrong format, adapter, truncated file each get their own message.
5. Cover header edge cases with parser tests before touching the reader.

## Engineering best practices
- One path for prompts and history across local and cloud routing.
- Fail with the provider's or parser's own words where available.
- Protect the local-first promise: disclosure follows the route.
- Test failure states (no key, permission off, truncated, adapter) as first-class cases.

## Common failure patterns
- Trusting the curated catalogue entry instead of the file for imported models (the any-GGUF promise).
- Accepting a partial download as complete.
- Letting an adapter file reach the Load action.
- Crashing on a malformed header instead of reporting it.

## Project-specific considerations
The imported-model path already reads real header metadata, which is why any GGUF works, not only catalogue entries. Adapter detection and download verification were added after on-device ENOENT failures; device re-confirmation is still tracked as pending in KNOWN_ISSUES.

## Verification checklist
- Imported models show header-derived facts.
- Adapter imports are identified and explained, per gguf tests.
- Truncated or wrong files fail with named reasons.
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
5. If the parser cannot identify a file, fail closed with a useful message rather than guessing metadata.
