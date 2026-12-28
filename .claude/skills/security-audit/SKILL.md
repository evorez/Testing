---
name: security-audit
description: Audit the surfaces an offline-first app with BYOK cloud still has: key storage, network destinations, release inputs, patches and dependencies. Use when adding a provider, endpoint or network call; release workflow or dependency changes; any place a key, prompt or file path could leak.
---

# Security Audit

## Purpose
Audit the surfaces an offline-first app with BYOK cloud still has: key storage, network destinations, release inputs, patches and dependencies.

## When to use
- Adding a provider, endpoint or network call.
- Release workflow or dependency changes.
- Any place a key, prompt or file path could leak.

## When to skip
- Skip when there is no measurable cost being debated and no device evidence could be produced either way.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/store/settings.ts`
- `app/src/llama/cloud/client.ts`
- `.github/workflows/release.yml`
- `app/patches/llama.rn+0.13.1.patch`

## Step-by-step workflow
1. Inventory secrets: provider API keys are user-supplied, stored on device, sent only to their provider.
2. Check every network destination against the provider presets or the user's custom URL.
3. Review the release workflow inputs and pinned actions for supply-chain surprises.
4. Keep the llama.rn patch minimal and applied to pristine 0.13.1.
5. Never log keys, never embed credentials, never commit signing material.

## Engineering best practices
- Measure under named conditions before and after changing one variable.
- Cancellation must terminate real work, not just hide progress.
- No polling loop without an exit; no retry without a visible state.
- Label estimates as estimates, always.

## Common failure patterns
- A provider key appearing in logs, errors or analytics (there is no analytics).
- Custom endpoint URLs silently receiving keys meant for another provider.
- Unpinned or floating release inputs.
- Credentials pasted into issues, screenshots or commits.

## Project-specific considerations
Baseline facts: no provider credential is embedded in the app; keys live in the settings store on the device and go only to their provider with the Bearer header. Free-tier quotas change over time and are never described as unlimited.

## Verification checklist
- Secret inventory is explicit and matches settings storage.
- Network destinations match presets or explicit user entry.
- Release inputs reviewed; patch test green.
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
5. If a risk needs a redesign (for example OS-keystore-backed key storage), raise it as a decision with costs, do not bolt it on silently.
