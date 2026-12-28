# ARCHITECTURE.md — Evorez Ai system layout

How the app is put together today, and where the permanent engineering
system sits around it. For requirements see `MASTER_SPEC.md`; for
evidence see `TEST_REPORT.md`.

## Stack

| Layer | Choice | Notes |
|---|---|---|
| UI | React Native 0.87.1, TypeScript, New Architecture | Screens and components under `app/src/` |
| Local inference | llama.rn 0.13.1 (llama.cpp, CPU) | Prebuilt native artifacts; one repo patch in `app/patches/` |
| Files | @dr.pogodin/react-native-fs | Model downloads, staging, import copies |
| Persistence | AsyncStorage | Settings, provider configs, conversations, selection |
| Cloud | OpenAI-compatible HTTP + XHR/SSE streaming | BYOK; see `app/src/llama/cloud/` |
| Build/release | Gradle via CI only | No local Android SDK in the sandbox; tag-driven workflow |
| Preview | Vite web render of the real screens | Assertion-based checks, not screenshots |

There is no Kotlin UI, no Jetpack Compose and no Room in the tree;
`app/android/` is the standard React Native shell. Skills for those
stacks are installed as reference-only (see `SKILLS_REGISTRY.md`).

## Source map

```
app/
  App.tsx                  Tab shell + pushed Cloud Models route
  src/
    screens/               ChatScreen, ModelsScreen, CloudScreen, SettingsScreen
    components/            Composer, ChatHeader, NavBar, ListSection, Icon,
                           IOSSwitch, IOSSlider, IOSSegmented, ModelPickerSheet,
                           TabBar, Drawer, Markdown, MessageBubble, ...
    llama/
      engine.ts            llama.rn lifecycle: load, generate, stop, unload
      gguf.ts              GGUF header parser, metadata, adapter detection
      catalog.ts           Curated catalogue entries
      discovery.ts         HuggingFace search and top-GGUF discovery
      hf.ts                HuggingFace API client (likes, sizes, files)
      downloader.ts        Resumable downloads, staging, verification
      fs.ts                Filesystem helpers and error normalisation
      sort.ts              Model ordering (likes, exact size, name)
      cloud/
        providers.ts       Provider presets, cloud model ids, catalogue entries
        client.ts          /models listing, connection test, XHR/SSE streaming
    agent/
      runner.ts            Owns a turn: history, system prompt, local vs cloud routing
      tools.ts             Agent tool definitions used by the runner
    store/
      AppContext.tsx       App state: models, conversations, cloud providers, lifecycle
      settings.ts          Persisted settings shape and legacy-tolerant loading
      conversations.ts     Conversation persistence helpers
      chat.ts              Chat domain helpers
    theme/
      index.ts             Tokens: colours, AMOLED dark, solid/glass palettes, iOS control tokens
      ThemeProvider.tsx    Resolves Appearance x Material, exposes tokens to screens
  __tests__/               Jest suites (26 at v0.5.0)
  patches/                 llama.rn+0.13.1.patch (SoC regex + thinking tags)
  scripts/                 Native-artifact verification, APK size report
preview/                   Real-screen web preview + check.mjs assertions
skills/                    Vendored skills: ui-ux-pro-max, apple-design, phone-llm
.claude/skills/            45 project skills (index: SKILLS_REGISTRY.md)
.claude/hooks/             Claude Code hooks: session_start, user_prompt_submit,
                           post_tool_use, stop (registered in .claude/settings.json)
scripts/verify_pipeline.py Structural validator for the engineering system
tests/test_pipeline.py     Validator and hook behaviour tests (Python unittest)
.github/workflows/         ci.yml (JS gates), release.yml (tag APK), pipeline.yml (system)
```

## Data flow — local turn

Composer → ChatScreen gate (model selected?) → AppContext →
runner builds messages (system prompt + persona + history) → engine.ts
loads context if needed (memory preflight first) → llama.rn streams
tokens → UI deltas. Stop flips the turn signal the engine honours.
Conversations persist locally; nothing leaves the device.

## Data flow — cloud turn

Same assembly in the runner, then the gate in ChatScreen requires:
provider key configured, cloud model explicitly selected, and the
"Send prompts to a provider" permission on. The cloud client POSTs to
`{base}/chat/completions` with `stream: true`, reads cumulative XHR
progress text consuming only new bytes, cuts SSE `data:` frames, and
calls back per delta. GET `{base}/models` powers the connection test
and model listing in CloudScreen. The composer names the provider
while a cloud model is selected.

Cloud catalogue ids encode routing: `cloud:<providerId>:<modelId>`
(model ids may themselves contain colons, e.g. OpenRouter `:free`
suffixes; parsing splits on the first colon only).

## Persistence inventory (all on-device)

- Settings: appearance, material, generation parameters, persona,
  performance, agent/memory options, permission switch, provider
  configs (`apiKey`, `baseUrl`, `model` per provider), selected model.
- Conversations: stored via the conversations store; most recent
  resumes on launch.
- Model files: downloaded/imported GGUFs in app storage; catalogue
  downloads are remembered so they list once.

Loaders are legacy-tolerant: older saved shapes must keep loading
(this is why some defaults are compatibility choices, e.g. the cloud
permission default).

## Release architecture

Tag `v*` → release workflow: JS gates → native-artifact verification →
Gradle release APK build (CI injects SDK and signing inputs) → assets
attached to the GitHub release (`Evorez.Ai.apk` + verification report).
JS jobs set RNLLAMA_SKIP_POSTINSTALL so they never depend on the large
native-artifact downloads. The APK contains no models.

## Engineering-system architecture

`EXECUTION_PIPELINE.md` is the canonical workflow; `CLAUDE.md` keeps
the short version for Claude Code and `AGENTS.md` mirrors it for other
agents. Hooks automate entry (context restore, per-prompt reminder,
Python syntax feedback, stop guard) only inside Claude Code sessions;
elsewhere the documents are the fallback. `scripts/verify_pipeline.py`
checks structure and references; `tests/test_pipeline.py` exercises
the validator and hooks directly; `.github/workflows/pipeline.yml`
runs both on every pull request. None of this proves app runtime
behaviour — that remains Jest, the preview check, CI release runs and
owner device evidence.
