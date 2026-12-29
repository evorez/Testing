# Building the APK

This is the full path from a fresh clone to an installable `.apk` on your phone.

> You need to build this **on your own machine** (Windows/macOS/Linux).
> The llama.rn native module compiles llama.cpp for Android with the NDK,
> which needs the Android SDK — that can't run in a browser sandbox.

---

## 0. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | ≥ 22.11 | `node -v` |
| JDK | 17 | Android Gradle Plugin needs 17 |
| Android Studio | Ladybug or newer | Gives you the SDK + NDK |
| Android SDK | API 37 | Platform + Build-Tools + NDK 27.x |
| CMake | 3.22+ | llama.rn builds llama.cpp from source |

Install the Android SDK components (SDK Manager → SDK Tools → check):

- ✅ Android SDK Platform 37
- ✅ Android SDK Build-Tools 37.0.0
- ✅ Android SDK Platform-Tools (adb)
- ✅ Android NDK (Side by side) **27.1.12297006**
- ✅ CMake **3.22.1**

Then set `ANDROID_HOME` (or create `app/android/local.properties`):

```properties
sdk.dir=/path/to/Android/Sdk
```

---

## 1. Get the code

```bash
git clone <your-repo-url>
cd Testing
./scripts/fetch-tools.sh     # optional: reference sources for reading
```

---

## 2. Install dependencies

```bash
cd app
npm install
```

`npm install` does three things behind the scenes:

1. `llama.rn`'s own postinstall downloads the **prebuilt JNI libraries**
   (the compiled llama.cpp for arm64). This is why the APK is small and the
   build is fast. It downloads from GitHub Releases — if you're behind a
   firewall that blocks `release-assets.githubusercontent.com`, the build will
   fall back to compiling llama.cpp from source (slower, needs CMake + NDK,
   and the OpenCL headers).

   Set `RNLLAMA_SKIP_POSTINSTALL=1` to skip the download entirely and always
   build llama.cpp from source. That is what the release workflow does: it
   keeps the build independent of the release CDN and makes sure the APK is
   compiled from the sources in this repository.

2. **our** `postinstall` runs `patch-package`, which applies
   `patches/llama.rn+0.13.1.patch`. The patch has two changes:
   - the Qualcomm SoC pattern accepts a trailing letter (`SM8750A`), so
     Snapdragon devices are detected as Hexagon capable;
   - the "thinking" end tag is retokenized with the surrounding whitespace
     trimmed, for tokenizers that merge the newline into the preceding token.

   Both live in files that are **always compiled from source** — the SoC
   pattern in Java, the tokenizing in llama.rn's JSI wrapper — so the patch
   is in the APK whether llama.cpp itself comes from a prebuilt or is built
   locally. `app/__tests__/llama-rn-patch.test.ts` guards this: it checks
   that the patch still applies to a pristine llama.rn install.

3. Autolinking wires up `llama.rn`, `@dr.pogodin/react-native-fs`,
   `@react-native-documents/picker` and `@react-native-async-storage`.

   The filesystem library is the maintained fork of `react-native-fs`: the
   original is unmaintained and its Android build does not work with the
   AGP 9 toolchain (it pulls AGP 1.5.0 into its own buildscript and has no
   `namespace`, which AGP 8 requires). It is pinned to 2.40.4 because 2.41.0
   added `ArrayBuffer` to its TurboModule spec, which React Native 0.87's
   codegen rejects for Java/Kotlin TurboModules.

### What gets compiled

| Part | Where it comes from |
|---|---|
| `librnllama*.so` (llama.cpp) | prebuilt download, or compiled locally |
| `librnllama_jni*.so` (JNI + JSI wrapper) | always compiled locally |

`app/android/gradle.properties` narrows the build down to two ABIs
(`arm64-v8a,x86_64` — llama.rn only supports 64-bit), and
`app/android/app/build.gradle` applies the same `abiFilters`. The release
workflow also rejects any APK containing another native ABI. Three CPU variants
(`rnllama`, `rnllama_v8_2_dotprod_i8mm`, `rnllama_x86_64`) are built; every
extra variant is another full copy of llama.cpp and costs about four minutes.

To build all of them — including the OpenCL/Hexagon variants, which need the
Hexagon SDK — override the list:

```bash
cd app/android
./gradlew assembleRelease -PrnllamaVariants=
```

### Why the APK is over 100 MB

The release APK is about 104 MB. Nothing is downloaded with the app — the
models come from HuggingFace on first run — so the size is all code:

| Area | Size | What it is |
|---|---|---|
| llama.cpp engine | ~60 MiB | `librnllama*.so`, one copy per CPU variant and ABI |
| React Native runtime | ~24 MiB | `libreactnative.so`, Hermes and the other native libraries, once per ABI |
| Java/Kotlin bytecode | ~11 MiB | `classes.dex` — R8 minification is off (`enableProguardInReleaseBuilds = false` in `app/android/app/build.gradle`) |
| Hexagon DSP libraries | ~10 MiB | `assets/ggml-hexagon/libggml-htp-*.so`, **unused**: the build has no Hexagon SDK, so there is no DSP backend to load them into |
| llama.rn JNI wrappers | ~3 MiB | the Java/Kotlin bridge |
| JavaScript bundle | ~1 MiB | the app code |

Two thirds of that is the llama.cpp engine, which exists four times over:
two CPU variants on ARM, and one variant on x86_64 for emulators. The x86_64
half of the APK is only needed for the Android emulator — a phone never
touches it.

Every release publishes this breakdown, measured from the APK that was
actually built, in the release notes. Locally you can reproduce it with:

```bash
cd app
node scripts/apk-size-report.js path/to/Evorez\ Ai.apk
```

