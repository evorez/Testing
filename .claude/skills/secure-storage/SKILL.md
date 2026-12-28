---
name: secure-storage
description: Handle API keys and sensitive settings with care today, and know the upgrade path to OS-backed storage without overstating current protection. Use when provider key entry, storage or removal in CloudScreen; settings persistence changes; support questions about where keys live.
---

# Secure Storage

## Purpose
Handle API keys and sensitive settings with care today, and know the upgrade path to OS-backed storage without overstating current protection.

## When to use
- Provider key entry, storage or removal in CloudScreen.
- Settings persistence changes.
- Support questions about where keys live.

## When to skip
- Skip when there is no measurable cost being debated and no device evidence could be produced either way.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/screens/CloudScreen.tsx`
- `app/src/store/settings.ts`
- `app/src/store/AppContext.tsx`
- `app/__tests__/cloud-providers.test.ts`

## Step-by-step workflow
1. State current truth accurately: keys persist in the on-device settings store and are masked in the UI (secureTextEntry).
2. Keys are sent only to their own provider, in the Authorization header, never logged.
3. Removal must delete the provider entry from the store, verified in code path review.
4. Evaluate OS-keystore-backed storage (Android Keystore via a vetted library) as a future hardening decision with migration cost.
5. Never claim encryption properties the current store does not provide.

## Engineering best practices
- Measure under named conditions before and after changing one variable.
- Cancellation must terminate real work, not just hide progress.
- No polling loop without an exit; no retry without a visible state.
- Label estimates as estimates, always.

## Common failure patterns
- Calling AsyncStorage encrypted.
- Keys surviving provider removal.
- One provider's key state leaking into another provider's screen (fixed by keying ProviderDetail by provider id).
- Unmasked keys in screenshots or error text.

## Project-specific considerations
ProviderDetail is keyed by provider id precisely so one provider's typed key cannot appear under another's name. That class of bug is what this skill exists to prevent.

## Verification checklist
- Key lifecycle (enter, mask, store, send, remove) verified in code and tests.
- Claims about storage protection match the implementation.
- Upgrade path recorded as a decision candidate, not silently shipped.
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
5. If hardening is approved later, migrate without losing existing keys and prove removal still works.
