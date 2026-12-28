---
name: rag-memory
description: Reason about memory in this app honestly: persisted conversations and settings today, and what retrieval would require before anyone calls it RAG. Use when proposals to add retrieval, embeddings or long-term memory; conversation context growing beyond the model window; memory or persona settings that should persist across sessions.
---

# RAG and Memory

## Purpose
Reason about memory in this app honestly: persisted conversations and settings today, and what retrieval would require before anyone calls it RAG.

## When to use
- Proposals to add retrieval, embeddings or long-term memory.
- Conversation context growing beyond the model window.
- Memory or persona settings that should persist across sessions.

## When to skip
- Skip when no model, prompt, provider or generation path is touched by the request.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/store/conversations.ts`
- `app/src/store/settings.ts`
- `app/src/agent/runner.ts`
- `app/src/store/AppContext.tsx`

## Step-by-step workflow
1. Inventory current memory: what is stored, where, and what actually enters the prompt.
2. Measure context pressure: history length versus model window for local models.
3. If retrieval is proposed, name the embedding source, index storage, and offline behaviour first.
4. Protect privacy: memory features must respect the local-first promise and the cloud gate.
5. Prototype behind tests with fake stores before touching the runner.

## Engineering best practices
- One path for prompts and history across local and cloud routing.
- Fail with the provider's or parser's own words where available.
- Protect the local-first promise: disclosure follows the route.
- Test failure states (no key, permission off, truncated, adapter) as first-class cases.

## Common failure patterns
- Calling conversation history RAG.
- Shipping an embedding pipeline with no on-device story.
- Sending embeddings or memories to a cloud provider without the gate and disclosure.
- Letting history silently overflow small local contexts.

## Project-specific considerations
Honest baseline: this app persists conversations and settings locally and has no vector store or embedding model today. This skill governs future proposals so the label RAG is never used for history alone.

## Verification checklist
- Current-memory inventory is stated accurately in the design.
- Any retrieval proposal names storage, cost and offline behaviour.
- Privacy gates apply to memory exactly as to chat.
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
5. If the proposal cannot run offline within the app's size budget, present it as a cloud-gated feature or decline it explicitly.
