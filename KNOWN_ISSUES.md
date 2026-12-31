# KNOWN_ISSUES.md — open issues, blockers and noted gaps

Each issue states evidence, impact and the exact unblocker. Issues
close only with the evidence named here, recorded in
`TEST_REPORT.md` / `IMPLEMENTATION_STATUS.md`.

## KI-001 — Cloud models do not auto-load after API key submit 🔧

- **Found:** owner device flow, reported in Hinglish: "API submit ki
  lekin waha se models kese load hongy?" Owner instruction: do not
  change, only note ("Changes mat karna, sirf note kr").
- **Current behaviour (verified in code):** saving a key alone fetches
  nothing. Models appear only after tapping **Test connection** in
  the provider detail (which calls GET /models), then selecting one
  model from the list (or typing an exact id manually) and pressing
  **Save**. Only that one selected model per provider is stored, so
  the catalogue shows at most one cloud model per provider; choosing
  another replaces it.
- **Impact:** first-time users reasonably expect that submitting a key
  loads that provider's models. This is the single most confusing
  onboarding step in the app.
- **Workaround today:** Cloud Models → provider → key → Test
  connection → tap a model (or type its exact id) → Save (top-right
  check) → Models tab "In the cloud" → Use, or pick it in the chat
  model sheet. Explained to the owner on 2026-12-28.
- **Update (2026-12-28):** the owner's V2 master prompt (sections 10
  and 12) now explicitly requires full in-chat provider catalogues
  and send-preview consent. That supersedes the earlier note-only
  direction for this item: implementation is authorized and scheduled
  as P3, but it has not been built yet, so the behaviour above is
  still what ships today.
- **Update (2026-12-27, autonomous V2 continuation):** P3 slice 1
  landed locally (unpushed): per-provider catalogues are fetched
  (`GET /models`) when the chat picker opens, when the hub opens,
  and when a key is saved while the hub is mounted; cached
  per provider+endpoint (key never stored); the picker and "In the
  cloud" now list the full fetched catalogue with the configured
  model first. Still true: exactly one *configured/default* model
  per provider is stored (by design — catalogue entries become
  permanent only when picked, then restore by `cloud:` id), and
  real-provider behaviour is unverified until exercised with the
  owner's keys (fixture-tested only). Pagination, last-refresh
  timestamps and pull-to-refresh *stale labelling* in the picker UI
  remain partial (pull-to-refresh landed; stale errors are surfaced
  via hook state, not yet rendered per-provider).
- **Unblocker:** P3 implementation (per-provider adapters, pagination
  and caching, multi-model catalogue storage).

## KI-002 — v0.5.0 physical-device verification pending 🟡

- **Missing evidence:** owner-phone confirmation of (a) Hub download
  completing and loading, (b) grey scroll-indicator bar gone,
  (c) switch/slider/segmented feel and animation, (d) live cloud chat
  with the owner's own key, (e) composer in the redesigned UI.
- **Why it matters:** several shipped fixes were motivated by device
  screenshots; sandbox tests cannot prove window behaviour, feel or
  live-provider behaviour.
- **Unblocker:** owner installs v0.5.0, runs the checklist in
  ROADMAP.md step 1, sends screenshots. Each confirmed item upgrades
  its row in IMPLEMENTATION_STATUS.md from IMPLEMENTED to VERIFIED.

## KI-003 — Hub download ENOENT: fix implemented, device re-test pending 🟡

- **History:** an earlier device build showed a raw download ENOENT
  dialog. Code was hardened (unique staging per attempt, download
  de-duplication, post-write verification, copy fallback, adapter
  detection, memory preflight) and covered by downloader,
  download-failures, load-failures and imported-model suites.
- **Status:** test-verified, not device-verified. The owner's next
  Hub download on v0.5.0 is the confirming evidence (see KI-002a).
- **Unblocker:** that download succeeding on device, or a new
  screenshot with the exact error to root-cause from.

## KI-004 — Claude Code hooks not live-verified (no Claude CLI here) ❌

- **Evidence:** `which claude` finds nothing in this sandbox;
  fetching the official hooks documentation failed (curl returned
  000 — the sandbox network only allows a small host list).
- **What is verified:** hook scripts run correctly when invoked
  directly with Claude Code-style JSON payloads (unit tests in
  `tests/test_pipeline.py`); settings JSON structure and script
  references are validated by `scripts/verify_pipeline.py`.
- **What is not:** that a real Claude Code session loads
  `.claude/settings.json`, fires all four events, and surfaces the
  injected context. Until someone runs Claude Code in this repo, the
  hooks are IMPLEMENTED, not VERIFIED, and the documents remain the
  fallback enforcement (by design).
