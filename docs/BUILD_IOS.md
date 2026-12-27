# Building for iOS

Evorez Ai runs on iOS as well as Android. The inference engine is the same
(llama.cpp via llama.rn); the differences are the native memory module, Metal
GPU offload, and how you sign the build.

> You need a **Mac** with Xcode. iOS builds cannot be produced on Linux or
> Windows.

---

## 0. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| macOS | 13+ | Xcode 15+ |
| Xcode | 15 or newer | `xcode-select --install` if needed |
| CocoaPods | 1.15+ | `sudo gem install cocoapods` |
| Node.js | ≥ 22.11 | |
| Ruby | 2.7+ | Bundled with macOS |
| Watchman | latest | `brew install watchman` — optional but avoids Metro warnings |

Install the iOS deployment dependencies:

```bash
cd app
bundle install
```

If `bundle install` complains about a missing `Gemfile.lock`, the project
already ships one at the repo root.

---

## 1. Get the code

```bash
git clone <your-repo-url>
cd Testing
cd app
npm install
```

`npm install` does three things:

1. `llama.rn`'s postinstall downloads the **prebuilt xcframework** (llama.cpp
   compiled for iOS arm64 + simulator). This is why the build is fast and the
   app small.
2. **our** `postinstall` runs `patch-package`, applying
   `patches/llama.rn+0.13.1.patch` (a Qualcomm SoC-detection regex, plus a
   fix for the "thinking" end tag on tokenizers that merge the newline into
   the preceding token).
3. Autolinking wires up `llama.rn`, `@dr.pogodin/react-native-fs`,
   `@react-native-documents/picker` and `@react-native-async-storage`.

   The filesystem library is the maintained fork of `react-native-fs`: the
   original is unmaintained and its Android build does not work with the
   AGP 9 toolchain (it pulls AGP 1.5.0 into its own buildscript and has no
   `namespace`, which AGP 8 requires). It is pinned to 2.40.4 because 2.41.0
   added `ArrayBuffer` to its TurboModule spec, which React Native 0.87's
   codegen rejects for Java/Kotlin TurboModules.

---

## 2. Install pods

```bash
cd app/ios
bundle exec pod install
cd ..
```

> **If the pod install fails on the llama.rn native artifacts**, it's the TLS
> certificate chain in your environment. llama.rn can also build llama.cpp
> from source for iOS (slower, needs CMake + the Xcode toolchain):
> see `node_modules/llama.rn/README.md`.

---

## 3. Run it

```bash
npm run ios
```

This builds the app, boots the simulator, installs it, and starts Metro.

**On a real device:**

1. Open `ios/PhoneAI.xcworkspace` (the **workspace**, not the project — the
   workspace is what CocoaPods generates).
2. Select the `PhoneAI` scheme and your device.
3. Set your **team** under Signing & Capabilities (a free Apple ID works for
   device installs, but it expires every 7 days).
4. Press ⌘R.

---

## 4. iOS specifics that are already handled

### The DeviceMemory native module

`ios/PhoneAI/DeviceMemory.swift` is the iOS counterpart of the Android one.
It reports:

- `totalRamMb` — from `ProcessInfo.physicalMemory`
- `availableRamMb` — 65% of physical RAM, which is the conservative figure
  for what an app can actually use before iOS's jetsam kills it
- `cores` — `ProcessInfo.activeProcessorCount`
- `soc` — the hardware identifier (`iPhone16,2` etc.)
- `isTablet`

iOS has no equivalent of Android's `ActivityManager.MemoryInfo`, and
`os_proc_available_memory()` only works on macOS — so the usable figure is a
deliberate, documented fraction of physical RAM rather than a live reading.

There is no "expanded RAM" trap on iOS: virtual memory doesn't exist in the
Android sense, so the app doesn't have to warn about swap.

### Metal GPU offload

On iOS, `n_gpu_layers` is honoured (99 = offload everything to Metal). On
Android it is forced to 0, because Android's Vulkan/OpenCL backends are
device-specific and crash with flash attention enabled.

To use it:

1. Open Settings → **GPU layers (iOS only)**.
2. Set it to `99` to offload every layer.
3. Reload the model (the value is applied at load time).

If you see garbage output, drop it back to `0` and use CPU.

### Document picker

`UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace` are enabled in
`Info.plist`, so you can also drag a `.gguf` into the app via Finder or
AirDrop and pick it up in Models → Import.

### Orientations

Portrait plus landscape on iPhone and iPad. The layout responds to width:
at ≥760pt the conversation drawer becomes a permanent sidebar instead of a
sheet.

---

## 5. Release build

### 5a. Bundle identifier

Set your own in Xcode (`Signing & Capabilities → Bundle Identifier`), and in
`ios/PhoneAI/Info.plist` if you use a custom one.

### 5b. Archive

```bash
cd app
npx react-native run-ios --configuration Release
```

Or from Xcode: **Product → Archive**, then **Distribute App** in the
organizer.

> For an unsigned simulator build:
> ```bash
> cd ios && xcodebuild -workspace PhoneAI.xcworkspace \
>   -scheme PhoneAI -configuration Release -sdk iphonesimulator \
>   -derivedDataPath build CODE_SIGNING_ALLOWED=NO build
> ```

### 5c. TestFlight / App Store

1. Xcode → the target → **Signing & Capabilities** → Apple Developer
   account → **Automatically manage signing**.
2. **Product → Archive**.
3. Organizer → **Distribute App** → App Store Connect → upload.

---

## 6. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `pod install` fails on certificates | Corporate proxy | `sudo gem install cocoapods --source http://rubygems.org` or set `SSL_CERT_FILE` |
| `Unable to verify the first certificate` in `npm install` | Firewall blocking `release-assets.githubusercontent.com` | Set `NODE_EXTRA_CA_CERTS=/path/to/ca.pem`, or build llama.cpp from source |
| `No such module 'RNLlama'` | Pods not installed | `cd ios && bundle exec pod install` |
| Archiving fails: "requires a development team" | No team set | Set a team under Signing & Capabilities |
| App is slow / hot | CPU inference | Lower **Max new tokens** and **Context size**. On iOS, raise **GPU layers** to 99. |
| Model loads then dies | Out of memory | Lower the context size, use a smaller quant (IQ4_XS / Q4_0) |
| Garbled output | Metal offload issue | Set GPU layers back to 0 |
| Simulator shows `unsupported architecture` | Prebuilt artifact mismatch | Build for a real device, or run `pod install` with `USE_FRAMEWORKS=1` |

---

## 7. Legal notes before you publish

- The **app code** is yours to license as you like.
- The **models** are not. Llama 3.2 ships under the Llama Community License
  (note the 700M MAU clause if you ship it commercially); Gemma has its own
  terms; Qwen3 and Granite are Apache 2.0.
- **Never bundle a GGUF inside the app.** The App Store rejects oversized
  binaries, and it means the model can't be updated without a new build.
  Download on first run (that's what this app does).
- Don't ship uncensored builds in a public listing. They're fine for personal
  and research use; a public app that serves them to other people is a
  different (and much more serious) thing.
