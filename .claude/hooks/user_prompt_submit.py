#!/usr/bin/env python3
"""UserPromptSubmit hook: inject the mandatory pipeline reminder.

Fires on every prompt, including short ones ('Hi', 'Continue', 'Fix it').
The reminder itself tells the agent to keep handling lightweight for casual
or question-only requests. Standard library only; cannot block a prompt.
"""
import json
import sys


REMINDER = (
    "Mandatory Evorez Ai pipeline entry: check EXECUTION_PIPELINE.md and the "
    "applicable project instructions, classify this request (A casual, "
    "B question/explanation, C research, D bug fix, E feature, F UI/UX, "
    "G performance, H security/privacy, I build/release, J continue), check "
    "IMPLEMENTATION_STATUS.md and SESSION_HANDOFF.md, inspect relevant code, "
    "and load only the relevant skills from SKILLS_REGISTRY.md. Keep Type A "
    "lightweight and silent; Type B answers without modifying code. Do not "
    "narrate the pipeline back unless asked."
)


def main():
    try:
        sys.stdin.read()
    except Exception:
        pass
    print(json.dumps({
        "hookSpecificOutput": {
            "hookEventName": "UserPromptSubmit",
            "additionalContext": REMINDER,
        }
    }))
    return 0


if __name__ == "__main__":
    sys.exit(main())
