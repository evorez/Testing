# MASTER_SPEC.md — Evorez Ai product specification

Single source for product requirements. Requirement IDs are unique and
stable; behaviour changes update the owning requirement here and the
matching changelog/status entries in the same change. Implementation
detail lives in `ARCHITECTURE.md`; evidence lives in `TEST_REPORT.md`.

## Product statement

Evorez Ai is a local-first AI chat app for Android. It runs GGUF models
on the device with llama.cpp (via llama.rn), works with *any* GGUF —
not only a curated catalogue — and, since v0.5.0, can optionally use
bring-your-own-key cloud providers. No model is bundled in the APK.

## Requirements

### EV-REQ-001 — Local inference with any GGUF
Local chat runs on-device through llama.rn/llama.cpp on CPU. Any valid
GGUF can be downloaded or imported; imported models display facts read
from the file header itself (architecture, quant, size, context), never
guessed from the filename or borrowed from a catalogue entry.
Acceptance: an imported non-catalogue GGUF loads and chats; header
parser tests cover malformed and edge-case files.

### EV-REQ-002 — Discovery and download
The unified Models section shows curated and HuggingFace GGUF models
without requiring a search first, with community likes, live file
sizes, and ordering by likes, exact size ascending, exact size
descending, and name. Downloads show progress, support Cancel, and
verify the completed file before it is offered as a model.
Acceptance: ordering and size behaviour are test-covered; a truncated
download is never presented as complete.

### EV-REQ-003 — Model lifecycle safety
Download staging is unique per attempt and de-duplicated; output is
verified after write with a copy fallback; LoRA adapter files are
detected and refused as loadable base models; a memory preflight warns
before loading a model that cannot fit; failures produce specific,
user-readable reasons instead of raw native or filesystem codes.
Acceptance: load-failure, download-failure and import suites cover
adapter, truncated, missing-file and oversize cases. (Device
re-confirmation of the original ENOENT flow remains tracked in
KNOWN_ISSUES until the owner retries a Hub download on hardware.)

### EV-REQ-004 — One Models section
Models, discovery, import, download, load and delete live in a single
Models section: on-device models, discoverable/downloadable models,
imported models, and configured cloud models (under "In the cloud"
with a Use action) side by side. There is no separate Discover tab.
Acceptance: the Models screen test and preview assertions cover
ordering controls, import entry, and the cloud section.

### EV-REQ-005 — Appearance and Material axes
Appearance (light/dark) and Material (solid/Liquid Glass) are
independent persisted axes. Both modes honour AMOLED-grade dark
surfaces; glass chrome stays translucent over scrolling content with a
legible solid fallback. Tokens live in the theme layer; screens do not
invent values.
Acceptance: contrast tests pass in all four combinations; preview
asserts translucent chrome under the glass material.

### EV-REQ-006 — iOS-style interface
The interface follows native iOS patterns: grouped-list Settings with
icon wells, Apple-style 51×31 switches, segmented controls, custom
draggable sliders, and floating glass navigation. Numeric settings use
sliders only — no minus/plus steppers anywhere. The visual authority
order is: owner requirements, then the vendored apple-design skill,
then ui-ux-pro-max data.
Acceptance: control tests assert roles, sizes, values and the absence
of steppers; the preview asserts switch/slider counts on Settings.

### EV-REQ-007 — Composer and keyboard
The chat composer is visibly full-size: 17 pt text, 44 pt minimum
height, multiline growth, and send/stop controls with 44 pt-class
touch targets. On Android edge-to-edge, the composer is never covered
or shrunk by the keyboard. Physical screenshots are the authority for
window behaviour.
Acceptance: keyboard-inset tests pass; composer geometry is asserted
in render tests (device activity-exit behaviour stays tracked as
unverified until confirmed on hardware).

### EV-REQ-008 — Cloud providers (BYOK)
Cloud chat supports OpenAI-compatible providers with user-supplied
keys: FreeModel, OpenRouter, Google Gemini, Groq, Hugging Face Router,
NVIDIA, Cloudflare, Cerebras, and custom endpoints. No provider
credential is embedded in the app. Keys are entered masked, stored
only on the device, and sent only to their own provider. Free-tier
limits are described honestly and never as unlimited; Cerebras is
labelled as requiring payment setup.
Acceptance: provider preset and client tests cover headers, base-URL
normalisation, model listing and error mapping (401/402/404 distinct).

### EV-REQ-009 — Cloud model selection flow
Current contract, explained to users exactly as implemented: paste a
key, run Test connection to fetch the provider's model list, select
one model (or type the exact model id manually when the provider lists
none), then Save. The saved model appears in Models under "In the
cloud" and in the chat model picker.
Acceptance: cloud-chat and provider tests cover listing, selection
persistence and restoration. Known limitation — key-save alone does
not auto-fetch models and one model per provider is stored — is
tracked in KNOWN_ISSUES under an owner note-only instruction and must
not be changed without explicit owner approval.

### EV-REQ-010 — Privacy gate and disclosure
A model that runs locally never sends data anywhere. Cloud sending
requires all of: a configured provider key, an explicitly selected
cloud model, and the "Send prompts to a provider" permission switch
on. While a cloud model is selected, the composer names the provider
the message will go to. The permission default is on solely for
backward compatibility; it has no effect before provider setup and
explicit selection.
Acceptance: routing tests cover missing-key and permission-off
blocking; the disclosure text is asserted in render tests.

### EV-REQ-011 — Streaming correctness
Cloud streaming uses XHR progress events because React Native fetch
cannot stream a body. The client consumes only newly arrived bytes
(the response text is cumulative), buffers partial frames until a
newline completes them, flushes the final unterminated frame, and
honours Stop by aborting the request. Provider error bodies are
surfaced in the provider's own words.
Acceptance: client tests feed cumulative chunks and split frames and
assert no duplicated or lost tokens; Stop abort is tested.

### EV-REQ-012 — One agent runner
Local and cloud turns share one runner: the same system prompt
assembly, history shaping and stop signal. Routing is decided before
execution (local model, cloud model, blocked with a named reason).
Acceptance: cloud-chat tests assert key, model, system prompt and
history reaching the provider, and provider failures becoming
messages rather than crashes.

### EV-REQ-013 — Persistence compatibility
Settings, provider configuration, conversations and the selected
model persist on-device (AsyncStorage) and restore across restarts,
including selected cloud models. Loaders tolerate legacy saved shapes.
Acceptance: restore paths are covered by store tests; an upgraded
install keeps its conversations, settings and selection.

