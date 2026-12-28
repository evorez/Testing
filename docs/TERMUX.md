# The no-APK route: llama.cpp directly on your phone

Sometimes you don't want an app — you want a terminal and a model, *now*.
This is the fastest way to get a working on-device LLM, and it's a great way
to test a GGUF before committing to it in Evorez Ai.

> This is the "app-free" path. If you want a real app with a UI, build the
> APK instead → [`BUILD_APK.md`](BUILD_APK.md)

---

## 1. Install Termux (from F-Droid, not Play Store)

The Play Store build of Termux was frozen in 2020 and its package mirrors are
dead. Install from **F-Droid**:

👉 https://f-droid.org/packages/com.termux/

Then in Termux:

```bash
pkg update && pkg upgrade -y
pkg install -y git cmake clang libandroid-spawn
```

## 2. Get llama.cpp

```bash
git clone https://github.com/ggml-org/llama.cpp.git
cd llama.cpp
cmake -B build
cmake --build build --config Release -j4
```

> `-j4` is deliberate. More jobs overheat the phone and can OOM during the
> build. Keep the phone plugged in.

Binaries land in `build/bin/`: `llama-cli`, `llama-server`, `llama-bench`.

**Or** skip the build entirely — the Termux package ships prebuilt binaries:

```bash
pkg install llama-cpp
```

## 3. Download a model

```bash
# small + uncensored, ~0.8 GB
curl -L -o ~/llama-1b-uncensored.gguf \
  "https://huggingface.co/mradermacher/llama-3.2-1b-abliterated-GGUF/resolve/main/llama-3.2-1b-abliterated.Q4_K_M.gguf"
```

Keep models in `~/` (Termux's home dir) — file access is faster there than on
shared storage.

## 4. Chat

```bash
./build/bin/llama-cli -m ~/llama-1b-uncensored.gguf -c 2048 -t 4 \
  -p "Explain what a tokenizer does in two sentences." -n 128 -no-cnv
```

Flags worth knowing:

| Flag | Meaning |
|---|---|
| `-c 4096` | Context size. **The #1 cause of "Termux got killed"** — the KV cache scales linearly with it. |
| `-t 4` | CPU threads. Phones mix fast and slow cores; start at 4, then try 6. |
| `-ngl 99` | Offload to GPU (Vulkan/OpenCL). Optional — see below. |
| `-no-cnv` | Disable conversation mode (single prompt). |

## 5. Or run a server with a web UI

```bash
./build/bin/llama-server -m ~/llama-1b-uncensored.gguf -c 2048 --host 127.0.0.1 --port 8080
```

Open `http://localhost:8080` in the phone's browser for the built-in chat UI,
or point any OpenAI-compatible client at it — including
[Evorez Ai's agent loop](https://github.com/mybigday/llama.rn) if you point it
at `http://127.0.0.1:8080/v1`.

> Bind to `127.0.0.1`, never `0.0.0.0`, on public Wi-Fi.

---

## GPU acceleration (optional, device-specific)

The Vulkan backend talks to your Mali/Adreno GPU through the system
`libvulkan.so`:

```bash
pkg install -y tur-repo x11-repo
pkg install -y vulkan-tools vulkan-headers vulkan-loader-android shaderc
pkg install -y git cmake clang ninja

git clone --depth 1 https://github.com/KhronosGroup/Vulkan-Headers.git ~/Vulkan-Headers

cd ~/llama.cpp
cmake -B build \
  -DGGML_VULKAN=ON \
  -DVulkan_LIBRARY=/system/lib64/libvulkan.so \
  -DVulkan_INCLUDE_DIR=$HOME/Vulkan-Headers/include \
  -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release -j$(nproc)
```

Check it worked — you want to see *"offloaded 27/27 layers to GPU"*:

```bash
./build/bin/llama-cli -hf ggml-org/gemma-3-1b-it-GGUF -ngl 99 \
  -p "Explain what a tokenizer does." -n 128 -no-cnv
```

**Caveats:**
- GPU offload does **not** free up RAM. Phone GPUs share system memory, so
  the model size limit is the same as on CPU.
- Some driver/model combos produce garbage with Vulkan. Fall back to
  `-ngl 0` (CPU) and try a different quant.
- OpenCL (`pkg install llama-cpp-backend-opencl`) is an alternative for
  Adreno GPUs.

---

## Model size vs phone RAM

```
runtime RAM ≈ GGUF file size × 1.5
```

| Phone RAM | Model | Notes |
|---|---|---|
| 4–6 GB | 0.5B–1.5B Q4_K_M | Close other apps first |
| 8 GB | 1B–3B Q4_K_M | Sweet spot for most phones |
| 12 GB | 3B–4B Q4_K_M | Better quality, ~12–25 tok/s |
| 12 GB+ | 7B–8B Q4_K_M | Loads if the context is modest; keep `-c` low |

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Termux closes mid-answer` | Out of memory. Smaller model, smaller quant, or lower `-c` (try 1024). |
| Process killed in the background | Android 12+ kills background processes. Keep Termux in the foreground, or disable battery optimisation for Termux. |
| `pkg: command not found` / mirror errors | You installed the Play Store version. Uninstall, reinstall from F-Droid. |
| Garbled output | GPU driver problem. Set `-ngl 0` and try another quant. |
| `free -h` shows no space | You're on a phone with aggressive storage reclaim. Move models to `~/` and avoid `/sdcard`. |
| `pkg install llama-cpp` not found | `pkg update` first — the package list is stale. |

---

## Next steps

- Want a UI? → build the APK: [`BUILD_APK.md`](BUILD_APK.md)
- Want it on your **desktop** instead? → [Ollama](https://ollama.com) + the
  `personal-ai-stack` skill in [`../skills/SKILL.md`](../skills/SKILL.md)
- Want to fine-tune it? → [`../skills/fine-tune.md`](../skills/fine-tune.md)
