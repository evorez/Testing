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
| phone-llm | `skills/phone-llm/` | Running GGUF models on a phone (React Native / llama.rn or Termux) |
| 45 project skills | `.claude/skills/<name>/` | Domain workflows from request analysis to release management; index and triggers in `SKILLS_REGISTRY.md`. Load only the relevant ones per task (progressive disclosure). |

Claude Code sessions enforce entry into this pipeline with the project
hooks in `.claude/` (`SessionStart`, `UserPromptSubmit`, `PostToolUse`,
`Stop`; see `.claude/hooks/README.md`). Everywhere else — including
agents without hook support — this file is the instruction-based
fallback and applies unchanged.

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
- Do not publish a release unless the user asks. Published tags
  (`v0.3.0`, `v0.4.0`, `v0.4.1`, `v0.5.0`) are immutable: never move or
  replace them. Fixes after a release ship as a new version (next would
  be `v0.5.1`). Retargeting a tag is only legitimate before its first
  successful publish, with the cancelled run as evidence.

### Verification gates

Before reporting a task complete:

```bash
cd app
npx tsc --noEmit        # types
npx eslint . --quiet    # lint errors
npx jest                # tests
```

And whenever the engineering-system files themselves change, from the
repository root:

```bash
python3 scripts/verify_pipeline.py            # structure, skills, hooks, references
python3 -m unittest discover -s tests         # validator + hook behaviour tests
```

Structural validation proves the *system files* are coherent. It is
never proof that the application runs — that evidence belongs in
`TEST_REPORT.md` (JS gates, preview check, CI release runs, device
screenshots).

---

## Mandatory request entry

For **every** incoming request — including "Hi", "Continue", "Fix it",
"Build APK" or any short or ambiguous instruction — silently, before
responding or modifying code:

1. Check this pipeline and the applicable project instructions
   (`CLAUDE.md`, `AGENTS.md`).
2. Understand the request; determine its category (below).
3. Check `IMPLEMENTATION_STATUS.md`, `SESSION_HANDOFF.md` and
   `KNOWN_ISSUES.md` for the current state and blockers.
4. Inspect relevant existing code when the category needs it.
5. Identify applicable skills from `SKILLS_REGISTRY.md`; load only those.

Lightweight handling: casual messages get a natural reply with no
repository audit and no pipeline narration; question-only requests
never modify code; explicit constraints ("changes mat karna, sirf note
kar") override the urge to implement.

## Request classification

| Type | Meaning | Execution path |
|---|---|---|
| A | Casual conversation | Check silently, reply naturally, no technical work |
| B | Question / explanation | Inspect evidence if needed, answer directly, no code changes |
| C | Research | deep-research skill; primary sources, alternatives, trade-offs |
| D | Bug fix | Reproduce, root-cause, targeted fix, regression coverage, verify |
| E | New feature | Architecture + impact analysis, acceptance criteria, incremental implementation, integration tests |
| F | UI/UX improvement | Inspect current screens, premium-ui-design + design-system skills, verify preview and device evidence |
| G | Performance optimization | Baseline, bottleneck, optimize, re-measure, regression check |
| H | Security / privacy | Inspect data flows, risks, defensive fix, behavior verification |
| I | Build / release | Repo state, build config, required builds and tests, artifact verification, exact report |
| J | Continue / next | Roadmap + handoff + actual repo state; highest-priority authorized unfinished task |

## Master development loop (implementation requests)

The seven steps above expand, for substantial work, into: understand →
inspect → analyze → select skills → research (only when uncertain) →
plan → implement incrementally → self-review the full diff → verify →
evaluate against acceptance criteria → recover by changing strategy
after failure evidence (never the identical retry; deeper diagnosis
after three failed attempts on one root cause) → final review against
the original request → document → deliver an evidence-based report.
Never weaken a test to get green, and never remove requested
functionality merely to pass a build.

## Skill routing examples

- UI lag: root-cause-analysis, compose-performance, motion-physics,
  memory-optimization, regression-testing
- GGUF model crash: llama-cpp-expert, gguf-management, cpp-jni,
  android-ndk, memory-optimization, root-cause-analysis
- Slow token generation: local-inference, cpu-optimization,
  thermal-management, model-benchmarking, memory-optimization
- Cloud API failure: cloud-api-integration, secure-storage,
  security-audit, automated-testing
- New agent feature: ai-agent-engine, architecture-review,
  privacy-audit, security-audit, automated-testing
- Premium redesign: premium-ui-design, design-system,
  interaction-design, motion-physics, accessibility-audit,
  visual-regression
- APK build failure: gradle-build, dependency-analyzer, android-ndk
  when relevant, root-cause-analysis, build-verification

## Quality gates

Gate 1 request understood · Gate 2 existing code inspected · Gate 3
relevant skills applied · Gate 4 architecture compatible · Gate 5
implementation integrated · Gate 6 compilation successful · Gate 7
relevant tests passed · Gate 8 regression checks completed · Gate 9
security and privacy reviewed · Gate 10 user acceptance criteria
satisfied · Gate 11 documentation synchronized · Gate 12 evidence
available. Mark each applicable gate PASS, FAIL, BLOCKED or NOT
APPLICABLE, and explain blocked or failed gates. Blocked verification
is never marked passed.

## Status labels (anti-fake-completion)

- ✅ VERIFIED — implementation exists and relevant verification passed
- 🟡 IMPLEMENTED — code exists, runtime/device verification pending
- 🔧 PARTIAL — some required behavior is incomplete
- ⬜ PLANNED — not started
- ❌ BLOCKED — a concrete blocker prevents progress

Never confuse file creation with implementation, compilation with
runtime functionality, unit tests with device testing, build success
with release readiness, a button with a working feature, simulated
output with inference, or estimated with measured performance. Do not
invent test counts, percentages or completion claims.

## Source protection and autonomous rules

Before significant changes: inspect `git status`, preserve unrelated
user changes, review affected dependencies, keep backward
compatibility and persisted-data migration paths. Never perform
destructive git operations, publish releases, push externally, delete
user data or incur costs without appropriate authorization. Never
expose credentials or commit signing keys. Challenge technically
incorrect assumptions, solve related in-scope defects, do not silently
expand scope, prefer free and open-source solutions, flag paid
infrastructure before incurring it, and communicate with the owner in
natural Hinglish when they write in Hinglish.

## Final response format (engineering work)

✅ Completed — actual changes · 🧠 Skills Used — skills actually
applied · 🧪 Verification — commands with real outcomes · ⚠️ Remaining
— unverified behavior and genuine blockers · 📍 Progress — current
milestone and next action. Simple questions are answered naturally
without forcing this template.