### EV-REQ-014 — Release discipline
Releases are built by CI (`.github/workflows/release.yml`) from a
`v*` tag and verified (JS gates, native-artifact verification, APK
build, size report). Published tags are immutable and never replaced;
fixes ship in the next version. The APK bundles no models.
Acceptance: a release is only called published when its workflow
concludes success and assets exist (v0.5.0: run 52245317538, APK
109,146,083 bytes).

### EV-REQ-015 — Verification honesty
Claims follow the anti-fake-completion labels in the pipeline:
compilation is not runtime proof, unit tests are not device tests,
preview assertions are not screenshots, estimates are not
measurements. Every number in docs is regenerated from a real run.
Acceptance: TEST_REPORT.md separates test, preview, CI and device
evidence; blocked verification is reported as blocked.

### EV-REQ-016 — Permanent engineering system
CLAUDE.md, AGENTS.md, EXECUTION_PIPELINE.md and the ten companion
system documents, 45 project skills plus 3 vendored skills, Claude
Code hooks, the pipeline validator and its tests, and pipeline CI
stay mutually consistent. Structural validation is regenerated
whenever these files change and is never presented as application
runtime proof.
Acceptance: `python3 scripts/verify_pipeline.py` and the pipeline
unit tests pass in CI on every pull request.

### EV-REQ-017 — Accessibility
Custom controls expose correct roles, labels and states (switch
checked, radio selected, slider adjustable with value text and
accessibility increment/decrement). Targets meet the 44 pt class,
with hitSlop only around standard-size controls. Text and control
contrast passes in light/dark and solid/glass.
Acceptance: ios-controls and contrast suites assert these behaviours.

### EV-REQ-018 — Security basics
No credentials, signing material or user keys are ever committed or
logged. Provider removal deletes the stored key. Network destinations
are exactly the provider presets, the user's custom URL, and
HuggingFace for models. The llama.rn patch stays minimal and applied
to pristine 0.13.1, enforced by test.
Acceptance: patch test green; code review checks the secret inventory
on any network-touching change.

---

## V2 specification (2026-12-28) — merged requirements

Source: owner-supplied "Evorez Ai Master development prompt V2"
(target 1.0.0, "Your AI. Your Models. Your Rules."). This section
supersedes older visual, message-interaction and model-selection
defaults where they conflict. All earlier non-conflicting
requirements remain in force. Every V2 requirement gets a stable ID
below, a delivery milestone (P0–P11 per the ordered-delivery plan),
and its acceptance evidence home. Delivery status per requirement
lives in IMPLEMENTATION_STATUS.md; this file states what must be
true, not what is already done.

Architecture note: the V2 baseline prescribes native Kotlin/Compose
with Room, DataStore, WorkManager, Keystore, NDK/CMake/JNI and
upstream llama.cpp. The shipped app is React Native + llama.rn. The
reconciliation decision (incremental delivery on the existing stack,
no duplicate parallel app, native migration as its own later
milestone reusing data contracts) is recorded as ADR-010 in
DECISIONS.md. Behavioural requirements below apply regardless of
host stack; stack-specific acceptance (Room migrations, Keystore,
16 KB page checks) binds whichever implementation ships them.

