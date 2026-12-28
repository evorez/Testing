# llama.cpp pin (verified upstream)

The app does not compile llama.cpp itself: `llama.rn` vendors it, and the
Android build compiles that vendored tree from source (CPU variants only;
see `.github/workflows/release.yml`). The pin is therefore recorded here so
the exact upstream revision behind every build is auditable, and so a
future upgrade is a deliberate, reviewed change — never a silent drift.

| What | Value |
|---|---|
| npm package | `llama.rn@0.13.1` (`app/package.json`: `^0.13.1`, lockfile-pinned) |
| Upstream repo | https://github.com/ggml-org/llama.cpp |
| Upstream tag | `b13679` |
| Upstream commit | `3829b077cece59f7c68d2a09f4f2897e6a678c6a` ("CUDA: trim unused ncols2 FA instantiations (#35697)") |
| Source of truth in-tree | `node_modules/llama.rn/vendor/VERSIONS` (`LLAMA_CPP_REF`, `LLAMA_CPP_COMMIT`) |
| Local patch | `app/patches/llama.rn+0.13.1.patch` (applied by `patch-package` on postinstall; verified present in the APK by `release.yml`) |

Verified 2026-12-27 against the upstream repo: tag `b13679` resolves to
commit `3829b077cece…`, matching `vendor/VERSIONS` and
`vendor/llama.cpp/common/build-info.cpp` (`LLAMA_BUILD_NUMBER = 13679`,
`LLAMA_COMMIT = "3829b07"`).

## Upgrading the pin

1. Pick the new upstream tag from ggml-org/llama.cpp releases.
2. Bump `llama.rn` to a version whose `vendor/VERSIONS` pins that tag (or
   sync the vendor tree via llama.rn's `npm run sync:vendor` if maintaining
   a fork — not the current setup).
3. Lockfile-update `llama.rn`, re-apply/refresh
   `app/patches/llama.rn+0.13.1.patch` (rename for the new version), and
   confirm `patch-package` applies cleanly.
4. Run the full JS gates, then a manual-workflow Android build
   (`.github/workflows/android.yml`, `workflow_dispatch` only) and confirm
   the APK contains the patched `librnllama*.so`.
5. Update this file in the same commit.

## Native migration note (EV-REQ-046 / ADR-010)

When the Kotlin/NDK migration happens, the same pinned commit is the
starting point for the app-owned CMake/JNI build, so behaviour comparisons
against the llama.rn build stay meaningful. The V2 target of min SDK 26
and arm64-v8a + 16 KB page support applies to that build; the current
llama.rn build targets minSdk 24 (recorded gap, KI-010).
