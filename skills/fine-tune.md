---
name: fine-tune
description: Fine-tune, abliterate and quantize open models for free — LoRA/QLoRA on Colab, GGUF conversion, and running a LoRA adapter inside llama.cpp / llama.rn. Use when the user wants to train a model, make it behave a certain way, teach it their own data/style, remove refusals from a model's weights, or convert a model to run on a phone. Triggers on: "train it", "fine-tune", "LoRA", "QLoRA", "Unsloth", "make it write like me", "teach the model", "abliterated", "convert to GGUF", "quantize".
---

# Fine-tuning, abliteration and quantization (free)

## The ladder — stop at the first rung that works

| Rung | Cost | When to use it |
|---|---|---|
| 1. **System prompt** | free, instant | 90% of "I want it to behave like X" |
| 2. **RAG** (feed it files at chat time) | free | "It needs to know *my* documents" |
| 3. **LoRA fine-tune** | free on Colab | "It needs a specific *skill/format/style*" |
| 4. **Abliteration** | free, minutes | "It refuses things I need" |

People jump to rung 3 and waste a week. Rung 1 is a text file.

---

## Rung 1 — System prompt / Modelfile

```bash
cat > Modelfile <<'EOF'
FROM llama3.2
PARAMETER temperature 0.7
PARAMETER top_p 0.95
SYSTEM """You are my personal design assistant.
Always return modern, clean HTML + Tailwind.
Explain code simply, for a CS student."""
EOF

ollama create my-design-ai -f Modelfile
ollama run my-design-ai
```

Or at inference time, no model rebuild:
```python
ollama.chat(model="llama3.2", messages=[
    {"role": "system", "content": "You are ..."},
    {"role": "user",   "content": "..."},
])
```

---

## Rung 2 — RAG

Chunk your documents, embed them, retrieve top-k, put them in the prompt.
No training, no forgetting, and you can swap documents freely.

- Embeddings: `nomic-embed-text` (Ollama) or `bge-small` — both tiny enough
  to run on a phone for a personal corpus.
- A phone can't hold embeddings + a 7B model at once. On-device, RAG works
  for small corpora with a small model. On desktop, no problem.

---

## Rung 3 — LoRA fine-tune, free on Google Colab

LoRA trains a small adapter (50–300 MB) instead of the full model. On a
free Colab T4 you can fine-tune a 1B–7B model in minutes.

### 1. Dataset

JSONL, one example per line. The right size is 100–1000, not 100,000.

```jsonl
{"instruction": "Turn this into a Tailwind card", "input": "<div>...</div>", "output": "<div class=\"card p-4 rounded-lg\">...</div>"}
{"instruction": "Explain this code simply", "input": "def f(x): return x*2", "output": "It doubles x."}
```

Rules:
- **Quality > quantity.** 500 excellent examples beat 50,000 noisy ones.
- Match the *exact* format you want at inference.
- Keep the base model's own distribution in the mix (~20%) so you don't
  destroy general ability. This is called "mixing in the base model".
- No PII, no copyrighted text you can't license, no scraped garbage.

### 2. Train (Colab → Unsloth)

```python
!pip install -q unsloth
from unsloth import FastLanguageModel

model, tokenizer = FastLanguageModel.from_pretrained(
    model_name="unsloth/Llama-3.2-3B-Instruct",
    max_seq_length=2048,
    load_in_4bit=True,
)
model = FastLanguageModel.get_peft_model(
    model,
    r=16,                 # rank: 8 is enough for style, 16-32 for new skills
    lora_alpha=16,
    target_modules=["q_proj","k_proj","v_proj","o_proj",
                    "gate_proj","up_proj","down_proj"],
    lora_dropout=0,
    bias="none",
)

from datasets import load_dataset
dataset = load_dataset("json", data_files="data.jsonl", split="train")

from trl import SFTTrainer
trainer = SFTTrainer(
    model=model,
    tokenizer=tokenizer,
    train_dataset=dataset,
    dataset_text_field="text",
    max_seq_length=2048,
    packing=True,
    args=SFTArguments(
        per_device_train_batch_size=2,
        gradient_accumulation_steps=4,
        warmup_steps=10,
        max_steps=200,          # 100-300 is usually plenty
        learning_rate=2e-4,
        logging_steps=10,
        output_dir="lora",
        optim="adamw_8bit",
    ),
)
trainer.train()
```

### 3. Merge and export

```python
model.save_pretrained_merged("merged_model", tokenizer, save_method="merged_16bit")
```

### 4. Convert to GGUF (needed for llama.cpp / the phone)

```bash
pip install -q gguf huggingface_hub
git clone https://github.com/ggml-org/llama.cpp && cd llama.cpp
pip install -e .

python convert_hf_to_gguf.py ../merged_model --outfile model.gguf --outtype f16
./llama-quantize model.gguf model-Q4_K_M.gguf Q4_K_M
```

Quant choice for phones: **Q4_K_M**. Q2_K is lossy garbage, Q8_0 wastes RAM
you don't have.

---

## Rung 4 — Abliteration (removing refusals)

Abliteration is a **weight edit**, not a fine-tune. A "refusal direction" is
computed from paired harmful/harmless prompts, then projected out of the
weights. No new training happens — capabilities stay essentially the same.

```python
from transformers import AutoModelForCausalLM
from rwkv... # or use the `abliterate` / `heretic` toolkits
```

In practice: use published abliterated builds rather than doing it yourself.

- `huihui-ai/*` — the most prolific publisher
- `mlabonne/*` — popularised the method
- `mradermacher/*-GGUF` — quantised GGUFs of the above

### Reading the numbers

An abliterated card usually reports:
- **Refusal rate** before → after (e.g. 64–99% → 0–6%)
- **Benign over-refusal** after (should stay low — a good ablation doesn't
  make the model refuse normal requests)
- **Capability delta** (MMLU etc.) — should be within ~1 point of base

If capability drops a lot, the ablation was too aggressive. Try another build.

### Legality and ethics

- Personal, local, research use: fine. It is a published open-weight model.
- Redistributing: follow the **base model's** licence (Llama Community
  License ≠ Apache 2.0).
- **Never deploy uncensored models to end users** — that's a different and
  far more serious thing than personal use.
- Treat all output as untrusted input.

---

## Running a LoRA adapter without merging

llama.cpp supports adapters at runtime, and **llama.rn exposes this**:

```typescript
await ctx.applyLoraAdapters([{ path: '/path/to/adapter.gguf', scaled: 1.0 }]);
// later
await ctx.removeLoraAdapters();
```

That means you can ship one base model + several small adapters and switch
"personalities" without re-downloading anything.

---

## Self-improvement loop (the honest version)

Models are frozen after training. "Learning from the internet" is a pipeline
you build, not a switch you flip:

```
browse → collect → YOU filter → fine-tune → swap → repeat
```

The filter step is not optional. Raw web data causes:
- **Poisoning** — bad pages teach bad facts
- **Catastrophic forgetting** — old skills degrade
- **Copyright problems** — you trained on someone else's work

Keep a human in the loop. That is the difference between "learning" and
"laundering".

---

## Checklist

- [ ] Rung 1 tried and genuinely insufficient?
- [ ] Dataset is 100–1000 high-quality examples in the target format?
- [ ] ~20% base-model data mixed in?
- [ ] LoRA r=16, lr=2e-4, 100–300 steps?
- [ ] Merged, converted to GGUF, quantized Q4_K_M?
- [ ] Tested on the actual target device?
- [ ] Licence of the base model checked before redistribution?