| ID | Requirement (V2 section) | Milestone | Acceptance evidence |
|---|---|---|---|
| EV-REQ-019 | Skippable welcome choosing local, API, or both; returning users resume their last eligible chat unsent; device-fit estimate (weights + KV + buffers + OS headroom) with labelled uncertainty; small compatible starter offer with size/license/cost/consent; never auto-download large models; no model means primary action "Choose a model" (section 03) | P0/P2 | First-launch flow test + preview assertions; fit-estimate unit tests |
| EV-REQ-020 | Chat screen: floating top row (drawer, expanding model pill, new chat), overflow for rare actions, restrained empty state, floating expanding composer with modes/tools tray, attachment/quote/override chips, draft/quote/cursor preserved across sheets, rotation and restoration, last line visible above IME without double padding, one-handed/split/landscape/foldable/tablet layouts, bottom-only auto-follow with Latest chip (section 04) | P1 | keyboard-inset + chat render suites; device screenshots for IME/scroll behaviour |
| EV-REQ-021 | Local inference via llama.cpp: GGUF metadata, tokenizer/chat templates, context accounting, KV cache, incremental UTF-8 streaming, stop/unload/switch, serialized native ownership, cooperative cancel, generation-scoped events, cache invalidation on model/template/branch change, no silent truncation of instructions or quotes; broad architecture test matrix; airplane-mode inference with zero network calls (section 05) | P1 | load-failure suites; airplane-mode device walkthrough (pending) |
| EV-REQ-022 | One Model Hub: Discover/Recommended/Installed/Downloads/Cloud/Favorites/Imported over one indexed catalogue shared with the chat picker; HF search via official APIs; browse repos/revisions/files/quants/cards; repo URL, HTTPS URL, SAF file/folder import; rescan and reconcile; filters incl. Hindi, lightweight, vision, embeddings, provider-labelled uncensored; fit rating in words plus colour-aware equivalents; download availability distinguished from execution support (section 06) | P2 | discovery/hf/model-sort suites extended; hub render tests |
| EV-REQ-023 | Download/install: persistent queue (pause/resume/retry/cancel/progress/speed/ETA/notifications), Wi-Fi-only and mobile-data confirmation, free-space preflight, crash recovery, range-resume only on matching validators, GGUF header/bounds/split validation, SHA-256 against trusted published hashes when available, atomic commit, quarantine, duplicate prevention; one library with selectable shared folder; seekable descriptors; explicit extra-storage disclosure before private copies; originals never deleted without confirmation (section 07) | P2 | downloader/download-failures suites extended |
| EV-REQ-024 | Performance Studio: Battery Saver/Balanced/Performance/Maximum/Custom profiles; supported threads/context/batch/mmap/KV-quant/FlashAttention/GPU/Vulkan/keep-alive controls with reasons when unavailable; reliable CPU fallback; opt-in bounded cross-thread benchmark with sustained throughput, thermal and memory tracking, per-device/model/backend profiles, thermal back-off, reset/cancel, battery warning (section 08) | P5 | benchmark protocol in TEST_REPORT; settings tests |
| EV-REQ-025 | Live measurements: per-answer compact stats and expandable dashboard (TTFT, prefill, decode tok/s, tokens, context, model/quant/backend/threads, memory, RAM, thermal, battery where available); provider usage distinguished from local estimates; stream chunks never equated with tokens; unknown values shown as unknown; repeatable multi-run benchmarks with conditions; Model Doctor with actionable recovery (section 09) | P5 | measurement honesty review; stats render tests |
| EV-REQ-026 | In-chat model selection is mandatory: header pill opens a searchable draggable sheet (current, pinned, recents, provider groups; All/Local/Cloud/Free/Vision/Tools/Reasoning/context filters; search by provider/alias/name/exact ID); per-provider authorized catalogues with pagination, caching, last-refresh, pull-to-refresh, partial errors, stale states; manual ID + deployment entry; add-connection from the sheet returning to the same draft; one-turn override, next-reply-only, new-chat default, pin, compare; composer @ shortcut; identity is configuration ID + exact model ID (+revision); chosen vs served model stored separately; never silently substitute; switch during streaming applies next turn (section 10) | P3 | model-picker + provider contract suites; two-provider same-ID fixture test |
| EV-REQ-027 | Credential vault: Keystore-backed authenticated encryption for keys and secret headers, masked entry, optional biometric reveal, rotation/deletion, binding to profile+origin, destination reconfirmation, no forwarding across origins, exclusion from prompts/diagnostics/backups/exports/APK/VCS, HTTPS preferred, local-dev insecure exception only for explicit local destinations without cloud credentials, destination shown before connecting (section 11) | P3 | vault unit tests (current AsyncStorage storage is a recorded gap until this lands) |
| EV-REQ-028 | Context/cost policy before sending: Local Only/Cloud Only/Hybrid/Manual with per-task choices, no automatic cloud fallback, explicit choices preserved; local-to-cloud or provider change shows a preflight (host, model, messages, quote, files, memories, retrieved passages, tools, token/cost estimates) with minimal-disclosure default scopes (new message only, message+quote, selected history, full eligible thread), exact included text on demand, explicit consent, recheck on scope/destination change, picking a model never uploads, fresh remote sessions on narrowing, no reused remote IDs; Free Models Only, daily limits, cost dashboard, unknown price never free, paid requests need approval, no hidden double-charge retries (section 12) | P3 | preflight builder + cloud-chat suites; cancel-sends-zero assertions |
| EV-REQ-029 | Agent modes Chat/Think/Research/Agent/Code/Study/Write with editable concise plan, requested tools, progress/results/sources/failures, private reasoning kept private, typed tool schemas, capability detection, bounded retries, pause/resume/stop/retry-step, time/token/cost limits, readable action log, persisted checkpoints, no automatic replay of external side effects, unsupported models offered chat/manual fallback (section 13) | P6 | runner/tool suites extended |
| EV-REQ-030 | Tool registry and research: calculator, conversion, approved search APIs, page reader, PDF/text reader, summaries, notes, calendar/reminders, file creation, formatting, CSV/code analysis, translation, local knowledge search; opt-in MCP later against verified specs; scoped file access, patch previews, approvals for external/destructive/cost actions, no unrestricted shell or credentials, retrieved content treated as untrusted, no arbitrary private-network fetches; research citations open source excerpt + URL, follow-ups can ask about a source, unavailable sources marked, citations never invented (section 14) | P6 | tools suites + hostile-content fixtures |
| EV-REQ-031 | Custom agents: original editable presets (Niko, Forge, Atlas, Nova, Scholar, Cipher) with avatar/description/personality/instructions/model/voice/permissions/memory/files/style/temperature/context; duplicate/import/export/share without secrets; imported permissions reviewed before enabling; separate histories/memories/grants; Ask another agent works on a selected excerpt only (section 15) | P6 | agent-config validation tests |
| EV-REQ-032 | Message cards and quoted replies: both sides replyable; Cards default with Reading/Compact styles; swipe toward reading direction with resistance, glyph reveal, single haptic, spring-back, composer focus, short-swipe cancel, RTL/back/scroll/selection/TalkBack support, long-press and accessible Reply always available; inset quote above draft with author/model, excerpt, remove, tap-to-jump; selection capture exact incl. code whitespace; quote renders inside the replying card; AI receives attributed untrusted context exactly once; never an un-targeted "explain this"; tap-to-jump with highlight and Back-to-reply, unavailable state shown honestly; cross-chat quote with preview; reply vs branch vs sibling vs critique kept distinct; long-press extras where applicable; edit via revisions, regenerate/continue, partials labelled; stable IDs, reference separate from branch parent, snapshot excerpts, deletion redaction defaults, cycle/broken-restore protection, backups include quote graph, migration tests for unquoted chats (section 16) | P1 (first slice), P4 (branches/cross-chat) | quotes suite (snapshot, byte-exact selection, once-only assembly, jump targets); device swipe/scroll walkthrough (pending) |
| EV-REQ-033 | Model Arena: two or more models from the same header with destinations, shared input and combined cost shown before sending; independent labelled answers, swipeable on phones and side-by-side on tablets; sequential large local runs with resource checks; measured comparisons and user quality votes; Continue-with-this-answer excludes losers from future context; synthesis only on explicit request with disclosure preview; no invented quality scores (section 17) | P10 | arena flow tests when built |
| EV-REQ-034 | Personal memory: opt-in local memory (preferences/projects/goals/facts/conventions/instructions) with remember/inspect/edit/search/forget/disable/clear, explicit global/project/agent scopes, secret exclusion, "why was this included" with source + remove, context meter (instructions/history/quote/retrieval/tool overhead/output room), exclusions and editable summaries; temporary sessions leave no persistent traces (section 18) | P7 | memory store tests when built |
| EV-REQ-035 | Documents/knowledge: PDF/TXT/MD/DOCX/CSV/JSON/HTML/source/OCR ingestion with limits, page-aware chunks, local embeddings + vector search + keyword fallback, multi-document libraries, reindex/delete, offline document chat, source chips jumping to passages, passages quotable as replies, extraction failures and partial coverage shown, derived indexes deleted with documents (section 19) | P7/P8 | ingestion/search suites when built |
| EV-REQ-036 | Voice/images/files: voice input, TTS with speed/voice/interruption/stop and opt-in conversation mode, Hindi/English/Hinglish where supported, whisper.cpp evaluated for offline transcription, transcript review before send; camera/photo picker/share intents/OCR distinguished from vision; multimodal projection/template checks; online speech engines labelled and blocked in local-only sessions; microphone only in explicit sessions; image generation/editing only as cost-previewed capability-gated tool (section 20) | P8 | capability-gated tests when built |
| EV-REQ-037 | Generation/Prompt Studio: presets (Precise/Balanced/Creative/Coding/Reasoning/Storytelling/Custom), advanced sampling/context/stops/system prompt/template/reasoning/structured-output controls with ranges, effective values, per-model persistence and reset — never pretending an ignored control works; reusable templates with variables/preview/favorites/test/export; slash commands that never silently send draft text (section 21) | P0/P9 | settings tests; effective-value plumbing tests |
| EV-REQ-038 | Appearance: original adaptive Liquid Glass (glass reserved for header/composer/picker/menus/overlays; text surfaces stable and high-contrast); starting tokens (16dp margins, 4–32dp spacing, 48dp targets, 44dp pill visual, 56dp composer, 18–22dp cards, 3dp quote rail, width caps, 16sp body/23–25sp leading/12–13sp metadata/14sp code, licensed local fonts with Devanagari/Urdu fallbacks, 200% font scale, RTL); Porcelain Light/Obsidian AMOLED/Midnight Graphite/Aurora Glass, system default, accent set incl. dynamic/custom with contrast correction; Appearance Studio with live sample, Clear-to-Tinted slider, Reduce Transparency/Motion, high contrast, typography/density/card/radius/composer/background/haptics controls; 4.5:1 text and 3:1 large/controls over worst-case backgrounds (section 22) | P9 | contrast suites across themes; screenshot set (pending device) |
| EV-REQ-039 | Motion/rendering/accessibility: pill-to-sheet morph, quote insertion without list jump, send/stop morph, spring drawer, interruptible sheet drag, velocity-aware gestures with reduced-motion alternatives, predictive back layering, bounded blur with opaque fallback, no per-frame full-screen capture or per-token shader rebuilds, streaming isolated to the active answer with stable keys and incremental Markdown, frame-time/jank benchmarks on 60/90/120Hz where available, TalkBack announcing status not every token (section 23) | P9 | a11y suites (controls); frame benchmarks recorded with conditions |
| EV-REQ-040 | Navigation: drawer-first (New Chat, Search, pinned/recents by date, Projects, Agents, Model Hub, Downloads, Arena, Knowledge, Performance, Settings), power tools collapsible on small screens, settings search across all sections, no redundant tab bar, empty/loading/failure/retry/populated states per route (section 24) | P2/P4 | navigation/render tests |
| EV-REQ-041 | Privacy controls: biometric lock, optional encrypted database with safe migration, screenshot protection toggle, redacted diagnostics, permission dashboard, content-free network activity log, cache/model-data wipe and delete-all, private export, offline readiness check; Local Only blocks all app-originated requests incl. previews/tools/refresh/queued transfers; separate offline build without INTERNET permission with local import only, manifest + traffic tested; no silent analytics (section 25) | P3/P11 | manifest test when offline variant exists; privacy gate suites |
| EV-REQ-042 | Android integration: share-intent intake into reviewable drafts, selected-text actions, Quick Settings tile, shortcuts, Quick Chat, Voice Assistant, Favorite Agent and Conversation/Model widgets; private previews hidden when locked; background limits, notification permission and cancellation respected, generation stoppable from notification where supported, no promises the OS cannot keep (section 26) | P10 | intent/widget tests when built |
| EV-REQ-043 | Storage/backup/restore: breakdown by models/cache/database/attachments/indexes/temp/available; export of chats/branches/quotes/projects/prompts/agents/settings/memories/model config with weights optional behind size+licence checks; keys and temp sessions excluded; authenticated encryption, versioned schemas, integrity checks, restore preview, atomic commit/rollback, offline restore, explicit reauthorization; interrupted-restore/old-version/bad-password/collision/missing-source tests (section 27) | P10/P11 | backup/restore suites when built |
| EV-REQ-044 | Workbench extras: offline readiness report with repairs; answer workbench (editable local document, version history, line diff, accept/reject, undo, export, model edits as proposals only, generated code never auto-executed); "Explain this part" side discussions savable as branches; conversation map with jump + return-to-position; saved pairs, rankings, cost history, workspaces, quick switch, Prompt Studio, incognito and Model Doctor reusing earlier components without duplicate settings/storage (section 28) | P10 | feature suites when built |

