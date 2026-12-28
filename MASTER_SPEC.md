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
