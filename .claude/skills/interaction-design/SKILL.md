---
name: interaction-design
description: Design touch behaviour that feels native: generous targets, forgiving sliders, honest disabled states and a composer that never shrinks under the keyboard. Use when composer, slider or sheet interaction changes; keyboard avoidance and safe-area work; gesture conflicts between scrolling and controls.
---

# Interaction Design

## Purpose
Design touch behaviour that feels native: generous targets, forgiving sliders, honest disabled states and a composer that never shrinks under the keyboard.

## When to use
- Composer, slider or sheet interaction changes.
- Keyboard avoidance and safe-area work.
- Gesture conflicts between scrolling and controls.

## When to skip
- Skip when nothing user-visible changes and no control behaviour is affected.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/components/Composer.tsx`
- `app/src/components/IOSSlider.tsx`
- `app/src/screens/ChatScreen.tsx`
- `app/__tests__/keyboard-inset.test.tsx`

## Step-by-step workflow
1. Start from platform conventions: 44 pt targets, iOS slider knob behaviour, grouped-list rows.
2. Sliders quantize to steps and ignore touches before layout is known, never jump on stale width.
3. Composer keeps a 44 pt class minimum height and grows with multiline text; send and stop stay reachable.
4. Disabled states must look disabled and do nothing.
5. Verify interaction logic in tests; verify feel and keyboard behaviour on device when possible.

## Engineering best practices
- Tokens and components over one-off values; the theme is the system.
- Both appearance axes and both materials, every time.
- 44 pt class targets and honest disabled states.
- Device screenshots outrank sandbox renderings; encode found defects as tests.

## Common failure patterns
- Step-back to minus/plus steppers after the owner mandated sliders (rejected scope).
- A composer that shrinks when the keyboard opens (previously rejected outcome).
- Touch handlers that fire on stale geometry.
- Stop that does not actually stop the turn.

## Project-specific considerations
Standing rules: numeric settings are sliders only, no steppers; the composer is enlarged (17 pt text, 44 pt minimum) after an owner screenshot showed it shrunk; sliders wait for layout before accepting touches.

## Verification checklist
- keyboard-inset and ios-controls tests pass.
- Touch targets and disabled behaviour match the design system.
- Physical keyboard behaviour is labelled verified only with device evidence.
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
5. If an interaction cannot be felt in the sandbox, ship it with tests and list the device check in KNOWN_ISSUES or STATUS.
