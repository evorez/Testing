---
name: personal-ai-stack
description: Build a free, private, personal AI (chat + agents + images) that runs entirely on hardware you own. Use when the user wants "their own AI", a local ChatGPT clone, self-hosted models, uncensored/local model setup, on-device inference, fine-tuning, or an agent that can install skills and use tools. Triggers on: "own AI", "like OpenAI", "local LLM", "offline AI", "my own assistant", "agent that can install", "free AI", "no budget for Claude/GPT".
---

# Personal AI Stack (free, private, yours)

## The one decision that matters

| Route | Cost | Verdict |
|---|---|---|
| Train a model from scratch (GPT-4 style) | Millions $ + datacenter | ❌ Never for personal use |
| Fine-tune / abliterate an open model | $0 | ✅ Only when prompt+RAG isn't enough |
| **Run an open model on your own hardware** | $0 | ✅ **Default answer** |

"Own AI" = open weights + your own hardware + your own system prompt + your own data.
The weights are not yours, the *deployment* is. That's the honest framing — say it plainly.

## Architecture (the OpenAI clone, minus the bill)

```
Chat UI (Next.js / React Native)
   ↓  OpenAI-compatible HTTP
Your API (FastAPI, or llama-server's built-in one)
   ↓
Agent loop (tools: shell, web, files, gh)
   ↓
Model (Llama / Qwen / Mistral / Phi) on your machine
```

Every layer except the weights is free, and every layer is replaceable.

## Choosing a model by your RAM

This is the #1 failure point. Size the *file*, then the *runtime*.

```
runtime RAM ≈ file size × 1.5   (weights + KV cache + activations)
```

| Free RAM | Model | Use |
|---|---|---|
| 4 GB | 0.5B–1B Q4_K_M | Classification, short answers |
| 8 GB | 1.5B–3B Q4_K_M | Chat, light coding |
| 16 GB | 7B–8B Q4_K_M | Real coding + reasoning |
| 32 GB+ | 14B–32B Q4_K_M | Near-frontend quality |

Sweet spot quant: **Q4_K_M**. Avoid Q2_K (lossy garbage), avoid Q8_0 (wastes RAM for no gain).

## The three levels of "editing" a model

Always offer these in this order — most people only need level 1.

1. **System prompt (Modelfile)** — 2 minutes, no training, instantly changes behaviour.
   ```
   FROM llama3.2
   PARAMETER temperature 0.7
   SYSTEM """You are my personal design assistant..."""
   ```
   ```
   ollama create my-ai -f Modelfile && ollama run my-ai
   ```
2. **RAG** — feed it your files at chat time. No training, no forgetting.
3. **LoRA fine-tune** — actually retrains an adapter. Free on Google Colab via Unsloth.

## Agents = model + tools + loop

The model does not *do* things. It emits tool calls; your code executes them.

```
User → model plans → tool call JSON → executor runs it → result fed back → model answers
```

Give an agent a shell and it can `pip install`, `git clone`, run `gh`.
Give it a shell and it can also `rm -rf`. **Always ship an approval gate.**

## Safety rails for any agent with a shell

- Sandbox (Docker/VM), never bare-metal on the host
- Human approval before install/execute
- Command allowlist (`pip install`, `git clone`, `gh`) + denylist (`sudo`, `rm -rf`, `curl | bash`)
- Secrets stay out of the model's context window
- Read-only mounts for the model's file access

## Uncensored models (legal, personal use)

"Unsensored" = refusal directions removed from the weights (abliteration). It is a
*weight edit*, not a fine-tune; no new training happens.

- Personal/offline use: fine and legal under the base model's license.
- Publishing them: check the license (Llama Community License ≠ Apache 2.0).
- Cloud platforms filter + log → use local if you want privacy.
- **Never auto-deploy uncensored models to end users.** Research/experimentation only.

## Image generation

Text models can't draw. Two-model pipeline, both free:

```
Llama writes a great prompt → Flux.1 Schnell / SDXL renders it
```

Local = ComfyUI or A1111. Flux.1 Schnell is the current best free quality/speed.

## Self-improvement loop (the honest version)

Models are frozen after training. "Learns from the internet" requires a pipeline:

```
browse → collect → YOU filter → fine-tune → swap model → repeat
```

Auto-training on raw web data causes poisoning and catastrophic forgetting.
Always keep a human in the filter loop.

## Checklist for "build me my own AI"

- [ ] Pick target hardware → pick model size that fits
- [ ] Download weights (Ollama / HF GGUF)
- [ ] Add a system prompt / persona
- [ ] Wrap in an API (llama-server gives you OpenAI-compatible for free)
- [ ] Add chat UI
- [ ] Add tools + approval gate
- [ ] Add persistence (chat history, memory)
- [ ] Ship
