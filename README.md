# Evorez Ai — your own AI, on your own phone

**Runs any GGUF model fully offline. No account. No API key. No per-token cost.**
React Native + [llama.rn](https://github.com/mybigday/llama.rn) (llama.cpp over JSI).
Built for **Android**.

---

## 🎯 What this is

| | |
|---|---|
| 🧠 **Model** | **Any** GGUF — Llama, Qwen, Gemma, Mistral, Phi, SmolLM, Granite, LFM… including abliterated ("uncensored") builds |
| 🔎 **Discovery** | The Models section syncs HuggingFace's most-liked GGUF builds the moment it opens — no search required — and lets you sort them by size either way. Import a `.gguf` you already have and we read its real metadata out of the file header |
| 🔌 **Engine** | llama.cpp compiled for arm64, wrapped as a React Native native module |
| 🕵️ **Agent** | Tool-calling loop: calculator, file reads, optional web fetch |
| 🎨 **UI** | Atomic-style neutral palette, AMOLED true-black dark mode, an optional iOS 26/27 **glass** material, markdown output, conversation drawer |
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
# → app/android/app/build/outputs/apk/release/Evorez Ai.apk
```

Full walkthrough with signing, NDK versions and troubleshooting:
**[`docs/BUILD_APK.md`](docs/BUILD_APK.md)**


---

## 🧠 Not just Llama

The bundled catalog is a **starting point, not a limit**. Three ways in:

| Path | What happens |
|---|---|
| **Models section** | One place. It syncs the Hub's most-liked GGUF repositories the moment it opens — no search required — folds the curated builds in, and sorts the whole list by likes or by size, either way. Every card downloads and loads in place |
| **Honest failures** | A download that produced no file, a LoRA that cannot be loaded, a model bigger than the phone's memory — each says what is wrong in a sentence, instead of passing on `ENOENT … open failed` or "Failed to load model" |
| **Import** | Hand it a `.gguf` file. The app parses the GGUF header and shows the real name, family, quant and parameter count |

The catalog ships builds from **Llama, Qwen3, Gemma 3, Gemma 4, SmolLM2, LFM2.5 and Granite 4.1** — six uncensored and five standard. Every repo/file pair was verified against the live HuggingFace API.

### Why import works for *any* model

`src/llama/gguf.ts` reads the GGUF container directly:

```
magic "GGUF" | version | tensor_count | kv_count | kv pairs | tensor infos | pad | data
```

It materialises only the handful of keys it needs (`general.name`,
`general.architecture`, `general.file_type`, `general.parameter_count`,
`tokenizer.chat_template`) and *skips* everything else without decoding it.
That matters: the tokenizer vocabulary is ~100k strings and dominates the
header, so decoding everything would mean reading megabytes of text to
display a model name.

The result: a model published this morning, by someone you've never heard of,
works exactly like the ones we ship.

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
> The app reads **physical** RAM from `ActivityManager.MemoryInfo` (Android)
> or `ProcessInfo.physicalMemory` (iOS) via its own `DeviceMemory` native
> module, so it never over-promises.

---

## ☁️ Cloud models

Evorez Ai can talk to a model that is not on the phone. Settings → **Cloud
models → Providers** lists the providers, and each one takes the key it
gives you; the models it offers then appear in the ordinary model picker
next to the ones on the device.

Every provider speaks the same OpenAI API — `GET {base}/models` to list
and `POST {base}/chat/completions` to talk — so one client covers all of
them and the base URL is editable on every one. These services move their
endpoints around, some are only reachable through a proxy, and the person
who knows what their gateway is should not have to wait for a build.

| Provider | Base URL | Free tier | Card needed |
|---|---|---|:--:|
| OpenRouter | `https://openrouter.ai/api/v1` | The `:free` models cost nothing | No |
| FreeModel | `https://freemodel.in/v1` | A million tokens a month | No |
| Groq | `https://api.groq.com/openai/v1` | The free plan | No |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | AI Studio's free tier | No |
| Hugging Face | `https://router.huggingface.co/v1` | A small monthly credit | No |
| NVIDIA | `https://integrate.api.nvidia.com/v1` | The NIM preview endpoints | No |
| Cloudflare | `https://api.cloudflare.com/client/v4/ai/v1` | Ten thousand Neurons a day | No |
| Cerebras | `https://api.cerebras.ai/v1` | Fastest hosted inference | **Yes** — a trial |
| Custom | *your own* | Any OpenAI-compatible server | — |

**No credentials are embedded in the app.** A key is typed in by the person
using it, stored in the app's own private storage, and sent only to the
provider it belongs to.

Two things are worth being blunt about:

- **The free tiers have quotas.** OpenRouter allows 20 requests a minute
  and 50 a day; Gemini, Groq and Hugging Face change theirs from time to
  time. The app does not promise unlimited free service, because it cannot.
- **A cloud model means the message leaves the phone.** A model that runs
  locally never does. Settings has a switch for it — *Send prompts to a
  provider* — and it can be turned off even with a provider configured.
  While a cloud model is selected, the composer names the provider the
  message is going to, because a person who believes everything stays on
  the device should never be wrong about that.

**How the stream works.** React Native's `fetch` is built on XHR and
cannot hand back a readable body, so a response would arrive all at once
and the tokens would appear in one lump. XHR *can* report progress as the
body grows, so the client reads the stream off `xhr.responseText` as it
arrives and cuts the SSE frames out of it. XHR's `responseText` is the
whole body so far rather than the new part, so the client tracks how much
it has already read — otherwise every progress event would hand over the
same tokens again.

---

## 🎨 The interface

The app is built to look and behave like a native iPhone app, because
that is the standard it is measured against.

- **The Settings screen is a grouped list.** A large title, then groups of
  rows inside rounded cards, with a small heading above each group and a
  line of explanation under it — the way the iOS Settings app is laid out.
- **Every switch is the iOS switch** — a 51 × 31 point pill with a 27-point
  white knob that lifts off the surface and travels on a spring. React
  Native's own `Switch` draws the Android switch on an Android phone, so
  the app draws its own instead (`src/components/IOSSwitch.tsx`).
- **Every number is moved with a real slider.** Drag the knob, or press
  the track and it jumps there. The knob is 28 points on a 44-point box,
  the steps are honoured, and a screen reader can nudge it with the
  increment and decrement actions. There are no `−` and `+` buttons.
- **The segmented control is the iOS one** — the selection is a capsule
  that floats *above* the track with a small shadow, and it slides rather
  than jumps.
- **The composer is sized like a text field** — 17-point type on a
  44-point line, growing to six lines before it scrolls, with 38-point
  round buttons that carry a 44-point touch target.
- **The icons are drawn, not typed** — no emoji, no `react-native-svg`
  dependency. `src/components/Icon.tsx` composes each glyph from plain
  views so it tints and scales like everything else. The settings icons
  sit in rounded squares in a colour of their own, the way the iOS
  Settings app does, and each one keeps its colour across the app.

- **Neutral palette, one accent** — a greyscale canvas, grey ink, and one
  ink that does double duty as the accent. Light and dark, following the
  system or forced in Settings.
- **The dark appearance is AMOLED** — the canvas is *true black* (`#000000`),
  so the pixels that are off draw no light at all.
- **An optional glass material** — Settings has two independent axes:
  the appearance (System / Light / Dark) and the material (Solid / Glass).
  Glass turns the floating chrome — the tab bar, the header, the composer,
  the sheets, the drawer — translucent, with a specular edge along its top
  and a soft shadow under it. Apple's rule is that the blur belongs on the
  floating functional layer and never in the content, so the cards the
  content sits on stay solid.
- **Assistant text sits on the canvas**, not in a bubble. The user's message
  gets a soft grey bubble so the two sides stay legible without chrome.
- **Every message can be quoted.** Swipe a card toward the reading
  direction, long-press it, or use its Reply accessibility action to
  reply to the whole message or to an exact selection (code selections
  are byte-exact, whitespace included). The quote sits above the draft,
  renders inside your replying card, reaches the model once as
  attributed quoted context — never as an instruction — and tapping it
  jumps back to the original, highlighted. Removing the quote never
  touches what you typed.
- **A quoted cloud send previews first.** When a reply with a quote is
  headed to a provider, a sheet shows the destination and the exact
  system, history, quote and new-message text that would leave the
  phone. Nothing is sent until you confirm; cancelling sends nothing
  and keeps your draft and quote.
- **Reading older messages stays put.** The thread only auto-follows
  while you are at the bottom; scroll up and a *Latest* chip appears
  instead of the view being dragged away from you. Assistant replies
  also carry the name of the model that wrote them.
- **Markdown is rendered** — headings, lists, bold/italic, and fenced code
  blocks with a dark card. No HTML, no WebView, no 50 KB Markdown library.
- **Conversation drawer** — a sheet on phones, a permanent sidebar at ≥760pt.
- **Thinking indicator** — a gentle three-dot pulse, and a collapsible
  "Thought for Ns" block for models with a reasoning channel.
- **Three working controls at the top of the chat** — the menu button opens
  the conversation drawer, the model name opens the model sheet, and search
  opens the HuggingFace browser.
- **The model sheet lists what can actually run.** Downloaded and
  imported models from the device, plus any cloud model you have set up
  (marked and badged as running on its provider). A catalogue model you
  have not downloaded yet is not a choice you can make here — you get it
  from the Models section instead.
- **Models can be sorted by size, both ways** — *Most liked* is the default
  (the community's favourites lead), *Size ↑* puts the models that fit
  anywhere at the top and *Size ↓* puts the best ones there. The sizes are
  the Hub's real byte counts, not estimates.
---

## 🕵️ The agent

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
├── app/                          React Native app (Android + iOS)
│   ├── src/
│   │   ├── llama/
│   │   │   ├── gguf.ts           GGUF header reader → any model works
│   │   │   ├── hf.ts             Hub client: search, file trees, quants
│   │   │   ├── catalog.ts        curated builds across 6 families
│   │   │   ├── discovery.ts      the Hub catalogue the Models section syncs
│   │   │   ├── engine.ts         llama.cpp context lifecycle
│   │   │   ├── downloader.ts     resumable downloads, local model dir
│   │   │   └── cloud/
│   │   │       ├── providers.ts   the provider list, the model ids
│   │   │       └── client.ts      one OpenAI-compatible client for all of them
│   │   ├── agent/                tool registry + tool-calling loop
│   │   ├── components/           Composer, Drawer, Markdown, ModelPicker…
│   │   │                         IOSSwitch, IOSSlider, IOSSegmented
│   │   ├── screens/              Chat, Models (with Discover in it), Settings,
│   │   │                         Cloud models
│   │   ├── store/                AppContext, conversations, settings
│   │   └── theme/                Atomic-style tokens, AMOLED + glass, ThemeProvider
│   ├── android/app/src/main/java/com/phoneai/devmem/
│   │                             DeviceMemory native module (real RAM)
│   ├── ios/PhoneAI/DeviceMemory.swift
│   │                             DeviceMemory native module for iOS
│   ├── patches/llama.rn+0.13.1.patch
│   │                             SoC regex fix + thinking-tag fix
│   ├── scripts/verify-native-artifacts.js
│   │                             checks the published llama.rn prebuilts
│   └── __tests__/                240 tests
│
├── preview/                      browser preview of the interface (see below)
│                                 renders the real components via
│                                 react-native-web — no model, no APK
├── skills/                       reusable agent skills (see below)
├── design/executing-premium/     design assets pulled from Google Drive
│                                 (a different Evorez Labs product — not
│                                 shipped inside the APK, see its README)
├── docs/
│   ├── BUILD_APK.md               Android APK build guide
│   ├── BUILD_IOS.md               iOS build guide
│   └── TERMUX.md                 the no-APK route: llama.cpp straight on the phone
├── scripts/fetch-tools.sh        clones the reference implementations
└── tools/                        (gitignored) reference clones
```

---

## 🖥 Interface preview

The chat UI can be seen in a browser, without an Android device:

```bash
cd preview
npm install
npm run dev      # → http://localhost:4173
```

It renders the **real** components from `app/src` through
[react-native-web](https://necolas.github.io/react-native-web/), so it is the
same code the APK ships — not a mock-up. The header with its three controls,
the composer, the conversation drawer, the model sheet, the Settings screen
with its real sliders and switches, the cloud provider list and the Models
section with its sort control are all in there — in light and dark, in
solid and glass.

The fifth tab, **Drive assets**, is the owner's 14 Google Drive PNGs — the
*Executing Premium* design renders — as a gallery. They are a different
Evorez Labs product, so they live in `design/executing-premium/` and are
deliberately not in the APK.

`npm run check` builds that bundle, runs it in a DOM and asserts that every
screen renders and that the buttons change screens — a screenshot is not
proof that the components mount. It also asserts that the Settings screen
has no `−`/`+` buttons and that it carries six draggable sliders and four
switches, so the controls cannot quietly regress into pictures of
controls.

Details: [`preview/README.md`](preview/README.md).

---

## 🧰 Skills

Reusable instructions for building personal AI systems — written for agents
(and for you) to load on demand:

| Skill | What it covers |
|---|---|
| [`skills/SKILL.md`](skills/SKILL.md) | The personal-AI stack: model selection by RAM, the three levels of "editing" a model, agent safety rails, uncensored models, image pipelines, the self-improvement loop |
| [`skills/phone-llm/SKILL.md`](skills/phone-llm/SKILL.md) | On-device inference: the exact llama.rn API, Android rules, KV-cache tricks, file-picking pitfalls |
| [`skills/fine-tune.md`](skills/fine-tune.md) | LoRA/QLoRA on free Colab, GGUF conversion, ablation, the self-improvement loop |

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
npm test            # 240 tests
```

All green. The test suite covers the parts that actually matter:
the calculator parser can't be talked into executing JavaScript; file reads
can't escape the workspace (a real traversal bug the tests caught during
development — see `resolveWithinRoot` in `src/agent/tools.ts`); the GGUF
reader correctly parses real container headers, including skipping a
5000-token vocabulary without decoding it; and the llama.rn patch still
applies to a pristine install, which is the one thing that silently breaks
the Android build.

The bugs this round of work fixed have their own tests, so they cannot come
back unnoticed:

| Test | The bug it pins down |
|---|---|
| `__tests__/chat-header.test.tsx` | The menu button did nothing on a phone — the drawer was rendered only in the tablet branch. It also checks that the model name and the search button in the top bar do something. |
| `__tests__/downloader.test.ts` | The download died with `ENOENT … models/….gguf.part` because the native downloader opens the target file and the models directory was not there. The download now stages in the documents directory and moves the finished file. |
| `__tests__/model-picker.test.tsx` | The model sheet used to list every model in the catalog, including the ones that were not on the device. |
| `__tests__/model-sort.test.ts` | *Low RAM first* / *High RAM first* ordering, including models whose size could not be looked up. |
| `__tests__/models-screen.test.tsx` | The Models tab really offers those orders and really switches between them. |
| `__tests__/load-failures.test.tsx` | A model that will not load has to say *why*. llama.cpp reports "Failed to load model" for a LoRA adapter, a damaged file and a model that is too big for the phone alike; the app now names the model, refuses an adapter, and refuses a model that cannot fit in the memory the device has. |
| `__tests__/gguf.test.ts` | A GGUF that says `general.type: adapter` is recognised as a LoRA rather than offered as a model to load. |
| `__tests__/download-failures.test.ts` | A download that produced no file is reported as such, instead of failing later on a move with a raw `ENOENT` about a file nobody had heard of. |
| `__tests__/cloud-providers.test.ts` | The provider list and its addresses; the cloud model id, which has to survive OpenRouter's `:free` suffix; a refused key, a key that wants a paid plan, an error body that is not JSON; and the stream itself — including the frame that arrives split across two progress events. That last one caught a real bug: XHR's `responseText` is the whole body so far, so the client was handing the same tokens over again and again. |
| `__tests__/ios-controls.test.tsx` | The settings screen has no `−`/`+` buttons, and the controls are real: the switch flips and is 51 × 31 points, the slider moves the value when the track is pressed and lands on its steps, and a screen reader can nudge it. |
| `__tests__/cloud-chat.test.tsx` | A cloud turn reaches the provider with the right key, model, system prompt and history, and a provider failure becomes a message rather than a crash. |
| `__tests__/scroll-indicator.test.tsx` | The grey bar that stood on the edge of the screen in a device screenshot — Android's own scroll indicator, mirrored to the other side on one screen and not the next — is turned off on every scrollable screen. iOS's fades away; a solid bar that never fades does not belong here. |

### What runs in CI

| Workflow | What it does |
|---|---|
| `ci.yml` | typecheck, lint, tests — on every push and pull request |
| `release.yml` | on a `v*` tag: tests, then a **release** APK built from source, attached to the GitHub release as `Evorez Ai.apk` |

The release workflow also verifies llama.rn's published native artifacts
(`npm run verify:native-artifacts`): it downloads the Android archive from
the GitHub release, checks it against the SHA-256 in llama.rn's npm
manifest, and looks for the model architectures of the released source tree
in the binaries — which is how you can tell that a prebuilt is not stale.

Every release also publishes a **size breakdown** measured from the APK that
was actually built — how much is the llama.cpp engine, how much is the React
Native runtime, and how much is the unused Hexagon DSP code. The APK is
about 104 MB and the note in the release says where it all goes; see
[docs/BUILD_APK.md](docs/BUILD_APK.md#why-the-apk-is-over-100-mb).


---

## 🔒 Safety model

- **No account, no embedded key.** Every provider key is typed in by the
  person using the app, kept in the app's own private storage, and sent
  only to the provider it belongs to.
- **Local by default.** A model on the phone never leaves it. A cloud model
  is the one exception, and only when one is picked — Settings has a
  switch, *Send prompts to a provider*, that can be turned off even with a
  provider configured.
- **Nothing else is sent anywhere** except model downloads (HuggingFace)
  and — only if you enable it — `web_fetch`.
- **No `eval`.** The calculator is a hand-written parser.
- **Sandboxed files.** Tool file access is normalised and confined to the app's
  own documents directory.
- **Network tools off by default.**
- **Model weights are yours to choose.** Nothing is bundled in the APK.

---

## 📄 Licences

The **app** is yours. The **models** are not — Llama 3.2 uses the Llama
Community License; Gemma has its own terms; Qwen3, SmolLM2, Granite and
LFM2.5 vary. Check the licence of whatever you bundle or redistribute.

Uncensored (abliterated) builds are fine for personal and research use.
Don't publish them as a public service.
