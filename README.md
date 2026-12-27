# PhoneAI — your own AI, on your own phone

**Runs any GGUF model fully offline. No account. No API key. No per-token cost.**
React Native + [llama.rn](https://github.com/mybigday/llama.rn) (llama.cpp over JSI).

---

## 🎯 What this is

| | |
|---|---|
| 🧠 **Model** | Any GGUF — Llama 3.2, Qwen3, Gemma 4, Mistral, Phi… including abliterated ("uncensored") builds |
| 🔌 **Engine** | llama.cpp compiled for arm64, wrapped as a React Native native module |
| 🕵️ **Agent** | Tool-calling loop: calculator, file reads, optional web fetch |
| 🧩 **Model manager** | Downloads from HuggingFace, shows true size + RAM fit before you commit |
| 📱 **Build** | One `npm install` → one gradle command → installable `.apk` |

Everything runs **on the device**. Your prompts never leave it.

---

## 🚀 Quick start

```bash
cd app
npm install
npm run android          # debug build → phone
```

Release APK (what you'll actually use):

```bash
npm run apk:release
# → app/android/app/build/outputs/apk/release/app-release.apk
```

Full walkthrough with signing, NDK versions and troubleshooting:
**[`docs/BUILD_APK.md`](docs/BUILD_APK.md)**

---

## 📦 The models

Every entry in `app/src/llama/catalog.ts` was verified against the live
HuggingFace API — real repos, real filenames, real licences.

| Model | Params | Uncensored | Notes |
|---|:--:|:--:|---|
| Llama 3.2 3B Instruct | 3B | — | Best all-round pick on a 6–8 GB phone |
| Llama 3.2 3B (IQ4_XS) | 3B | — | Smaller/faster variant of the above |
| Gemma 4 E2B it | E2B | — | Vision-capable (needs the mmproj file) |
| **Llama 3.2 1B — Abliterated** | 1B | ✅ | Smallest uncensored build — runs on 4 GB |
| **Llama 3.2 3B — Abliterated** | 3B | ✅ | Uncensored sweet spot on 6–8 GB |
| **Qwen3 1.7B — Abliterated** | 1.7B | ✅ | Best multilingual + reasoning per MB |
| **Gemma 4 E2B — ARA Abliterated** | E2B | ✅ | Uncensored **and** multimodal |

Sizes and RAM estimates are fetched live from the Hub at runtime — the app
never shows a made-up number.

### Which one for your phone?

```
runtime RAM ≈ GGUF file size × 1.5
```

| Free RAM | Pick | Expected speed |
|---|---|---|
| 4 GB | Llama 3.2 1B — Abliterated (~0.8 GB) | ~8–12 tok/s |
| 6 GB | Qwen3 1.7B — Abliterated (~1.1 GB) | ~10–18 tok/s |
| 8 GB | Llama 3.2 3B (~2.0 GB) | ~15–30 tok/s |
| 12 GB+ | Llama 3.2 3B + longer context | ~15–25 tok/s |

> "Expanded"/virtual RAM is swap — it's disk-backed and makes inference crawl.
> The app reads **physical** RAM from `ActivityManager.MemoryInfo` via its own
> `DeviceMemory` native module, so it never over-promises.

---

## 🧠 The agent

The model doesn't *do* things — it emits tool calls, and this app executes them:

```
user → model plans → tool call JSON → executor runs it → result fed back → model answers
```

Built-in tools:

| Tool | Offline? | Notes |
|---|:--:|---|
| `calculator` | ✅ | Real recursive-descent parser — **never `eval`** |
| `current_datetime` | ✅ | Optional IANA timezone |
| `read_text_file` | ✅ | Confined to the app workspace, path traversal blocked |
| `web_fetch` | ⬜ opt-in | Off by default; needs Settings → "Allow network tools" |

The loop is capped at 5 turns so a confused 1B model can't burn your battery.

---

## 📁 Layout

```
.
├── app/                          React Native app
│   ├── src/
│   │   ├── llama/                engine, catalog, HuggingFace client, downloader
│   │   ├── agent/                tool registry + tool-calling loop
│   │   ├── screens/              Chat, Models, Settings
│   │   ├── components/           MessageBubble, ModelCard
│   │   ├── store/                AppContext, persistence
│   │   └── theme.ts              dark theme + RAM estimation helpers
│   ├── android/app/src/main/java/com/phoneai/devmem/
│   │                             DeviceMemory native module (real RAM)
│   ├── patches/llama.rn+0.13.1.patch
│   │                             use-after-free fix + SoC regex fix
│   └── __tests__/                20 tests (tool safety, catalog, app shell)
│
├── skills/                       reusable agent skills (see below)
├── docs/
│   ├── BUILD_APK.md               APK build guide
│   └── TERMUX.md                  the no-APK route: llama.cpp straight on the phone
├── scripts/fetch-tools.sh        clones the reference implementations
└── tools/                        (gitignored) reference clones
```

---

## 🧰 Skills

Reusable instructions for building personal AI systems — written for agents
(and for you) to load on demand:

| Skill | What it covers |
|---|---|
| [`skills/SKILL.md`](skills/SKILL.md) | The personal-AI stack: model selection by RAM, the three levels of "editing" a model, agent safety rails, uncensored models, image pipelines, the self-improvement loop |
| [`skills/phone-llm/SKILL.md`](skills/phone-llm/SKILL.md) | On-device inference: the exact llama.rn API, Android rules, KV-cache tricks, file-picking pitfalls |

Reference implementations cloned into `tools/` (gitignored):

- `tools/pocketpal-ai` — a production RN on-device LLM app (model manager,
  RAM rules, agent loop). The source of the crash-fix patch.
- `tools/llama.cpp` — the engine, plus Termux/Android build scripts.
- `tools/llama.rn` — the React Native bridge.

---

## ✅ Quality gates

```bash
cd app
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # 20 tests
```

All green. The test suite covers the parts that actually matter:
the calculator parser can't be talked into executing JavaScript, and file
reads can't escape the workspace (a real traversal bug the tests caught
during development — see `resolveWithinRoot` in `src/agent/tools.ts`).

---

## 🔒 Safety model

- **No cloud.** Nothing is sent anywhere except model downloads (HuggingFace)
  and — only if you enable it — `web_fetch`.
- **No `eval`.** The calculator is a hand-written parser.
- **Sandboxed files.** Tool file access is normalised and confined to the app's
  own documents directory.
- **Network tools off by default.**
- **Model weights are yours to choose.** Nothing is bundled in the APK.

---

## 📄 Licences

The **app** is yours. The **models** are not — Llama 3.2 uses the Llama
Community License; Qwen3 and Gemma are Apache 2.0. Check before you ship.

Uncensored (abliterated) builds are fine for personal and research use.
Don't publish them as a public service.
