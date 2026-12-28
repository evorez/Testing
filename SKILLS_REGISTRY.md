# SKILLS_REGISTRY.md — Evorez Ai skill index

Canonical index of every skill available to agents in this repository.
Load only the skills a task actually needs (progressive disclosure);
routing examples live in `EXECUTION_PIPELINE.md`.

- **Project skills (45):** installed under `.claude/skills/<name>/SKILL.md`.
  These are custom, project-scoped instructions written for this codebase.
  They are not official or built-in vendor skills.
- **Vendored skills (3):** pre-existing skills under `skills/`, reused as-is.
- **Validation for every row:** `python3 scripts/verify_pipeline.py`
  (frontmatter, unique names, required sections, no duplicate bodies,
  registry match) plus `python3 -m unittest discover -s tests` for the
  validator and hook behaviour.

Availability wording is honest about stack fit: the app UI is React
Native TypeScript today, so Kotlin/Compose/Room/NDK/JNI skills are
reference-only until such code exists in the tree. "Reference-only"
still means installed and loadable when that day comes.

| Skill | Purpose | Trigger conditions | Related skills | Dependencies | Availability |
|---|---|---|---|---|---|
| `request-analyzer` | Classify requests A–J and define outcome, constraints, acceptance criteria before acting | Ambiguous, short or kickoff requests ("Continue", "Fix it", "LFG") | implementation-planner, impact-analysis | EXECUTION_PIPELINE.md | Installed (project) |
| `deep-research` | Verify APIs, versions and claims against primary sources; compare alternatives | Uncertain API/version facts; provider limits; dependency choices | dependency-analyzer, architecture-review | Primary docs and registries | Installed (project) |
| `architecture-review` | Review boundaries, data flow and persistence before structural changes | Cross-layer features; persistence shape changes; new subsystems | impact-analysis, implementation-planner | ARCHITECTURE.md, DECISIONS.md | Installed (project) |
| `implementation-planner` | Turn a request into sequenced, verifiable slices | Multi-step work; resuming after a break (Type J) | request-analyzer, impact-analysis | ROADMAP.md, SESSION_HANDOFF.md | Installed (project) |
| `dependency-analyzer` | Audit direct dependencies, native weight, licences and patch discipline | Adding/upgrading/removing packages; native dependency proposals | deep-research, gradle-build | app/package.json, lockfile, app/patches | Installed (project) |
| `impact-analysis` | Trace call sites, persistence, tests and docs a change will affect | Shared-code changes; type or default changes; restore-path changes | architecture-review, self-review | AppContext, types, theme | Installed (project) |
| `root-cause-analysis` | Prove why a failure happens before choosing the fix | Bugs, crashes, device screenshots, recurring symptoms | regression-testing, automated-testing | KNOWN_ISSUES.md, failing tests | Installed (project) |
| `self-review` | Fresh-eyes diff review against the original request and gates | Every implementation, before commit or delivery | code-review, build-verification | Full diff, TEST_REPORT.md | Installed (project) |
| `android-expert` | Android host shell: Gradle project, manifest, activity, native wiring | Manifest, install/launch, window or native-module wiring work | android-lifecycle, gradle-build | app/android shell | Installed (project) |
| `kotlin-expert` | Kotlin review for native modules or bridges, when Kotlin exists | .kt sources under app/android or in patches | android-expert, cpp-jni | app/android, patches | Installed — reference-only (no Kotlin sources in tree today) |
| `jetpack-compose` | Compose expertise for genuine Compose code, if ever introduced | Compose modules proposed or present in the Android shell | premium-ui-design, compose-performance | app/android (if Compose lands) | Installed — reference-only (UI is React Native today) |
| `android-lifecycle` | Activity lifecycle, edge-to-edge and keyboard behaviour | Keyboard covering composer; state loss on backgrounding | interaction-design, android-expert | ChatScreen, Composer, keyboard tests | Installed (project) |
| `room-database` | Judge Room adoption and migration safety honestly | Relational storage proposals; schema or migration work | architecture-review, secure-storage | settings/conversations stores | Installed — reference-only (AsyncStorage today) |
| `gradle-build` | Reproducible Gradle configuration and CI release assembly | Build config changes; CI APK failures; size questions | build-verification, dependency-analyzer | app/android Gradle files, release workflow | Installed (project) |
| `android-ndk` | The llama.cpp native boundary: prebuilt artifacts and ABIs | Native artifact, ABI or .so loading problems | cpp-jni, gradle-build | llama.rn prebuilts, artifact verification | Installed — reference-only (prebuilt artifacts consumed) |
| `cpp-jni` | C++/JNI surface review and patch discipline for llama.rn | Changes to the llama.rn patch; native crash evidence | llama-cpp-expert, android-ndk | app/patches, patch test | Installed — reference-only (single patch file) |
| `llama-cpp-expert` | Context creation, sampling, generation and stop via llama.rn | Quality/speed/context problems; load failures; parameter plumbing | local-inference, gguf-management | engine.ts, runner.ts, settings | Installed (project) |
| `gguf-management` | GGUF header metadata, import validation, adapter detection | Importing arbitrary .gguf files; wrong metadata; adapter files | llama-cpp-expert, memory-optimization | gguf.ts, catalog, parser tests | Installed (project) |
| `local-inference` | Fit model, quant and context to phone memory; honest failures | Model/context/thread defaults; OOM during load | memory-optimization, model-benchmarking | engine.ts, settings, ModelsScreen | Installed (project) |
| `cloud-api-integration` | OpenAI-compatible providers: /models, XHR SSE streaming, BYOK, errors | Provider changes; duplicated or lumped tokens; empty model lists | ai-agent-engine, secure-storage, security-audit | cloud/providers.ts, cloud/client.ts | Installed (project) |
| `ai-agent-engine` | One turn engine for local and cloud: routing, tools, stop semantics | Turn execution, Stop behaviour, prompt/history assembly paths | prompt-engineering, cloud-api-integration | runner.ts, tools.ts, ChatScreen | Installed (project) |
| `rag-memory` | Honest memory inventory today; retrieval design guardrails | Retrieval/embeddings proposals; context-window pressure | privacy-audit, architecture-review | conversations/settings stores, runner | Installed — reference-only (no vector store today) |
| `prompt-engineering` | System prompt and persona assembly as tested product code | System prompt, persona or tool-instruction changes | ai-agent-engine, automated-testing | runner.ts, settings, cloud-chat tests | Installed (project) |
| `model-benchmarking` | Reproducible device measurements with conditions attached | Speed or load-time claims; catalogue recommendations | cpu-optimization, thermal-management | engine.ts, catalog, TEST_REPORT.md | Installed (project) |
| `multimodal-ai` | Evaluate vision ambitions against verified runtime support | Image input proposals; multimodal GGUF choices | llama-cpp-expert, privacy-audit | engine.ts, ChatScreen (capability gap) | Installed — reference-only (no vision path today) |
| `premium-ui-design` | Polished native-iOS screens via the vendored design skills | Redesigns, glass chrome, typography and hierarchy work | design-system, interaction-design, visual-regression | skills/ui-ux-pro-max, skills/apple-design | Installed (project) |
| `design-system` | Theme tokens and the independent appearance/material axes | New tokens; contrast fixes; glass vs solid surfaces | premium-ui-design, accessibility-audit | app/src/theme, contrast tests | Installed (project) |
| `motion-physics` | Native-feeling animation: drivers, curves and correct end states | Switch/segmented/sheet animation; silent animation failures | interaction-design, compose-performance | IOSSwitch, IOSSegmented, control tests | Installed (project) |
| `compose-performance` | Frame quality in the current RN UI; Compose method if Compose lands | Scroll jank, re-render storms, streaming updates | motion-physics, root-cause-analysis | Screens, AppContext | Installed (project; RN rendering today) |
| `accessibility-audit` | Roles, labels, states, targets and contrast on custom controls | New controls; screen-reader reports; contrast changes | design-system, interaction-design | iOS controls, contrast tests | Installed (project) |
| `visual-regression` | Preview assertions plus device-screenshot evidence discipline | Pixel-level layout or chrome changes; owner screenshots | premium-ui-design, automated-testing | preview check, preview screens | Installed (project) |
| `interaction-design` | Touch behaviour: sliders, composer, keyboard, disabled states | Composer/slider/sheet changes; gesture conflicts | accessibility-audit, android-lifecycle | Composer, IOSSlider, keyboard tests | Installed (project) |
| `cpu-optimization` | Measured CPU tuning for inference and background work | Slow generation; thread/context defaults; hot phones | model-benchmarking, thermal-management | engine.ts, downloader, settings | Installed (project) |
| `memory-optimization` | RAM budgets: weights, KV cache, staging, cleanup | OOM during load; download staging races; partial files | local-inference, gguf-management | engine, downloader, fs layer | Installed (project) |
| `thermal-management` | Sustained-load honesty and graceful degradation under throttle | Long generations/downloads; decaying benchmark runs | cpu-optimization, model-benchmarking | settings, downloader, README guidance | Installed (project) |
| `battery-optimization` | Deliberate energy cost: cancellation, watchers, retry discipline | Drain reports; polling loops; stop/cancel behaviour | cloud-api-integration, memory-optimization | cloud client, runner, downloader | Installed (project) |
| `security-audit` | Keys, network destinations, release inputs, patch supply chain | New endpoints or providers; workflow/dependency changes | secure-storage, privacy-audit, build-verification | settings store, cloud client, workflows, patch | Installed (project) |
| `privacy-audit` | Local-first promise: gate, disclosure, stored-data inventory | Network features; defaults affecting data leaving device | security-audit, ai-agent-engine | settings, ChatScreen gate, Composer disclosure | Installed (project) |
| `secure-storage` | Key lifecycle today and the OS-keystore upgrade path, stated honestly | Key entry/storage/removal; storage-protection claims | security-audit, cloud-api-integration | CloudScreen, settings store | Installed (project) |
| `automated-testing` | Trustworthy Jest suite and preview check practices | New or flaky tests; coverage for new behaviour | regression-testing, build-verification | app/__tests__, preview check | Installed (project) |
| `regression-testing` | A named guard test for every fixed defect | Bug fixes, refactors, release candidates | root-cause-analysis, automated-testing | Regression suites (load, download, controls, scroll) | Installed (project) |
| `code-review` | Diff-first review: behaviour, failure states, evidence | Before commits and releases; upstream patches | self-review, security-audit | Full diff, DECISIONS.md | Installed (project) |
| `build-verification` | Prove builds: JS gates locally, CI release build for native | Any change pre-commit; release candidates | release-management, gradle-build | Workflows, artifact scripts | Installed (project) |
| `release-management` | Immutable published tags, verified trees, honest notes | Version cuts; retagging decisions; post-release fixes | build-verification, documentation-sync | release workflow, CHANGELOG.md | Installed (project) |
| `documentation-sync` | README, status, changelog, handoff and decisions in agreement | Behaviour changes; version bumps; session handoffs | self-review, release-management | README and the system docs | Installed (project) |
| `ui-ux-pro-max` | Design-system generation, UX rules and RN implementation patterns (vendored) | Designing, building, reviewing or fixing interfaces | premium-ui-design, design-system | skills/ui-ux-pro-max/SKILL.md, its search scripts | Installed — vendored (skills/ui-ux-pro-max) |
| `apple-design` | Apple HIG review: typography, colour, layout, Liquid Glass (vendored) | iOS-style, macOS or Liquid Glass interface work | premium-ui-design, accessibility-audit | skills/apple-design/SKILL.md | Installed — vendored (skills/apple-design) |
| `phone-llm` | Running GGUF models on a phone via llama.rn or Termux (vendored) | Offline AI app or any-GGUF phone work | llama-cpp-expert, gguf-management, local-inference | skills/phone-llm/SKILL.md | Installed — vendored (skills/phone-llm) |

Maintenance rule: adding or renaming a skill requires updating this
registry, `scripts/verify_pipeline.py` (EXPECTED_SKILLS) and the routing
notes in `EXECUTION_PIPELINE.md` in the same change, then re-running the
validator and its tests.
