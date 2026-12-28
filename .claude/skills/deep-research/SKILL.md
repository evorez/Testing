---
name: deep-research
description: Verify APIs, versions and technical claims against primary sources, then compare alternatives with costs, limitations and licence or quota trade-offs. Use when an API, dependency or version might have changed since training data; choosing between libraries, providers or model runtimes; any claim that depends on a provider's current limits or pricing.
---

# Deep Research

## Purpose
Verify APIs, versions and technical claims against primary sources, then compare alternatives with costs, limitations and licence or quota trade-offs.

## When to use
- An API, dependency or version might have changed since training data.
- Choosing between libraries, providers or model runtimes.
- Any claim that depends on a provider's current limits or pricing.

## When to skip
- Skip when the request is casual conversation (Type A) or a pure question (Type B) and no engineering decision is actually being made.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/package.json`
- `README.md`
- `EXECUTION_PIPELINE.md`

## Step-by-step workflow
1. Frame the exact questions that the decision depends on.
2. Go to primary sources first: official docs, release notes, upstream source, registry metadata.
3. Check the version this repository actually pins (package.json and lockfile), not the newest version.
4. Compare at least two alternatives in a small table: capability, cost, quota, licence, risk.
5. Record source, version and access date. If a source could not be reached, say so plainly.

## Engineering best practices
- Evidence before opinion: quote the file, command or measurement behind each claim.
- Smallest sufficient response: match depth to the request type (A-J).
- State assumptions explicitly when proceeding without asking.
- Separate verified facts, estimates and unknowns in every summary.

## Common failure patterns
- Relying on a blog post or a search snippet as if it were a specification.
- Inventing an endpoint, header or dependency version that was never verified.
- Quoting provider free-tier limits from memory months later.
- silently using a paid service without flagging the cost.

## Project-specific considerations
In this sandbox outbound network is limited to a small host allowlist; an unreachable doc site was measured (curl returned 000 for the Claude hooks docs) and must be reported as unverified, not guessed.

## Verification checklist
- Every load-bearing claim traces to a primary source with a version.
- Alternatives and trade-offs are compared, not just the favourite.
- Costs, quotas and unknowns are stated, including 'could not verify'.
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
5. Re-run the research scope with different primary sources. If a fact cannot be verified, mark the decision blocked on that fact and continue independent work.
