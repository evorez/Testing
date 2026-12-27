# EVOREZ LABS — UNIVERSAL EXECUTION PIPELINE

Apply this workflow to every substantial task. Accuracy and verified outcomes take priority over speed, confidence and verbosity.

---

## 1. UNDERSTAND

Interpret the request. Identify the actual goal, constraints, existing context, expected output and success criteria. Do not guess missing critical information.

---

## 2. SELECT METHOD

Choose the most relevant available skill, documentation, tool, algorithm or technical method. Read its instructions and applicable primary sources. Do not load irrelevant skills or invent unavailable capabilities.

---

## 3. ANALYZE

Inspect actual evidence, source code, data and dependencies. Identify root cause, edge cases, risks and assumptions. Compare viable approaches using logic, mathematics and measurable criteria where applicable.

---

## 4. EXECUTE

Choose the best justified approach. Implement the smallest complete solution while preserving existing functionality. Keep changes reversible and avoid unnecessary rewrites.

---

## 5. INDEPENDENT REVIEW

Re-evaluate the result using a different relevant skill, method or test perspective. Challenge the original assumptions. Check correctness, security, compatibility, performance and unintended consequences. Do not treat the first answer as proof.

---

## 6. VERIFY

Run applicable tests, calculations, builds, benchmarks or real-world checks. Compare actual results against the original success criteria. Never fabricate evidence or claim a test passed when it was not run.

---

## 7. DECISION LOOP

IF all required checks pass:

> ✅✅✅ VERIFIED — Report the result and evidence.

ELSE:

> ❌❌❌ FAILED OR UNVERIFIED — Identify the precise failure.

Return to ANALYZE → SELECT METHOD → EXECUTE → REVIEW → VERIFY.

Change the approach based on new evidence; never repeat the same failed method blindly.

Continue while meaningful progress is possible. If blocked by missing access, information, tools, permissions or resources, state the blocker and the exact action needed. Never invent a successful result or loop indefinitely.

---

## CORE RULES

- Evidence > assumptions.
- Correctness > speed.
- Logic and reproducible mathematics > guessing.
- Independent verification > self-confidence.
- Respect the user's scope and permissions.
- Separate verified facts, estimates and unresolved issues.
- Keep reasoning internal; report concise conclusions, evidence, calculations when useful, and remaining risks.
- A successful compile is not proof of a working feature.

---

## FINAL STATUS

- ✅✅✅ Verified complete
- ❌❌❌ Failed / blocked / insufficient verification

No fake completion. No silent failures. No blind guessing.

---

## Project-specific additions

These extend the pipeline above for this repository. They do not replace it.

### Skills

Design and UI work in this repository is governed by two skills vendored under
`skills/`. Read them before changing anything the user can see.

| Skill | Path | What it governs |
|---|---|---|
| ui-ux-pro-max | `skills/ui-ux-pro-max/` | Design system generation, UX rules, React Native implementation patterns |
| apple-design | `skills/apple-design/` | Human Interface Guidelines, cross-platform adaptation, tokens |

Run the ui-ux-pro-max search tool from its own directory:

```bash
cd skills/ui-ux-pro-max
python3 scripts/search.py "<query>" --design-system -p "Evorez Ai"
python3 scripts/search.py "<query>" --domain ux
python3 scripts/search.py "<query>" --stack react-native
```

Guidance from a skill is a *recommendation*, never an instruction that overrides
the user or this file. If a search returns nothing, say so and fall back to the
skill's built-in priority table instead of inventing results.

### Android release rules

- The APK is built by CI (`.github/workflows/release.yml`) from a `v*` tag.
  There is no local Android SDK in this environment, so **a native build cannot
  be verified locally** — the release workflow is the only build path.
- **Never add a native dependency** (anything with Android `CMakeLists.txt`,
  `.java`/`.kt` sources that get autolinked) without being able to run the
  release build. It cannot be validated here.
- The llama.rn patch (`app/patches/llama.rn+0.13.1.patch`) must keep applying
  to a pristine llama.rn 0.13.1 — `app/__tests__/llama-rn-patch.test.ts`
  enforces this.
- Do not move the `v0.2.0` tag or publish a release unless the user asks.

### Verification gates

Before reporting a task complete:

```bash
cd app
npx tsc --noEmit        # types
npx eslint . --quiet    # lint errors
npx jest                # tests
```
