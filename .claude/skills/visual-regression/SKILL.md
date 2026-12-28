---
name: visual-regression
description: Guard the look of the app with the strongest evidence available here: real-screen preview assertions in the sandbox, owner device screenshots as the final authority. Use when layout, chrome or token changes that could shift pixels; owner screenshots showing a defect source reading missed; preview changes that add or rename screens.
---

# Visual Regression

## Purpose
Guard the look of the app with the strongest evidence available here: real-screen preview assertions in the sandbox, owner device screenshots as the final authority.

## When to use
- Layout, chrome or token changes that could shift pixels.
- Owner screenshots showing a defect source reading missed.
- Preview changes that add or rename screens.

## When to skip
- Skip when nothing user-visible changes and no control behaviour is affected.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `preview/scripts/check.mjs`
- `preview/src/Preview.tsx`
- `TEST_REPORT.md`

## Step-by-step workflow
1. Run the preview check: it renders the real screens headlessly and asserts content and control presence.
2. Remember its limits: DOM assertions are not screenshots, and a passing check is not a device pass.
3. When the owner sends a device screenshot, measure it (colour, position, size) before theorizing.
4. Encode every device-found visual defect as a regression test where the layer allows it.
5. Report visual verification honestly in three tiers: preview assertions, tests, device (pending or confirmed).

## Engineering best practices
- Tokens and components over one-off values; the theme is the system.
- Both appearance axes and both materials, every time.
- 44 pt class targets and honest disabled states.
- Device screenshots outrank sandbox renderings; encode found defects as tests.

## Common failure patterns
- Claiming a screen looks right because markup rendered.
- Skipping the preview after a token change.
- Explaining away a device screenshot instead of fixing from it.
- No headless browser is available here, so screenshot diffing in-sandbox is not possible; do not pretend otherwise.

## Project-specific considerations
Precedents: the grey Android scroll-indicator bar and the slider fill overshoot were both caught from device evidence and encoded as tests. Headless Chromium is unavailable in this sandbox (install failed), which is why the preview asserts on rendered markup.

## Verification checklist
- Preview check passes with all assertions.
- Device-found defects have regression tests (scroll indicator, slider fill).
- Final report separates preview evidence from device evidence.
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
5. If visual truth needs pixels, ask for the device screenshot and say precisely which screen and state are needed.