Cross-cutting acceptance and delivery requirements from sections 29
to 31 are tracked as delivery discipline rather than separate IDs:
automated domain/migration/contract/instrumentation/visual tests
with fixtures only in test builds; exact device/variant/commit/
command/outcome recording; ordered P0→P11 execution resuming at the
earliest unmet dependency; and the opening demonstration path
(import GGUF → offline chat → swipe an assistant card → quote one
sentence → select a different model in the header → preview exactly
what leaves the device → send once → jump from the new reply to the
original) targeted in the first working slice, with real-provider
verification honestly marked pending while contracts are proven
against fixtures.

### V2 coverage audit — all 32 sections (2026-12-27)

Sections 01, 02 and 29–32 had no EV-REQ rows in the table above; they
are added here as EV-REQ-045…050 so the audit closes at zero missing
sections. Every EV-REQ-019…044 is expanded into individually
trackable sub-requirements below. Status key (per EXECUTION_PIPELINE):
✅ VERIFIED, 🟡 IMPLEMENTED (unit/preview evidence, device pending),
🔧 PARTIAL, ⬜ PLANNED, ❌ BLOCKED. "Implemented" here always means
source + tests in the repo — never Android-compiled or device-proven
unless the item says so (KI-002/KI-010).

| ID | Requirement (V2 section) | Milestone | Acceptance evidence |
|---|---|---|---|
| EV-REQ-045 | Product identity and opening promise (section 01): target 1.0.0, "Your AI. Your Models. Your Rules."; the opening demonstration (import GGUF → offline chat → swipe assistant card → quote one sentence → change model in header → preview exactly what leaves the device → send once → jump back to the original) works end-to-end; nothing in the first screen asks for sign-in, payment or telemetry | P1 (opening path), P11 (1.0.0 close-out) | opening-path walkthrough; device evidence pending (KI-002) |
| EV-REQ-046 | Target architecture (section 02): native Kotlin/Compose/Material3, Coroutines/StateFlow, Room + migrations, DataStore, Navigation Compose, Kotlin Serialization, OkHttp/Ktor, WorkManager, encrypted storage, NDK/CMake/JNI/C++, upstream llama.cpp; UDS/repositories/adapters; min SDK 26; arm64-v8a + 16 KB pages; no mandatory server/sign-in/ads/subscription/analytics; no WebView shell, fake inference, inert controls or invented metrics. Reconciled by ADR-010: incremental delivery on the shipped RN stack first, native migration as a later CI-verified milestone reusing the same data contracts, llama.cpp pinned per docs/LLAMA_CPP_PIN.md | P11 (migration), pin now | Gradle wrapper 9.4.1 checked in; `.github/workflows/android.yml` (manual-only) prepares compile + native build + APK artifact without push triggers; release.yml remains the only publisher |
| EV-REQ-047 | Automated acceptance (section 29): domain/migration/contract/instrumentation/visual tests; fixtures only in test builds; every behaviour in sections 03–28 has a named test or an explicit pending-evidence note; exact device/variant/commit/command/outcome recorded in TEST_REPORT.md | continuous | Jest suites + preview assertions + pipeline validator; counts recorded per commit |
| EV-REQ-048 | Phone-first constraints (section 30): every flow completable one-handed on a phone; tablet/foldable layouts enhance, never gate; touch targets ≥48dp; no hover-only or keyboard-only paths; TalkBack parity for every gesture action | continuous, P9 close-out | a11y suites; device walkthrough pending |
| EV-REQ-049 | Ordered delivery (section 31): P0→P11 in order, resuming at the earliest unmet dependency; incremental local commits; no push/publish/paid-CI without explicit authorization; missing local toolchain never blocks source-level work, and compile/device claims stay pending until actually executed | continuous | git history; KI-002/KI-010 |
| EV-REQ-050 | Honest status reporting (section 32): the ✅/🟡/🔧/⬜/❌ labels; file creation ≠ implementation ≠ compilation ≠ tests ≠ device verification ≠ release readiness; no invented counts, percentages or benchmarks; costs flagged before they are incurred | continuous | IMPLEMENTATION_STATUS.md / TEST_REPORT.md discipline |

