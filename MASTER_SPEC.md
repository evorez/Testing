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
