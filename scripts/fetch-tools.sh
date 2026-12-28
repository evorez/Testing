#!/usr/bin/env bash
#
# Fetches the reference implementations this project is built against.
# They're not committed (they're large); run this once after cloning.
#
#   ./scripts/fetch-tools.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLS="$ROOT/tools"

mkdir -p "$TOOLS"

clone() {
  local url="$1" dir="$2" depth="${3:-1}"
  if [ -d "$TOOLS/$dir/.git" ]; then
    echo "✓ $dir already present"
    return
  fi
  echo "→ cloning $url"
  git clone --depth "$depth" "$url" "$TOOLS/$dir"
}

# A production React Native app that runs GGUF models fully on-device.
# Reference for: model manager, RAM rules, agent tool-calling loop.
clone https://github.com/a-ghorbani/pocketpal-ai.git pocketpal-ai

# The inference engine itself + Android/Termux build scripts.
clone https://github.com/ggml-org/llama.cpp.git llama.cpp

# The React Native bridge (JSI bindings over llama.cpp).
clone https://github.com/mybigday/llama.rn.git llama.rn

echo ""
echo "Done. Reference sources are in ./tools (gitignored)."
echo "The llama.rn crash-fix patch applied by this project came from"
echo "tools/pocketpal-ai/patches/llama.rn+0.13.0-rc.11.patch"
