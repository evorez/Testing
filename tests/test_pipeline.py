#!/usr/bin/env python3
"""Tests for the permanent engineering system itself.

Covers scripts/verify_pipeline.py behaviour and the four Claude hooks in
.claude/hooks/ (invoked directly with JSON payloads, the same contract
Claude Code uses). Run with: python3 -m unittest discover -s tests -v
"""

import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_validator():
    path = os.path.join(REPO_ROOT, "scripts", "verify_pipeline.py")
    spec = importlib.util.spec_from_file_location("verify_pipeline", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


VP = load_validator()


class RequirementIdTests(unittest.TestCase):
    """Duplicate EV-REQ definitions are errors; references are not."""

    def _check(self, spec_text):
        with tempfile.TemporaryDirectory() as tmp:
            with open(os.path.join(tmp, "MASTER_SPEC.md"), "w") as fh:
                fh.write(spec_text)
            return VP.check_requirement_ids(tmp)

    def test_table_rows_and_headings_are_definitions(self):
        errors = self._check(
            "| EV-REQ-019 | a | P1 | x |\n"
            "### EV-REQ-004 — old requirement\n"
            "Prose may mention EV-REQ-019 and EV-REQ-004 freely.\n"
        )
        # EVs mentioned in prose after their definitions are fine; the
        # two definitions above are unique, so no errors.
        self.assertEqual(errors, [])

    def test_duplicate_table_rows_are_flagged(self):
        errors = self._check(
            "| EV-REQ-019 | a | P1 | x |\n"
            "| EV-REQ-019 | again | P1 | y |\n"
        )
        self.assertTrue(any("EV-REQ-019" in e for e in errors), errors)

    def test_duplicate_headings_are_flagged(self):
        errors = self._check(
            "### EV-REQ-004 — one\n### EV-REQ-004 — two\n"
        )
        self.assertTrue(any("EV-REQ-004" in e for e in errors), errors)


def run_hook(name, payload):
    hook_path = os.path.join(REPO_ROOT, ".claude", "hooks", name)
    proc = subprocess.run(
        [sys.executable, hook_path],
        input=json.dumps(payload),
        capture_output=True, text=True, timeout=30,
    )
    assert proc.returncode == 0, (name, proc.stdout, proc.stderr)
    return json.loads(proc.stdout)


class ValidatorTests(unittest.TestCase):
    def test_repository_passes_validation(self):
        errors, _warnings = VP.validate(REPO_ROOT)
        self.assertEqual([], errors)

    def test_empty_directory_fails_loudly(self):
        with tempfile.TemporaryDirectory() as tmp:
            errors, _warnings = VP.validate(tmp)
        self.assertTrue(errors)
        self.assertTrue(any("CLAUDE.md" in e for e in errors))

    def test_skill_missing_sections_is_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            skill_dir = os.path.join(tmp, "demo-skill")
            os.makedirs(skill_dir)
            path = os.path.join(skill_dir, "SKILL.md")
            with open(path, "w", encoding="utf-8") as fh:
                fh.write("---\nname: demo-skill\ndescription: %s\n---\n\n# Demo\n\nshort\n"
                         % ("x" * 60))
            errors = VP.check_skill_file(path, expected_name="demo-skill")
        self.assertTrue(any("Purpose" in e for e in errors))
        self.assertTrue(any("too short" in e for e in errors))

    def test_duplicate_skill_bodies_are_reported(self):
        body = "---\nname: %s\ndescription: %s\n---\n\n# T\n\nshared body text\n"
        with tempfile.TemporaryDirectory() as tmp:
            paths = []
            for name in ("skill-one", "skill-two"):
                skill_dir = os.path.join(tmp, name)
                os.makedirs(skill_dir)
                path = os.path.join(skill_dir, "SKILL.md")
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write(body % (name, "d" * 50))
                paths.append(path)
            errors = VP.find_duplicate_skills(paths)
        self.assertTrue(errors)
        self.assertIn("duplicate", errors[0])

    def test_expected_skill_count_is_45(self):
        self.assertEqual(45, len(VP.EXPECTED_SKILLS))
        self.assertEqual(45, len(set(VP.EXPECTED_SKILLS)))


class HookTests(unittest.TestCase):
    def test_user_prompt_submit_injects_pipeline_reminder(self):
        out = run_hook("user_prompt_submit.py", {"prompt": "Hi"})
        ctx = out["hookSpecificOutput"]["additionalContext"]
        self.assertIn("EXECUTION_PIPELINE.md", ctx)
        self.assertIn("classify", ctx.lower())

    def test_session_start_includes_handoff(self):
        out = run_hook("session_start.py", {"cwd": REPO_ROOT, "source": "startup"})
        ctx = out["hookSpecificOutput"]["additionalContext"]
        self.assertIn("SESSION_HANDOFF", ctx)

    def test_post_tool_use_allows_valid_python(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "ok.py")
            with open(path, "w", encoding="utf-8") as fh:
                fh.write("x = 1\n")
            out = run_hook("post_tool_use.py", {"tool_input": {"file_path": path}})
        self.assertEqual({}, out)

    def test_post_tool_use_blocks_broken_python(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "broken.py")
            with open(path, "w", encoding="utf-8") as fh:
                fh.write("def broken(:\n")
            out = run_hook("post_tool_use.py", {"tool_input": {"file_path": path}})
        self.assertEqual("block", out.get("decision"))
        self.assertIn("syntax", out["reason"].lower())

    def test_stop_never_loops_when_already_active(self):
        out = run_hook("stop.py", {"cwd": REPO_ROOT, "stop_hook_active": True})
        self.assertEqual({}, out)

    def test_stop_allows_clean_tree(self):
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(["git", "init", "-q"], cwd=tmp, check=True)
            subprocess.run(["git", "config", "user.email", "t@example.com"], cwd=tmp, check=True)
            subprocess.run(["git", "config", "user.name", "T"], cwd=tmp, check=True)
            with open(os.path.join(tmp, "a.txt"), "w", encoding="utf-8") as fh:
                fh.write("clean\n")
            subprocess.run(["git", "add", "."], cwd=tmp, check=True)
            subprocess.run(["git", "commit", "-q", "-m", "clean"], cwd=tmp, check=True)
            out = run_hook("stop.py", {"cwd": tmp, "stop_hook_active": False})
        self.assertEqual({}, out)


if __name__ == "__main__":
    unittest.main()
