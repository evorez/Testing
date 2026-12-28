---
name: design-system
description: Maintain the token system in app/src/theme: colours, type, spacing, radii and the independent appearance and material axes everything else consumes. Use when adding a colour, radius or type style; light or dark contrast fixes; translucent glass chrome over scrolling content.
---

# Design System

## Purpose
Maintain the token system in app/src/theme: colours, type, spacing, radii and the independent appearance and material axes everything else consumes.

## When to use
- Adding a colour, radius or type style.
- Light or dark contrast fixes.
- Translucent glass chrome over scrolling content.

## When to skip
- Skip when nothing user-visible changes and no control behaviour is affected.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `app/src/theme/index.ts`
- `app/src/theme/ThemeProvider.tsx`
- `app/__tests__/theme-contrast.test.ts`
- `app/__tests__/rendered-contrast.test.tsx`

## Step-by-step workflow
1. Find the token home first; screens consume tokens, they do not invent values.
2. Check both modes (light/dark) and both materials (solid/glass) for every change.
3. Run contrast tests for text on every surface the change touches.
4. Keep AMOLED blacks honest: true black surfaces with readable secondary text.
5. When a token changes meaning, update its comment and every consumer deliberately.

## Engineering best practices
- Tokens and components over one-off values; the theme is the system.
- Both appearance axes and both materials, every time.
- 44 pt class targets and honest disabled states.
- Device screenshots outrank sandbox renderings; encode found defects as tests.

## Common failure patterns
- Hardcoded colours creeping into screens.
- Glass translucency without a legible solid fallback.
- Contrast that passes in dark mode and fails in light (or the reverse).
- Collapsing Appearance and Material into one switch (they are independent axes).

## Project-specific considerations
Design tokens live in app/src/theme and resolve through ThemeProvider. The preview check includes a translucent-chrome assertion; token work that breaks it is visible immediately.

## Verification checklist
- theme-contrast and rendered-contrast tests pass.
- Token consumers compile with no ad-hoc duplicates introduced.
- Preview chrome assertion still confirms translucency under glass.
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
5. If a value must live in one screen, document why it cannot be a token, in the component comment.