- **Unblocker:** one Claude Code session in this repository:
  confirm SessionStart context appears, UserPromptSubmit reminder
  arrives, a broken Python edit is flagged by PostToolUse, and Stop
  behaves with a dirty tree.

## KI-005 — Preview pixels verified; physical-device visual review remains 🟡

- **Evidence:** the earlier Chromium CDN download failed (ECONNRESET), but
  npm-distributed Chromium later launched successfully. The current preview
  produced 13 real Chromium PNGs in `delivery/screenshots/`, including
  phone-sized modal/drawer and control states; `preview/scripts/check.mjs`
  also checks the rendered real screens.
- **Impact:** browser captures do not prove Android/iOS native rendering,
  touch feel, frame rate, or device-specific safe-area behavior. Those still
  need owner-device screenshots and measurements.
- **Unblocker:** owner-device visual review of the current build; retain the
  browser captures as preview regression evidence, not as device proof.

## KI-006 — Keyboard activity-exit behaviour unverified 🟡

- **Known good:** keyboard avoidance layout was device-confirmed.
- **Unknown:** behaviour when the activity exits/recreates with the
  keyboard up (rotation, recents, split-screen) on the current
  edge-to-edge configuration.
- **Unblocker:** device pass covering rotation and background/foreground
  with the keyboard open, screenshot evidence.

## KI-007 — Back-chevron icon geometry needs visual review 🟡

- **Context:** the hand-drawn chevron set in `app/src/components/Icon.tsx`
  was extended during the iOS redesign; the left-chevron geometry
  plausibly needs a visual once-over on device (stroke joins at small
  sizes are hard to judge from markup assertions).
- **Unblocker:** a device screenshot of a pushed screen (Cloud Models
  detail) at normal size; adjust optical centering if it looks off.

## KI-008 — Provider free tiers change without notice ℹ️

- **Context:** OpenRouter, Gemini, Groq, FreeModel and others adjust
  quotas and model availability over time. Preset copy in
  `app/src/llama/cloud/providers.ts` is a snapshot, deliberately
  honest ("20 requests a minute, 50 a day" for OpenRouter free at
  writing time) rather than a promise.
- **Handling:** re-verify limits against provider docs before quoting
  them in release notes; the app itself surfaces provider errors
  verbatim, so drift shows up as a clear message, not silent breakage.

## KI-009 — Assistant prose selection capture is platform-limited 🟡

- **Evidence:** React Native 0.87's `Text` exposes no
  selection-change event to JS (absent from its types and from the
  native view config's direct event types in the installed
  node_modules). There is therefore no JS-side range for prose
  paragraphs in assistant Markdown.
- **What works today:** exact selection capture where it matters
  most — user messages and code blocks render as read-only
  `TextInput`, whose selection event is fully typed, giving
  byte-exact excerpts including indentation. Assistant prose can be
  quoted whole-message (swipe / long-press / accessibility Reply).
- **Unblocker:** a native text-selection bridge (part of the native
  migration, ADR-010) or an upstream RN event. Until then prose
  sentence-selection remains PARTIAL by platform, not by omission.

## KI-010 — Native compile/device verification pending; no local Android SDK ❌

- **Context:** V2 section 02 prescribes native Kotlin/Compose/Room/
  DataStore/WorkManager/Keystore/NDK. The shipped app remains
  React Native (see ADR-010 for the incremental strategy). This
  sandbox has no Java, Android SDK, adb or emulator. A manual debug
  workflow is prepared, but it has not been dispatched and no APK has
  been produced; the release workflow was not run.
- **Impact:** stack-bound V2 items (Room migrations, real Keystore-backed
  vault/backup verification, packaged-library checks and offline
  no-INTERNET variant manifest proof) cannot be claimed from the
  current tree. They are tracked per-requirement in MASTER_SPEC.
- **Unblocker:** an explicitly authorized debug CI run or local Android
  toolchain, followed by owner-device verification. No release signing
  or publication is authorized by this work.

## KI-011 — Solid home redesign needs device motion/performance verification 🟡

- **Missing evidence:** physical-device screenshots of the new header and
  bottom provider shortcuts, plus measured 120/144 Hz interaction and
  animation behaviour. Sandbox render/tests do not prove frame rate, touch
  feel, reduced-motion behaviour, or iOS 27 compatibility.
- **Scope:** the bottom entries open the existing cloud-provider editors;
  they are provider shortcuts, not a new backend or a verified MCP server.
- **Unblocker:** owner-device measurement and screenshots for the home
  screen, Find in chat, Persona, drawer navigation, and connector editors.