Sub-requirement expansion (status at 2026-12-27; 🟡 = source+tests,
device/Android-compile evidence still pending throughout):

- **§03 / EV-REQ-019** — 019.1 skippable welcome (local/API/both) ⬜;
  019.2 returning users resume last eligible chat with draft unsent 🟡
  (conversations + per-chat drafts persist; auto-resume of the exact
  last chat on cold start 🔧); 019.3 device-fit estimate in words
  with labelled uncertainty 🔧 (RAM/size checks exist; full
  weights+KV+buffer model ⬜ P2); 019.4 small compatible starter
  offer with size/licence/cost/consent ⬜; 019.5 never auto-download
  large models ✅ (no auto-download path exists); 019.6 no-model
  primary action "Choose a model" 🟡.
- **§04 / EV-REQ-020** — 020.1 floating top row (drawer, expanding
  model pill, new chat) 🟡; 020.2 overflow for rare actions 🟡;
  020.3 restrained empty state 🟡; 020.4 floating composer with
  modes/tools tray 🔧 (tray partial, P6); 020.5 attachment/quote/
  override chips 🔧 (quote ✅, attachment/override ⬜);
  020.6 draft/quote/cursor preserved across sheets, rotation,
  restoration 🟡 (draft+quote persisted per conversation; rotation/
  cursor device-pending); 020.7 last line above IME, no double
  padding 🟡; 020.8 one-handed/split/landscape/foldable/tablet
  layouts 🔧 (wide layout exists); 020.9 bottom-only auto-follow +
  Latest chip ✅ (tests + preview).
- **§05 / EV-REQ-021** — 021.1 GGUF load via pinned llama.cpp 🟡;
  021.2 metadata/tokenizer/chat-template handling 🟡;
  021.3 context accounting, no silent truncation of instructions or
  quotes 🔧; 021.4 KV-cache lifecycle 🟡; 021.5 incremental UTF-8
  streaming 🟡; 021.6 stop/unload/switch + serialized native
  ownership 🟡; 021.7 cooperative cancel 🟡; 021.8 generation-scoped
  events + cache invalidation on model/template/branch change 🔧;
  021.9 airplane-mode inference, zero network calls ⬜ (device-
  pending, KI-002).
- **§06 / EV-REQ-022** — 022.1 Discover/Recommended/Installed/
  Downloads/Cloud/Favorites/Imported over one indexed catalogue 🔧
  (sections exist; Favorites ⬜); 022.2 HF search via official APIs
  🟡; 022.3 repo/revision/file/quant/card browsing 🔧; 022.4 repo
  URL, HTTPS URL, SAF import 🟡; 022.5 rescan + reconcile 🟡;
  022.6 filters incl. Hindi/lightweight/vision/embeddings/
  provider-labelled uncensored 🔧; 022.7 fit rating in words +
  colour-aware equivalents 🟡 (fit.ts words on hub cards; colour
  equivalents partial); 022.8 download-availability vs
  execution-support distinction 🔧.
- **§07 / EV-REQ-023** — 023.1 persistent queue with pause/resume/
  retry/cancel/progress/speed/ETA/notifications 🔧 (persistent
  records + crash-recovery Retry + live progress/cancel 🟡; pause/
  resume honestly not offered — native append-resume unverifiable
  here; notifications/ETA ⬜); 023.2 Wi-Fi-only + mobile-data confirm ⬜;
  023.3 free-space preflight 🟡; 023.4 crash recovery 🔧 (stale
  staging cleanup ✅); 023.5 range-resume only on matching
  validators ⬜; 023.6 GGUF header/bounds validation 🟡 (magic +
  exact size; split-file bounds ⬜);
  023.7 SHA-256 vs trusted published hashes when available 🟡
  (HF LFS oid plumbed + verified pre-commit; fail-closed)
  (HF `lfs.oid` available in the client); 023.8 atomic commit +
  quarantine + duplicate prevention 🟡 (staged move; dedupe by key);
  023.9 one library, selectable shared folder, seekable descriptors
  🔧; 023.10 extra-storage disclosure before private copies ⬜;
  023.11 originals never deleted without confirmation 🟡.
- **§08 / EV-REQ-024** — 024.1 Battery Saver/Balanced/Performance/
  Maximum/Custom profiles ✅ (P5 slice 1: bundles over the real
  controls, slider edits flip to Custom, migration infers honestly);
  024.2 supported-controls-with-reasons 🟡 (threads/context real;
  batch fixed-256, KV-quant/FlashAttn unavailable-with-reason,
  mmap on, GPU iOS-only/Android-CPU — Vulkan/keep-alive not
  exposed by this build, named in Settings); 024.3 reliable
  CPU fallback ✅ (n_gpu_layers 0); 024.4 opt-in bounded multi-run
  benchmark 🟡 (P5 slice 2: local-only, 1-5 runs, cancel, per-model
  stored conditions, reset, heat/battery warning; thermal and
  battery level are null/unknown on this stack — no back-off or
  per-backend profile claim); benchmarks are never auto-run ✅.
