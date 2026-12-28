---
name: thermal-management
description: Respect phone thermals: sustained generation and downloads throttle, and the app should degrade gracefully instead of cooking the device. Use when long generations or big downloads on modest phones; benchmarks that decay over time; settings defaults for sustained use.
---

# Thermal Management

## Purpose
Respect phone thermals: sustained generation and downloads throttle, and the app should degrade gracefully instead of cooking the device.

## When to use
- Long generations or big downloads on modest phones.
- Benchmarks that decay over time.
- Settings defaults for sustained use.

## When to skip
- Skip when there is no measurable cost being debated and no device evidence could be produced either way.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/llama/downloader.ts`
- `app/src/store/settings.ts`
- `README.md`
- `TEST_REPORT.md`

## Step-by-step workflow
1. Treat sustained load as the real scenario; short bursts flatter every device.
2. Record thermal conditions in any benchmark you quote.
3. Prefer smaller contexts and quants guidance over heroic thread counts for long sessions.
4. Keep the UI responsive while hot: thinking indicators and stop must work.
5. Do not add thermal sensors or throttling hacks without a verified Android API path.

## Engineering best practices
- Measure under named conditions before and after changing one variable.
- Cancellation must terminate real work, not just hide progress.
- No polling loop without an exit; no retry without a visible state.
- Label estimates as estimates, always.

## Common failure patterns
- Quoting cold-device burst speeds as sustained speeds.
- Presenting thermal state as an app bug when it is physics.
- Background work that ignores the user's battery and heat budget.
- UI freezes while the engine is throttled.

## Project-specific considerations
This app has no verified thermal-telemetry path today; the skill governs measurement honesty and safe defaults rather than inventing sensors.

## Verification checklist
- Benchmarks state thermal conditions.
- Guidance favours sustainable settings for long use.
- Stop and cancel remain responsive under load (tests plus device when possible).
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
5. If a thermal claim cannot be measured here, label it guidance and put the device check in the pending list.
