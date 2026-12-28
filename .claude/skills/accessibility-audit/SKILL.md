---
name: accessibility-audit
description: Audit the iOS-style controls and screens for screen-reader correctness, target size, contrast and operable alternatives to every gesture. Use when new custom controls (slider, switch, segmented) or sheets; owner or TalkBack/VoiceOver reports of unlabeled or inoperable elements; contrast changes in theme tokens.
---

# Accessibility Audit

## Purpose
Audit the iOS-style controls and screens for screen-reader correctness, target size, contrast and operable alternatives to every gesture.

## When to use
- New custom controls (slider, switch, segmented) or sheets.
- Owner or TalkBack/VoiceOver reports of unlabeled or inoperable elements.
- Contrast changes in theme tokens.

## When to skip
- Skip when nothing user-visible changes and no control behaviour is affected.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/components/IOSSlider.tsx`
- `app/src/components/IOSSwitch.tsx`
- `app/src/components/IOSSegmented.tsx`
- `app/__tests__/ios-controls.test.tsx`
- `app/__tests__/rendered-contrast.test.tsx`

## Step-by-step workflow
1. Check every interactive element for role, label and state (checked, selected, disabled).
2. Sliders must expose adjustable behaviour and respond to accessibility increment/decrement, not only touch.
3. Touch targets: 44 pt class minimums, with hitSlop only where visual size is standard (the 51x31 switch).
4. Verify colour contrast for text and control states in light and dark, solid and glass.
5. Test with the render tests, then list what still needs a real screen reader pass.

## Engineering best practices
- Tokens and components over one-off values; the theme is the system.
- Both appearance axes and both materials, every time.
- 44 pt class targets and honest disabled states.
- Device screenshots outrank sandbox renderings; encode found defects as tests.

## Common failure patterns
- A draggable slider that a screen reader cannot adjust.
- Icon-only buttons without labels.
- State shown by colour alone.
- Disabled controls that still respond or still announce as enabled.

## Project-specific considerations
House standards already encoded in tests: slider exposes value text and adjustable actions, switch exposes checked state, segmented exposes radiogroup/radio with selected state.

## Verification checklist
- ios-controls accessibility assertions pass.
- Contrast tests pass in all four axis combinations.
- Unverified device assistive-tech behaviour is listed, not assumed.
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
5. If a future control cannot be made operable by assistive tech, do not ship it gesture-only.
