#!/usr/bin/env python3
"""PostToolUse hook: lightweight validation after file edits.

Currently: if the edited file is Python, syntax-check it in memory (no
pycache writes). A syntax error is reported with decision=block so the
agent fixes it immediately instead of discovering it later. All other
edits pass silently. Standard library only.
"""
import json
import os
import sys


def edited_file_path(payload):
    tool_input = payload.get("tool_input") or {}
    for key in ("file_path", "path", "notebook_path"):
        value = tool_input.get(key)
        if isinstance(value, str) and value:
            return value
    return None


def main():
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
    except Exception:
        payload = {}

    path = edited_file_path(payload)
    if path and path.endswith(".py") and os.path.isfile(path):
        try:
            with open(path, encoding="utf-8") as fh:
                source = fh.read()
            compile(source, path, "exec")
        except SyntaxError as exc:
            print(json.dumps({
                "decision": "block",
                "reason": "Python syntax error in %s: %s" % (path, exc),
            }))
            return 0

    print("{}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
