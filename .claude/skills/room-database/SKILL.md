---
name: room-database
description: Judge Room adoption honestly for this project. Persistence today is AsyncStorage for settings and conversations; Room enters only if native structured storage is genuinely needed. Use when a feature needs relational queries, migrations or large local datasets; conversation or model metadata outgrows key-value storage; reviewing a proposal to add Room to the Android shell.
---

# Room Database

## Purpose
Judge Room adoption honestly for this project. Persistence today is AsyncStorage for settings and conversations; Room enters only if native structured storage is genuinely needed.

## When to use
- A feature needs relational queries, migrations or large local datasets.
- Conversation or model metadata outgrows key-value storage.
- Reviewing a proposal to add Room to the Android shell.

## When to skip
- Skip when the change is pure TypeScript UI or store logic with no Android shell, lifecycle or native surface involved.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/store/settings.ts`
- `app/src/store/conversations.ts`
- `app/src/store/AppContext.tsx`
- `ARCHITECTURE.md`

## Step-by-step workflow
1. Measure the current store: shapes, sizes, access patterns, migration needs.
2. State what Room would buy that AsyncStorage does not, in concrete terms.
3. If adopted, design entities, schema versioning and destructive-migration refusal from day one.
4. Plan the bridge: RN side reads/writes through a native module with typed contracts.
5. Never ship a destructive migration that wipes user conversations or settings.

## Engineering best practices
- Prefer JS-layer fixes when the RN shell can own the behaviour.
- Never claim native behaviour from TypeScript results.
- Keep storage and lifecycle promises compatible across app restarts.
- Validate native changes through the CI release build or a device.

## Common failure patterns
- Adding Room because it is the textbook answer, not because the data needs it.
- Deleting user data on version bump via fallbackToDestructiveMigration habit.
- Duplicating the source of truth between Room and AsyncStorage during migration.
- Claiming migration safety without an upgrade test.

## Project-specific considerations
Current truth: settings and conversations persist through AsyncStorage with legacy-tolerant loading. No Room schema exists in this tree; this skill is a guardrail for future proposals.

## Verification checklist
- The need is demonstrated with current data shapes and sizes.
- If Room is introduced, existing installs migrate without data loss, proven by a test.
- One source of truth per data kind, stated plainly.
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
5. If the need is hypothetical, recommend staying on the current store and record the decision in DECISIONS.md.
