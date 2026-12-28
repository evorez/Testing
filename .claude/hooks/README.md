# .claude/hooks — Evorez Ai permanent engineering system hooks

Project-scoped Claude Code hooks, registered in `.claude/settings.json`.
They are lightweight, deterministic, portable (Python 3 standard library
only) and independently testable by piping a JSON payload on stdin.

| Event | Script | Behaviour |
|---|---|---|
| SessionStart | `session_start.py` | Injects pipeline context plus an excerpt of `SESSION_HANDOFF.md`. Never blocks. |
| UserPromptSubmit | `user_prompt_submit.py` | Injects the mandatory-entry reminder (classify A–J, check status, load only relevant skills). Cannot block a prompt. |
| PostToolUse | `post_tool_use.py` | Syntax-checks edited Python files in memory; blocks with the error on failure. Everything else passes silently. |
| Stop | `stop.py` | If `stop_hook_active` is already true, always allows stopping (no infinite loops). Otherwise blocks once when the tree is dirty, reminding about diff review, verification gates and committing shipped work. |

No hook grants permissions, skips permission prompts, or disables any
security control. Settings contain no allow-list beyond the hook commands.

## Manual verification

Run from the repository root:

```bash
echo '{"prompt":"Hi"}' | python3 .claude/hooks/user_prompt_submit.py
echo '{"source":"startup"}' | python3 .claude/hooks/session_start.py
echo '{"tool_input":{"file_path":"scripts/verify_pipeline.py"}}' | python3 .claude/hooks/post_tool_use.py
echo '{"stop_hook_active":true}' | python3 .claude/hooks/stop.py
python3 -m unittest discover -s tests -v
```

## Fallback when Claude Code is unavailable

Hooks only fire inside a Claude Code session. In any other environment
(for example the Arena sandbox, where the Claude CLI is not installed),
the same rules apply by instruction: `CLAUDE.md`, `AGENTS.md` and
`EXECUTION_PIPELINE.md` carry the mandatory entry checks, and
`python3 scripts/verify_pipeline.py` plus `python3 -m unittest discover -s tests`
reproduce the automated part. Live Claude Code integration is therefore
marked as implemented-but-pending-verification in `IMPLEMENTATION_STATUS.md`
until someone runs a real Claude Code session in this repository.