---

## 3. Debug build (fastest path to a working app)

```bash
cd app
npm run android
```

This builds a debug APK, installs it over USB (or ADB-over-WiFi), and starts
Metro.

**Enable USB debugging** on the phone: Settings → About phone → tap
"Build number" 7 times → Developer options → USB debugging.

If the phone isn't over USB:

```bash
adb connect <phone-ip>:5555
adb devices
npm run android
```

---

## 4. Release APK (what you actually want to install)

A release APK is smaller, faster, and doesn't need Metro running.

### 4a. Generate a keystore (do this ONCE, keep it safe)

```bash
cd app/android
keytool -genkeypair -v \
  -keystore phoneai-release.keystore \
  -alias phoneai \
  -keyalg RSA -keysize 2048 -validity 10000
```

> ⚠️ Back this file up. Without it you can never update the app on Play
> Store — you'd have to change the signing key and reinstall from scratch.
> Never commit it (it's already in `.gitignore`).

### 4b. Configure signing

Create `app/android/gradle.properties` (or add to it):

```properties
PHONEAI_UPLOAD_STORE_FILE=phoneai-release.keystore
PHONEAI_UPLOAD_KEY_ALIAS=phoneai
PHONEAI_UPLOAD_STORE_PASSWORD=your-password
PHONEAI_UPLOAD_KEY_PASSWORD=your-password
```

### 4c. Wire up `signingConfigs`

Edit `app/android/app/build.gradle`:

```gradle
android {
    signingConfigs {
        release {
            if (project.hasProperty('PHONEAI_UPLOAD_STORE_FILE')) {
                storeFile file(project.property('PHONEAI_UPLOAD_STORE_FILE'))
                storePassword project.property('PHONEAI_UPLOAD_STORE_PASSWORD')
                keyAlias project.property('PHONEAI_UPLOAD_KEY_ALIAS')
                keyPassword project.property('PHONEAI_UPLOAD_KEY_PASSWORD')
            }
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled true
            proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"
        }
    }
}
```

And add to `app/android/app/proguard-rules.pro`:

```proguard
-keep class com.rnllama.** { *; }
-keep class in.evorez.ai.devmem.** { *; }
-keep class com.facebook.jni.** { *; }
```

### 4d. Build it

```bash
cd app
npm run apk:release
```

The APK lands at:

```
app/android/app/build/outputs/apk/release/Evorez Ai.apk
```

Copy it to the phone and install (enable "install from unknown sources"), or:

```bash
adb install -r "app/android/app/build/outputs/apk/release/Evorez Ai.apk"
```

For an **AAB** (Play Store upload format):

```bash
npm run apk:release:bundle
# → app/android/app/build/outputs/bundle/release/Evorez Ai.aab
```

### 4e. Or let CI build it

Pushing a `v*` tag builds the release APK on GitHub and attaches it to the
release:

```bash
git tag v0.4.0
git push origin v0.4.0
```

> Pick a version that is not taken: `gh release list` shows what is
> already published, and a published tag is never moved.

The workflow compiles llama.cpp from source with the same variant list as
the local build, so the APK it produces matches what you get here. When the
build fails, it attaches a diagnostics report to the release and uploads the
full Gradle log as a workflow artifact.

---

## 5. First run on the phone

1. Open **Models** → pick a model → **Download**.
   - The app shows the exact size (pulled live from the HuggingFace API) and
     a RAM estimate *before* you commit.
   - On a 6 GB phone, start with **Llama 3.2 1B — Abliterated** (~0.8 GB) or
     **Llama 3.2 3B** (~2 GB) if you have headroom.
2. Tap **Load**.
3. Open **Chat** and say something.

---

## 6. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| App dies on model load | Not enough RAM | Use a smaller quant (IQ4_XS / Q4_0) or a smaller model. Lower Context size in Settings. |
| `Unable to verify certificate` during `npm install` | Corporate proxy / firewall | Set `NODE_EXTRA_CA_CERTS=/path/to/ca.pem`, or install with `RNLLAMA_SKIP_POSTINSTALL=1` and build llama.cpp from source. |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | Different signing key | `adb uninstall in.evorez.ai` then reinstall. |
| `Build failed ... llama.cpp` | Missing NDK/CMake | Install NDK 27.x + CMake in SDK Manager; check `local.properties`. |
| Gradle `OutOfMemoryError` | Low RAM on build machine | Add `org.gradle.jvmargs=-Xmx4g` to `android/gradle.properties`. |
| Model loads but replies are garbage | Quant too low, or wrong chat template | Try Q4_K_M / Q5_K_M; use a model with an Instruct/Chat template. |
| App is slow / hot | CPU inference | Lower `Max new tokens` and `Context size`. Close other apps. |

---

## 7. Where the model files live

```
/data/data/in.evorez.ai/files/models/<repo>__<file>.gguf
```

They're inside the app sandbox, so uninstalling the app deletes them. Use
**Export/Import a .gguf from this device** in the Models tab to move models
around without re-downloading.

---

## 8. Legal notes before you publish anything

- The **app code** here is yours to license as you like.
- The **models** are not. Llama 3.2 ships under the Llama Community License
  (note the 700M MAU clause if you ship it commercially); Qwen3 and Gemma are
  Apache 2.0. Check the licence of whatever you bundle.
- **Never bundle a GGUF inside the APK.** Play Store rejects oversized
  binaries, and it also means the model can't be updated without a new APK.
  Download on first run (that's what this app does).
- Don't ship uncensored builds in a public listing. They're fine for personal
  and research use; a public app that serves them to other people is a
  different (and much more serious) thing.