- **§09 / EV-REQ-025** — 025.1 per-answer tok/s ✅; 025.2 expandable
  measurement dashboard 🟡 (P5 slice 3: speed/tokens/time/source
  expandable per answer; TTFT/prefill/backend/thermal/battery are
  not measurable on this stack and are not shown — context/threads
  live in benchmark conditions + doctor); 025.3 provider usage vs
  local estimates distinguished ✅ (measured vs estimated+tokens
  not reported; cloud `(est.)` in compact line); 025.4 stream
  chunks never equated with tokens ✅; 025.5 unknown shown as
  unknown ✅; 025.6 repeatable multi-run benchmarks with
  conditions 🟡 (P5 slice 2; thermal/battery unknown); 025.7 Model
  Doctor with actionable recovery ✅ (P5 slice 4).
- **§10 / EV-REQ-026** — 026.1 mandatory header pill → searchable
  sheet 🟡 (search + virtualized SectionList landed; draggable
  sheet mechanics partial);
  026.2 sections current/pinned/recents/provider groups 🔧;
  026.3 filters All/Local/Cloud/Free/Vision/Tools/Reasoning/context
  ⬜; 026.4 search by provider/alias/name/exact ID 🟡 (name/repo/
  provider/model-ID/params/quant match);
  026.5 per-provider authorized catalogues w/ pagination, cache,
  last-refresh, pull-to-refresh, partial errors, stale states 🔧
  (fetch+cache+pull-refresh landed P3 slice 1; pagination and
  per-provider stale labelling partial, KI-001); 026.6 manual ID +
  deployment entry 🔧 (custom cloud model entry exists);
  026.7 add-connection from sheet returning to same draft 🔧;
  026.8 one-turn override / next-reply-only / new-chat default /
  pin / compare ⬜; 026.9 composer @ shortcut ⬜; 026.10 identity =
  config ID + exact model ID (+revision), chosen vs served stored
  separately, never silently substitute 🟡 (cloud IDs encode
  provider+model; served-model capture ⬜ P3); 026.11 switch during
  streaming applies next turn ⬜→P3.
- **§11 / EV-REQ-027** — 027.1 Keystore-backed AEAD ✅-impl (own
  EvorezVault module, AES-256-GCM AndroidKeystore; settings
  persist apiKey:'' + encrypted vault map; legacy plaintext
  migrates on load; no-vault fallback documented, never
  silent-claimed; §11 compile/device verification pending the
  manual Android run that carries it); 027.2 masked entry 🟡; 027.3
  rotation/deletion 🔧; 027.4 profile+origin binding, destination
  reconfirmation, no cross-origin forwarding 🟡 (per-provider
  storage; origin binding ⬜ P3); 027.5 exclusion from prompts/
  diagnostics/backups/exports/APK/VCS ✅ (no key ever enters a
  prompt, preview, log or repo); 027.6 HTTPS preferred + local-dev
  exception only for explicit local destinations w/o cloud
  credentials 🔧; 027.7 destination shown before connecting 🟡
  (preflight host display).
- **§12 / EV-REQ-028** — 028.1 Local Only/Cloud Only/Hybrid/Manual
  per-task routing, no automatic cloud fallback 🔧 (allow-cloud
  gate exists; full policy ⬜ P3); 028.2 preflight with host/model/
  messages/quote/files/memories/passages/tools + token/cost
  estimates 🔧 (exact-text parts ✅; files/memories/passages/cost
  estimates ⬜); 028.3 minimal-disclosure default scopes 🟡
  (message-quote default; per-send scope selector in preflight;
  choice persisted);
  028.4 exact included text on demand ✅ (preview lists parts);
  028.5 explicit consent, cancel sends zero ✅ (tested);
  028.6 picking a model never uploads ✅; 028.7 fresh remote
  sessions on narrowing, no reused remote IDs 🔧; 028.8 Free Models
  Only, daily limits, cost dashboard, unknown price ≠ free, paid
  approval, no hidden double-charge retries 🟡 (free-only + daily
  limit gates + estimated spend ledger + preflight approval landed
  P3 slice 3; cost *dashboard* UI and hard provider-side caps
  remain; ledger is labelled estimates, never a bill).
- **§13 / EV-REQ-029** — 029.1 modes Chat/Think/Research/Agent/
  Code/Study/Write ✅ (P6 slice 1: pure mode bundles, network gate
  absolute, legacy agentMode migrates, Settings chips + composer chip);
  029.2 editable plan/progress/sources/failures 🔧 (tool steps +
  source chips visible in transcript; plan editing remains);
  029.3 private reasoning stays private 🔧; 029.4 typed tool schemas
  + capability detection 🟡; 029.5 bounded loop ✅-lite (P6 slice 2:
  turn/tool-call/clock budgets, labelled stops; pause/resume and
  retry-step UI remain); 029.6 readable action log 🟡 (tool rows +
  exports; persisted checkpoints remain); 029.7 no automatic replay
  of external side effects ✅; 029.8 unsupported-models fallback 🔧
  (modes state local-tools-only honestly).
- **§14 / EV-REQ-030** — 030.1 tool registry (calculator, conversion,
  search APIs, page/PDF readers, summaries, notes, reminders, file
  creation, formatting, CSV/code analysis, translation, local
  knowledge search) 🔧 (sandboxed subset exists); 030.2 opt-in MCP
  later ⬜; 030.3 scoped file access, patch previews, approvals for
  external/destructive/cost actions ✅-pattern (network tools
  opt-in, sandbox root); 030.4 no unrestricted shell/credentials,
  retrieved content untrusted, no arbitrary private-network fetches
  🟡 (P6 slice 3: private/loopback hosts refused pre-fetch,
  hostname-level — DNS rebinding documented unsolved); 030.5
  research citations ✅ (source chip opens URL, failed marked
  unavailable, Reply-about-source quotes the source, runner records
  toolSourceUrl, exports carry it).
- **§15 / EV-REQ-031** — 031.1 six editable presets ✅ (P6 slice 4);
  031.2 fields 🟡 (name/description/personality/instructions/
  temperature honoured; avatar/model/voice/permissions/memory/
  files/style/context not promised on this stack); 031.3
  duplicate ✅ / import-export-share ⬜; 031.4 imported-permission
  review ⬜ (no import path yet); 031.5 separate histories/
  memories/grants ⬜ P7; 031.6 "Ask another agent" 🔧 (switch agent
  then quote — excerpt-only by construction; dedicated flow ⬜).
