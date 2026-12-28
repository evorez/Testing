#!/usr/bin/env python3
"""SessionStart hook: restore essential Evorez Ai project context.

Reads SESSION_HANDOFF.md (when present) from the project root and injects a
bounded excerpt as additional context. Never blocks session start: any
failure degrades to a static reminder. Standard library only.
"""
import json
import os
import sys


def project_root(payload):
    candidates = [
        os.environ.get("CLAUDE_PROJECT_DIR"),
        payload.get("cwd"),
        os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    ]
    for cand in candidates:
        if cand and os.path.isdir(cand):
            return cand
    return candidates[-1]


def main():
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
    except Exception:
        payload = {}

    reminder = (
        "Evorez Ai permanent pipeline: before substantial work read CLAUDE.md, "
        "EXECUTION_PIPELINE.md, SESSION_HANDOFF.md and IMPLEMENTATION_STATUS.md. "
        "Classify the request (A-J), load only relevant skills from SKILLS_REGISTRY.md, "
        "and verify against actual repository state after compaction or restart. "
        "Question-only requests never modify code."
    )

    try:
        root = project_root(payload)
        handoff_path = os.path.join(root, "SESSION_HANDOFF.md")
        if os.path.isfile(handoff_path):
            with open(handoff_path, encoding="utf-8") as fh:
                excerpt = fh.read(2400).strip()
            if excerpt:
                reminder += "\n\nCurrent handoff excerpt:\n" + excerpt
    except Exception:
        pass

    print(json.dumps({
        "hookSpecificOutput": {
            "hookEventName": "SessionStart",
            "additionalContext": reminder,
        }
    }))
    return 0


if __name__ == "__main__":
    sys.exit(main())
