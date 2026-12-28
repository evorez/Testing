---
name: motion-physics
description: Make animation feel native and honest: iOS-style curves, correct animation drivers, and motion that never breaks state while looking smooth. Use when switch, segmented control or sheet animation work; animations that snap, lag or silently do not run; reduced-motion or performance concerns in animated chrome.
---

# Motion Physics

## Purpose
Make animation feel native and honest: iOS-style curves, correct animation drivers, and motion that never breaks state while looking smooth.

## When to use
- Switch, segmented control or sheet animation work.
- Animations that snap, lag or silently do not run.
- Reduced-motion or performance concerns in animated chrome.

## When to skip
- Skip when nothing user-visible changes and no control behaviour is affected.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/components/IOSSwitch.tsx`
- `app/src/components/IOSSegmented.tsx`
- `app/src/components/IOSSlider.tsx`
- `app/__tests__/ios-controls.test.tsx`

## Step-by-step workflow
1. Name the property being animated and pick a driver that supports it: transforms on the native driver, colours on the JS driver.
2. Use iOS-like timing (short cubic curves with ease-out) instead of linear or bouncy inventions.
3. Ensure the end state is identical to the static state; animation is decoration over a correct layout.
4. Test the control's behaviour (value, roles, disabled state) separately from its motion.
5. Respect platform reduced-motion expectations where the OS exposes them.

## Engineering best practices
- Tokens and components over one-off values; the theme is the system.
- Both appearance axes and both materials, every time.
- 44 pt class targets and honest disabled states.
- Device screenshots outrank sandbox renderings; encode found defects as tests.

## Common failure patterns
- Asking the native driver to animate backgroundColor, which it refuses silently (a real bug caught here).
- Half-open states that leave a switch or capsule visually between values.
- Animating layout properties that thrash on low-end phones.
- Motion that hides a missing state change.

## Project-specific considerations
House pattern: IOSSwitch moves the knob on the native driver and fades track colour on the JS driver, in the same 220 ms curve. IOSSegmented slides its capsule on the native driver against a measured inner row.

## Verification checklist
- ios-controls tests pass for switch, slider and segmented behaviour.
- Driver choice per animated property is correct and commented where non-obvious.
- End states match static rendering.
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
5. If an animation cannot be verified visually here, verify logic by test and label the feel unverified pending device.
