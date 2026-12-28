---
name: privacy-audit
description: Defend the local-first promise: local models never leave the device, cloud use is gated and disclosed, and stored data stays on the phone. Use when any network feature or cloud routing change; settings defaults that affect data leaving the device; new persistence of prompts, memories or files.
---

# Privacy Audit

## Purpose
Defend the local-first promise: local models never leave the device, cloud use is gated and disclosed, and stored data stays on the phone.

## When to use
- Any network feature or cloud routing change.
- Settings defaults that affect data leaving the device.
- New persistence of prompts, memories or files.

## When to skip
- Skip when there is no measurable cost being debated and no device evidence could be produced either way.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/store/settings.ts`
- `app/src/screens/ChatScreen.tsx`
- `app/src/components/Composer.tsx`
- `README.md`

## Step-by-step workflow
1. Trace every byte that can leave the phone: downloads from HuggingFace, cloud chat to the chosen provider, nothing else.
2. Confirm the gate: cloud sends only with a configured key, a selected cloud model, and the permission switch on.
3. Confirm disclosure: the composer names the provider while a cloud model is selected.
4. Check stored-data inventory: settings (including keys), conversations, downloaded models, all on device.
5. Review copy for promises the code does not keep.

## Engineering best practices
- Measure under named conditions before and after changing one variable.
- Cancellation must terminate real work, not just hide progress.
- No polling loop without an exit; no retry without a visible state.
- Label estimates as estimates, always.

## Common failure patterns
- A local model turn accidentally routed to a provider.
- Cloud sending with permission off or without a selected cloud model.
- Disclosure text that understates where messages go.
- Third-party SDKs phoning home (none should exist here).

## Project-specific considerations
Legacy-compatible default noted honestly: allowCloudModels defaults on for compatibility, but it only matters after provider setup and explicit cloud-model selection. The owner asked that this be explained concretely rather than assumed fine.

## Verification checklist
- Gate behaviour is test-covered (cloud-chat tests).
- Composer disclosure matches the route (tested).
- README safety model matches the code paths.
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
5. If a future default changes, treat it as a privacy decision requiring explicit owner approval and a DECISIONS entry.