- **§16 / EV-REQ-032** — 032.1 both sides replyable ✅; 032.2 Cards
  default, Reading/Compact styles 🔧 (Cards ✅); 032.3 swipe w/
  resistance, glyph, single haptic, spring-back, focus, short-swipe
  cancel, RTL/back/scroll/selection/TalkBack, long-press + a11y
  Reply always available 🟡 (device feel pending); 032.4 inset
  quote above draft w/ author/model, excerpt, remove, tap-to-jump
  ✅; 032.5 exact selection incl. code whitespace 🟡 (code + user
  text ✅; assistant prose blocked by RN limit, KI-009);
  032.6 quote renders inside replying card ✅; 032.7 attributed
  untrusted context exactly once ✅; 032.8 never un-targeted
  "explain this" ✅; 032.9 tap-to-jump + highlight + Back-to-reply,
  honest unavailable state ✅; 032.10 cross-chat quote w/ preview
  🟡 (drawer quote-from picker + provenance + honest jump notice;
  preview = composer chip + cloud preflight parts);
  032.11 reply vs branch vs sibling vs critique distinct 🔧
  (reply ✅, branch ✅; sibling/critique variants ⬜);
  032.12 long-press extras 🟡 (tray: reply/selection/back/branch/
  edit/regenerate); 032.13 edit via revisions,
  regenerate (last answer), partials labelled ✅ (edit revisions +
  stopped labelling + regenerate landed P4); continue ⬜;
  032.14 stable IDs, reference ≠ branch parent, snapshot excerpts,
  deletion redaction, cycle/broken-restore protection, quote graph
  in backups, migration tests for unquoted chats 🔧 (snapshot +
  stable IDs ✅; rest P4/P10); chat organisation 🟡 (projects,
  drawer + in-chat search and Markdown export landed P4).
- **§17 / EV-REQ-033** — 033.1 same-header multi-model run w/
  destinations + combined cost shown first ⬜; 033.2 independent
  labelled answers, swipeable/side-by-side ⬜; 033.3 sequential
  large local runs w/ resource checks ⬜; 033.4 measured comparisons
  + user votes, no invented scores ⬜; 033.5 Continue-with-this
  excludes losers from future context ⬜; 033.6 synthesis only on
  explicit request w/ disclosure preview ⬜. (All P10.)
