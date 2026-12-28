---
name: premium-ui-design
description: Design and review screens to the polished native-iOS standard this app adopted, governed by the vendored ui-ux-pro-max and apple-design skills, not by taste alone. Use when any screen redesign or visual overhaul; Liquid Glass chrome, grouped lists or typography decisions; the owner screenshots a screen and says it does not look finished.
---

# Premium UI Design

## Purpose
Design and review screens to the polished native-iOS standard this app adopted, governed by the vendored ui-ux-pro-max and apple-design skills, not by taste alone.

## When to use
- Any screen redesign or visual overhaul.
- Liquid Glass chrome, grouped lists or typography decisions.
- The owner screenshots a screen and says it does not look finished.

## When to skip
- Skip when nothing user-visible changes and no control behaviour is affected.
- Skip when a more specific skill fully owns the task and this one would only duplicate its checks.

## Required inputs
- The user request in its original words, constraints included (including any do-not-change instruction).
- Current git state and the relevant implementation status from IMPLEMENTATION_STATUS.md.
- Acceptance criteria for the outcome, or an explicit statement of what evidence is missing.

## Relevant source files
- `skills/ui-ux-pro-max/SKILL.md`
- `skills/apple-design/SKILL.md`
- `app/src/theme/index.ts`
- `app/src/screens/SettingsScreen.tsx`

## Step-by-step workflow
1. Read the applicable vendored skill before changing anything visible.
2. Inspect the current screen (source and, when available, the preview) and name the hierarchy problems.
3. Work in tokens: type scale, spacing, radii, glass and solid materials from the theme.
4. Keep the two axes independent: Appearance (light/dark) and Material (solid/glass).
5. Verify with the preview check and, ultimately, owner device screenshots.

## Engineering best practices
- Tokens and components over one-off values; the theme is the system.
- Both appearance axes and both materials, every time.
- 44 pt class targets and honest disabled states.
- Device screenshots outrank sandbox renderings; encode found defects as tests.

## Common failure patterns
- A lightly restyled screen passed off as a redesign (explicitly rejected by the owner).
- Glass effects that tank contrast or hide content.
- One-off hex values instead of theme tokens.
- Layout that only works at one screen width.

## Project-specific considerations
Standing owner requirements: iOS grouped-list Settings, Apple-style switches and icons, Liquid Glass restraint, and a chat composer that is visibly full-size. The vendored skills under skills/ are the authority; this project skill routes to them.

## Verification checklist
- Vendored skill guidance was actually consulted and cited in the work.
- Preview assertions pass; device screenshots remain the final authority.
- Both appearance and material axes were checked.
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
5. If guidance conflicts, owner requirements win, then apple-design for platform behaviour, then ui-ux-pro-max data.
