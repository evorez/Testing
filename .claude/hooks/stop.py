#!/usr/bin/env python3
"""Stop hook: guard against unfinished claims without looping.

If stop_hook_active is already true, always allow the stop (this is what
prevents infinite continuation loops). Otherwise, if the working tree has
uncommitted changes, block once with a short verification reminder. A
clean tree always stops silently. Standard library only.
"""
import json
import os
import subprocess
import sys


def project_root(payload):
    candidates = [
        payload.get("cwd"),
        os.environ.get("CLAUDE_PROJECT_DIR"),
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

    if payload.get("stop_hook_active"):
        print("{}")
        return 0

    try:
        result = subprocess.run(
            ["git", "-C", project_root(payload), "status", "--porcelain"],
            capture_output=True, text=True, timeout=5,
        )
        dirty = bool(result.returncode == 0 and result.stdout.strip())
    except Exception:
        dirty = False

    if dirty:
        print(json.dumps({
            "decision": "block",
            "reason": (
                "Uncommitted changes are present. Before finishing: review "
                "the full diff, run the relevant verification gates, update "
                "IMPLEMENTATION_STATUS.md / SESSION_HANDOFF.md if the state "
                "moved, and commit work that is meant to ship. Do not claim "
                "verified completion without evidence."
            ),
        }))
    else:
        print("{}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