- **§18 / EV-REQ-034** — 034.1 opt-in memory 🟡 (P7 slice 1: add/
  inspect/search/forget/disable/clear landed; edit = delete+re-add);
  034.2 global/project/agent scopes ✅; 034.3 secret exclusion ✅
  (patented refusal with reasons); 034.4 "why included" 🟡 ("Sent in
  chats" markers + scope labels; per-turn provenance list remains);
  034.5 context meter 🟡 (P7 slice 3: char-based estimates labelled
  as estimates, no invented tokens; retrieval/quote overhead is
  per-message); 034.6 temporary sessions ✅-impl (memory-only
  chats, filtered from every save, discarded on switch/branch;
  branch-from-temp saves the copy; device proof pending).
- **§19 / EV-REQ-035** — 035.1 ingestion 🟡 (P7 slice 2: TXT/MD/JSON/
  CSV/HTML/source text with hard limits; PDF/DOCX/OCR refused with
  reasons — honest residuals); 035.2 chunks 🟡 (char-range chunks
  with overlap; page-aware N/A for text); 035.3 retrieval 🟡→impl
  (on-device chunk embeddings via the loaded local model +
  cosine search, keyword fallback labelled in the header);
  035.4 multi-document library ✅-lite (cap 8, delete; reindex =
  re-add); 035.5 offline document chat ✅ (active-document retrieval
  in local turns, preflight-visible for cloud); 035.6 source
  passages 🟡 (search results + Quote; in-answer chips remain);
  035.7 passages quotable ✅; 035.8 failures shown ✅; 035.9 derived
  chunks deleted with documents ✅.
- **§20 / EV-REQ-036** — 036.1 voice input ✅-lite (device-
  recogniser dictation, explicit tap only; the engine may be
  online, see 036.8); 036.2 TTS 🟡 (speed 0.5–2×, voice choice,
  stop/TalkBack action, interrupt-on-send ✅; opt-in conversation
  mode ✅-impl (fresh reply read once → dictate → local auto-send /
  cloud draft-stop for preflight; manual stop/send/switch breaks
  the loop; device proof pending)); 036.3 🟡 (en-IN/hi-IN/en-US locales where the device
  supports them; Hinglish is not a distinct recogniser setting);
  036.4 whisper.cpp 🔧-evaluated (docs/WHISPER_EVALUATION.md:
  llama.rn has no whisper targets; community bindings need a
  compile-verified native slot; facade refuses plainly; offline
  transcription never claimed); 036.5 transcript review ✅ (transcripts land
  in the draft only, never auto-sent); 036.6 🟡 (camera + photo
  library ✅; share intents ⬜; OCR distinct from vision ✅-impl
  (ML Kit bundled-model module; Extract text (OCR) on the attach
  chip → labelled draft text for review); 036.7 🟡 (mmproj
  companion downloads with its model; projector attaches at load
  when the runtime supports it (initMultimodal use_gpu:false) and
  the guard allows local sends only then; template probe does not
  exist in llama.rn — support is confirmed via the runtime API and
  native errors surface verbatim; cloud vision goes via preflight); 036.8 ✅ (online
  speech labelled in Settings; dictation blocked while network
  tools are off; cloud sends preflight-gated); 036.9 ✅ (mic only
  from an explicit tap; stops on send/switch/end); 036.10 image
  generation/editing 🔧-gated (generate_image tool registered
  capability-closed: no image provider configured, refuses with
  nothing generated/charged; cost-preview flow ⬜).
- **§21 / EV-REQ-037** — 037.1 presets Precise/Balanced/Creative/
  Coding/Reasoning/Storytelling/Custom ✅-impl (derived labels over
  raw temp/topP; manual edits reclassify to Custom; Reasoning also
  toggles thinking); 037.2 advanced sampling/context/stops/system/
  template/reasoning/structured-output w/ ranges + effective values
  + per-model persistence + reset 🔧→impl (stop editor flows to
  local+cloud; per-model overrides merge at turn time; structured
  output still ⬜); 037.3 reusable templates ✅-impl (cap 24,
  {{placeholders}}, favourites-first, JSON export/import junk-safe;
  preview/test still ⬜); 037.4 slash commands ✅-impl (/clear,
  /new, /think, /send, template names — chips act only on explicit
  tap; /send strips the token and uses the normal send path).
- **§22 / EV-REQ-038** — 038.1 Liquid Glass scoped to chrome,
  surfaces stable/high-contrast 🟡; 038.2 tokens (16dp margins,
  48dp targets, 56dp composer, card/radius/typography scale,
  licensed local fonts + Devanagari/Urdu fallbacks, 200% font
  scale, RTL) 🔧; 038.3 theme set (Porcelain Light, Obsidian
  AMOLED, Midnight Graphite, Aurora Glass, system default, accent
  set incl. dynamic/custom w/ contrast correction) 🔧; 038.4
  Appearance Studio w/ live sample + Clear-to-Tinted slider +
  Reduce Transparency/Motion + high contrast + type/density/card/
  radius/composer/background/haptics 🔧; 038.5 4.5:1 text / 3:1
  large+controls over worst-case backgrounds ✅-impl (audit extended
  to glass variants + ember/accent washes + translucent chrome over
  worst reachable backdrops; light danger/warning/ember tokens
  darkened to pass ≥4.5:1 everywhere incl. glass canvases).
- **§23 / EV-REQ-039** — 039.1 morphs/springs/drags w/ reduced-motion
  alternatives 🔧; 039.2 predictive back layering ⬜; 039.3 bounded
  blur + opaque fallback 🟡; 039.4 no per-frame capture / per-token
  shader rebuilds ✅-pattern; 039.5 streaming isolated to active
  answer, stable keys, incremental Markdown 🟡; 039.6 frame-time/
  jank benchmarks at 60/90/120Hz ⬜ (recorded w/ conditions);
  039.7 TalkBack announces status, not every token ✅-pattern.
- **§24 / EV-REQ-040** — 040.1 drawer-first nav (New Chat, Search,
  pinned/recents, Projects, Agents, Model Hub, Downloads, Arena,
  Knowledge, Performance, Settings) 🟡 (drawer search + projects +
  in-chat find landed P4; route set still lands per milestone); 040.2 power tools
  collapsible on small screens 🔧; 040.3 settings search across
  sections ✅-impl (search box filters all sections by title +
  known contents; dead-end query explains itself); 040.4 no redundant tab bar ✅ (superseded by drawer);
  040.5 empty/loading/failure/retry/populated per route 🔧.
- **§25 / EV-REQ-041** — 041.1 biometric lock ✅-impl (own
  EvorezBiometrics module; engages only when the device can
  prompt — no-lockout by design); 041.2 optional
  encrypted database w/ safe migration ⬜ (native milestone);
  041.3 screenshot protection toggle ⬜; 041.4 redacted diagnostics
  🔧; 041.5 permission dashboard ⬜; 041.6 content-free network log
  ⬜; 041.7 cache/model wipe + delete-all ⬜; 041.8 private export
  ⬜; 041.9 offline readiness check ✅-impl (measured report in
  Settings; 044.1 reuses it);
  041.10 Local Only blocks previews/tools/refresh/queued transfers
  🔧 (send gate exists); 041.11 separate offline build w/o INTERNET
  permission, manifest+traffic tested ⬜ P11; 041.12 no silent
  analytics ✅.
- **§26 / EV-REQ-042** — 042.1 share-intent intake → reviewable
  drafts ⬜ P10; 042.2 selected-text actions ⬜; 042.3 QS tile,
  shortcuts, Quick Chat/Voice Assistant/Favorite Agent ⬜;
  042.4 Conversation/Model widgets ⬜; 042.5 private previews hidden
  when locked ⬜; 042.6 background/notification limits respected,
  generation stoppable from notification ⬜; 042.7 no promises the
  OS cannot keep ✅-pattern.
- **§27 / EV-REQ-043** — 043.1 storage breakdown 🔧→impl (real FS
  bytes; app data as counts); 043.2 export ✅-impl (chats/projects/
  agents/memories/documents/templates/settings-minus-keys/
  overrides; model weights excluded by design; keys + temp
  sessions excluded); 043.3 ✅-impl (PBKDF2-HMAC-SHA256 600k +
  AES-256-GCM, versioned envelope, GCM integrity; primitives
  verified against NIST/RFC vectors); 043.4 ✅-impl (decrypt →
  preview counts → explicit restore; snapshot rollback on
  mid-write failure; on-device cloud keys preserved;
  restart-to-load stated plainly); 043.5 ✅-impl for
  bad-password/tamper/wrong-format/future-version/rollback
  (process-kill interrupted-restore remains device-side).
- **§28 / EV-REQ-044** — 044.1 offline readiness report w/ repairs
  ✅-impl (6 measured checks w/ plain repairs, unknowns labelled);
  044.2 answer workbench ✅-impl (editable per-answer doc,
  append-only versions, restore-as-new-version undo, file export;
  model text enters as a draft proposal only, nothing executes;
  line diff + accept/reject still ⬜); 044.3 "Explain this part" side talks
  savable as branches ✅-impl via Ask-another-agent excerpt-only
  side chats (in the 044.5 group; savable branches ⬜); 044.4 conversation map ✅-impl (header map lists turns w/
  author+snippet; jump highlights, Latest returns); 044.5 saved pairs/rankings/cost history/
  workspaces/quick switch/Prompt Studio/incognito/Model Doctor
  reusing earlier components ⬜ P10.
- **§29 / EV-REQ-047** — 047.1 domain tests 🟡 (494 passing at
  HEAD incl. cold-launch smoke mounting the real App root);
  047.2 migration tests ⬜ (binds native milestone); 047.3 contract
  tests 🟡 (cloud client + provider shapes); 047.4 instrumentation/
  visual: preview harness 17 assertions 🟡, device screenshots
  pending KI-002; 047.5 fixtures only in test builds ✅-pattern;
  047.6 exact device/variant/commit/command/outcome in
  TEST_REPORT.md 🟡.
- **§30 / EV-REQ-048** — 048.1 one-handed phone completion 🟡;
  048.2 tablet/foldable enhance only 🔧; 048.3 ≥48dp targets 🟡;
  048.4 no hover/keyboard-only paths 🟡; 048.5 TalkBack parity ✅-
  pattern (a11y actions for swipe/long-press/back).
- **§31 / EV-REQ-049** — 049.1 P0→P11 order 🟡 (P0/P1 done,
  resuming at earliest unmet dependency = P2 seams);
  049.2 local incremental commits ✅; 049.3 no push/publish/paid-CI
  w/o authorization ✅ (android.yml is dispatch-only);
  049.4 toolchain gaps don't block source work ✅ (compile/device
  stay ⬜-pending honestly).
- **§32 / EV-REQ-050** — 050.1 precise labels ✅; 050.2 evidence
  over claims ✅; 050.3 no invented metrics ✅; 050.4 cost flagging
  ✅.
