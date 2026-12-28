---
name: phone-llm
description: Run language models locally on an Android/iOS phone — React Native (llama.rn) or Termux (llama.cpp). Use when the user wants an offline AI app, a phone that runs any GGUF model, on-device inference, an APK that bundles a model, or wants to run uncensored models privately on mobile. Triggers on: "run model on phone", "offline AI app", "GGUF on Android", "APK with AI", "local LLM mobile", "phone pe AI".
---

# On-device LLM (phone)

## Two routes

| Route | Use when | Stack |
|---|---|---|
| **Termux + llama.cpp** | You want a terminal, not an app. Fastest to a working model. | Termux (F-Droid) + `pkg install llama-cpp` |
| **React Native + llama.rn** | You're shipping an app/APK. | RN + llama.rn (wraps llama.cpp over JSI) |

For shipping an APK → **React Native + llama.rn**.

## Hard numbers (Android)

```
runtime RAM ≈ GGUF file size × 1.5
```

| Phone RAM | Model that fits | Notes |
|---|---|---|
| 4–6 GB | 0.5B–1.5B Q4_K_M | Close other apps first |
| 6–8 GB | 1.5B–3B Q4_K_M | Sweet spot for most phones |
| 8–12 GB | 3B–4B Q4_K_M | Better quality, ~12–25 tok/s |
| 12 GB+ | 7B–8B Q4_K_M | Loads if ctx is modest; slow |

"Expanded/virtual RAM" is **swap** — it works but thrashes storage and will be slow.
Treat expanded RAM as if it isn't there.

## llama.rn essentials

```ts
import { initLlama } from 'llama.rn'

const ctx = await initLlama({
  model: modelPath,        // local .gguf path
  n_ctx: 2048,             // keep low; KV cache scales linearly
  n_threads: 4,            // ~ big-cores - 2
  n_gpu_layers: 0,         // Android: start at 0 (CPU safe default)
  use_mlock: true,
})

await ctx.completion({ prompt, n_predict: 256 }, (t) => setText(x => x + t.token))
```

### Android rules (learned the hard way)

- `android:largeHeap="true"` in AndroidManifest `<application>` — else OOM on model load
- `n_gpu_layers = 0` by default. OpenCL/Vulkan is device-specific and can crash.
  Flash attention + GPU layers > 0 is a known Android crash combo — never combine.
- KV-cache quantisation (q8_0 / q4_0) is a bigger win than GPU offload. f16 → q4_0 ≈ 3× faster.
- `use_mmap: true` — weights stay file-backed, Android's LMK treats them leniently
- Never bundle the GGUF in the APK (Play Store rejects big binaries). Download on first launch.
- `initLlama()` is expensive (2–5 s). Load eagerly at app start, keep the context in a ref/singleton.
  Reinitialising per request = SIGSEGV, not an exception.
- Generation must live outside the component lifecycle, or navigating away kills it mid-stream.
- Cap continuous inference (~30 s/turn). Two minutes of LLM inference ≈ 3–5% battery + heat.

## Never assume the model fits

Before downloading 4 GB over cellular, compute required RAM and compare against the
device's free RAM. Show the requirement next to every model. Filter out what doesn't fit.

## File picking on Android

`content://` URIs are not file paths. Copy the picked file into app storage first,
then pass the real path to `initLlama`.

## Uncensored on phone

- Legal for personal/local use; check base license before redistributing.
- Run locally = nobody sees your prompts. That's the whole point of on-device.
- Keep it out of public builds / Play Store listings.
