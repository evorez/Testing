#!/usr/bin/env python3
"""Structural validation for the Evorez Ai permanent engineering system.

Checks (stdlib only, deterministic):
  * required project files exist and are non-empty
  * all 45 project skills exist with valid frontmatter, unique names,
    required sections, no placeholder markers and no duplicate bodies
  * SKILLS_REGISTRY.md lists every skill
  * requirement IDs in MASTER_SPEC.md are unique
  * .claude/settings.json is valid JSON, registers the four hooks, points
    at hook scripts that exist, and contains no permission bypasses
  * referenced repo scripts and CI validation exist
  * backticked evidence paths in TEST_REPORT.md resolve to real files

This validates structure and references only. It is never proof that the
application itself runs; that evidence lives in TEST_REPORT.md.

Usage: python3 scripts/verify_pipeline.py [--root PATH] [--quiet]
Exit code 0 means no errors (warnings allowed), 1 means errors found.
"""

import argparse
import hashlib
import json
import os
import re
import sys

EXPECTED_SKILLS = [
    "request-analyzer", "deep-research", "architecture-review",
    "implementation-planner", "dependency-analyzer", "impact-analysis",
    "root-cause-analysis", "self-review",
    "android-expert", "kotlin-expert", "jetpack-compose",
    "android-lifecycle", "room-database", "gradle-build",
    "android-ndk", "cpp-jni",
    "llama-cpp-expert", "gguf-management", "local-inference",
    "cloud-api-integration", "ai-agent-engine", "rag-memory",
    "prompt-engineering", "model-benchmarking", "multimodal-ai",
    "premium-ui-design", "design-system", "motion-physics",
    "compose-performance", "accessibility-audit", "visual-regression",
    "interaction-design",
    "cpu-optimization", "memory-optimization", "thermal-management",
    "battery-optimization", "security-audit", "privacy-audit",
    "secure-storage",
    "automated-testing", "regression-testing", "code-review",
    "build-verification", "release-management", "documentation-sync",
]

REQUIRED_FILES = [
    "CLAUDE.md", "AGENTS.md", "EXECUTION_PIPELINE.md", "SKILLS_REGISTRY.md",
    "MASTER_SPEC.md", "ROADMAP.md", "IMPLEMENTATION_STATUS.md",
    "ARCHITECTURE.md", "TEST_REPORT.md", "KNOWN_ISSUES.md",
    "DECISIONS.md", "CHANGELOG.md", "SESSION_HANDOFF.md",
    ".claude/settings.json",
    ".claude/hooks/session_start.py", ".claude/hooks/user_prompt_submit.py",
    ".claude/hooks/post_tool_use.py", ".claude/hooks/stop.py",
    "scripts/verify_pipeline.py", "tests/test_pipeline.py",
    ".github/workflows/pipeline.yml",
]

REQUIRED_SECTIONS = [
    "## Purpose", "## When to use", "## When to skip",
    "## Required inputs", "## Relevant source files",
    "## Step-by-step workflow", "## Engineering best practices",
    "## Common failure patterns", "## Project-specific considerations",
    "## Verification checklist", "## Expected evidence",
    "## Completion criteria", "## Failure recovery procedure",
]

PLACEHOLDER_MARKERS = ["lorem ipsum", "coming soon", "placeholder text", "tbd", "todo:"]

REFERENCED_SCRIPTS = [
    "scripts/verify_pipeline.py",
    "preview/scripts/check.mjs",
    "skills/ui-ux-pro-max/scripts/search.py",
    "app/scripts/verify-native-artifacts.js",
    "app/scripts/apk-size-report.js",
    "scripts/fetch-tools.sh",
]

HOOK_EVENTS = ["SessionStart", "UserPromptSubmit", "PostToolUse", "Stop"]

EVIDENCE_EXTENSIONS = (".md", ".py", ".json", ".yml", ".yaml", ".js",
                       ".mjs", ".ts", ".tsx", ".gradle", ".properties", ".sh")


def _read(root, rel):
    with open(os.path.join(root, rel), encoding="utf-8") as fh:
        return fh.read()


def check_root_files(root):
    errors = []
    for rel in REQUIRED_FILES:
        path = os.path.join(root, rel)
        if not os.path.isfile(path):
            errors.append("missing required file: %s" % rel)
        elif os.path.getsize(path) == 0:
            errors.append("empty required file: %s" % rel)
    return errors


def parse_frontmatter(text):
    """Return (frontmatter_dict, body) or (None, text) when absent/invalid."""
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return None, text
    end = None
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            end = i
            break
    if end is None:
        return None, text
    meta = {}
    for line in lines[1:end]:
        if ":" in line:
            key, value = line.split(":", 1)
            meta[key.strip()] = value.strip().strip('"').strip("'")
    return meta, "\n".join(lines[end + 1:])


def check_skill_file(path, expected_name=None):
    errors = []
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    rel = os.path.basename(os.path.dirname(path)) + "/SKILL.md"
    if len(text.encode("utf-8")) < 1800:
        errors.append("%s: skill document too short to be meaningful" % rel)
    meta, _body = parse_frontmatter(text)
    if meta is None:
        errors.append("%s: missing or invalid YAML frontmatter" % rel)
        return errors
    name = meta.get("name", "")
    if expected_name and name != expected_name:
        errors.append("%s: frontmatter name %r != directory %r" % (rel, name, expected_name))
    if not name:
        errors.append("%s: frontmatter has no name" % rel)
    description = meta.get("description", "")
    if len(description) < 40:
        errors.append("%s: frontmatter description too short to trigger reliably" % rel)
    for section in REQUIRED_SECTIONS:
        if section not in text:
            errors.append("%s: missing required section %r" % (rel, section))
    lowered = text.lower()
    for marker in PLACEHOLDER_MARKERS:
        if marker in lowered:
            errors.append("%s: contains placeholder marker %r" % (rel, marker))
    return errors


def _body_hash(text):
    _meta, body = parse_frontmatter(text)
    lines = [ln.strip() for ln in body.splitlines()
             if ln.strip() and not ln.startswith("# ")]
    return hashlib.sha256("\n".join(lines).encode("utf-8")).hexdigest()


def find_duplicate_skills(paths):
    errors = []
    seen = {}
    for path in paths:
        with open(path, encoding="utf-8") as fh:
            digest = _body_hash(fh.read())
        if digest in seen:
            errors.append("duplicate skill body: %s and %s" % (seen[digest], path))
        seen[digest] = path
    return errors


def check_skills(root):
    errors, warnings = [], []
    base = os.path.join(root, ".claude", "skills")
    found = {}
    if os.path.isdir(base):
        for entry in sorted(os.listdir(base)):
            skill_md = os.path.join(base, entry, "SKILL.md")
            if os.path.isfile(skill_md):
                found[entry] = skill_md
    for name in EXPECTED_SKILLS:
        if name not in found:
            errors.append("missing skill: %s" % name)
    for name in found:
        if name not in EXPECTED_SKILLS:
            warnings.append("extra skill not in expected list: %s" % name)
    paths = [found[name] for name in sorted(found)]
    for name in sorted(found):
        errors.extend(check_skill_file(found[name], expected_name=name))
    errors.extend(find_duplicate_skills(paths))
    return errors, warnings, found


def check_registry(root, found_skills):
    errors = []
    path = os.path.join(root, "SKILLS_REGISTRY.md")
    if not os.path.isfile(path):
        return ["missing required file: SKILLS_REGISTRY.md"]
    text = _read(root, "SKILLS_REGISTRY.md")
    names = set(re.findall(r"`([a-z0-9][a-z0-9-]*)`", text))
    for name in EXPECTED_SKILLS:
        if name not in names:
            errors.append("SKILLS_REGISTRY.md does not list skill: %s" % name)
    for name in ("ui-ux-pro-max", "apple-design", "phone-llm"):
        if name not in names:
            errors.append("SKILLS_REGISTRY.md does not list vendored skill: %s" % name)
    for name in found_skills:
        if name not in EXPECTED_SKILLS:
            errors.append("registry/skill mismatch, unlisted skill directory: %s" % name)
    return errors


def check_requirement_ids(root):
    path = os.path.join(root, "MASTER_SPEC.md")
    if not os.path.isfile(path):
        return ["missing required file: MASTER_SPEC.md"]
    # A definition is a table row ("| EV-REQ-019 | ...") or a heading
    # ("### EV-REQ-004 — ..."). Plain mentions elsewhere (audit
    # cross-references, evidence notes) are references, not duplicate
    # definitions, and must not trip this check.
    ids = re.findall(
        r"(?m)^(?:\|\s*|#{1,6}\s+)(EV-REQ-\d{3})\b",
        _read(root, "MASTER_SPEC.md"),
    )
    errors = []
    seen = set()
    for rid in ids:
        if rid in seen:
            errors.append("duplicate requirement id in MASTER_SPEC.md: %s" % rid)
        seen.add(rid)
    if not ids:
        errors.append("MASTER_SPEC.md defines no EV-REQ requirement ids")
    return errors


def _walk(obj):
    if isinstance(obj, dict):
        for key, value in obj.items():
            yield key, value
            yield from _walk(value)
    elif isinstance(obj, list):
        for item in obj:
            yield from _walk(item)


def check_settings(root):
    errors = []
    path = os.path.join(root, ".claude", "settings.json")
    if not os.path.isfile(path):
        return ["missing required file: .claude/settings.json"]
    try:
        with open(path, encoding="utf-8") as fh:
            settings = json.load(fh)
    except Exception as exc:
        return [".claude/settings.json is not valid JSON: %s" % exc]

    hooks = settings.get("hooks") or {}
    for event in HOOK_EVENTS:
        if event not in hooks:
            errors.append(".claude/settings.json registers no %s hook" % event)

    commands = []
    for _key, value in _walk(hooks):
        if isinstance(value, str) and ".claude/hooks/" in value:
            commands.append(value)
    for command in commands:
        for script in re.findall(r"\.claude/hooks/([A-Za-z0-9_]+\.py)", command):
            script_path = os.path.join(root, ".claude", "hooks", script)
            if not os.path.isfile(script_path):
                errors.append("hook script referenced but missing: .claude/hooks/%s" % script)
            elif not os.access(script_path, os.X_OK):
                errors.append("hook script is not executable: .claude/hooks/%s" % script)
    if not commands:
        errors.append(".claude/settings.json references no hook scripts")

    for key, value in _walk(settings):
        lowered_key = str(key).lower()
        if "bypass" in lowered_key or "dangerously" in lowered_key:
            errors.append("settings contain a permission-bypass key: %s" % key)
        if isinstance(value, str) and ("--dangerously-skip-permissions" in value
                                       or "bypassPermissions" in value):
            errors.append("settings contain a permission-bypass command")
    return errors


def check_referenced_scripts(root):
    errors = []
    for rel in REFERENCED_SCRIPTS:
        if not os.path.isfile(os.path.join(root, rel)):
            errors.append("referenced script missing: %s" % rel)
    return errors


def check_ci(root):
    errors = []
    path = os.path.join(root, ".github", "workflows", "pipeline.yml")
    if not os.path.isfile(path):
        return ["missing CI validation workflow: .github/workflows/pipeline.yml"]
    text = _read(root, ".github/workflows/pipeline.yml")
    if "verify_pipeline.py" not in text:
        errors.append("pipeline CI does not run scripts/verify_pipeline.py")
    if "test_pipeline" not in text and "unittest discover" not in text:
        errors.append("pipeline CI does not run tests/test_pipeline.py")
    return errors


def check_evidence_paths(root):
    """Backticked file paths in TEST_REPORT.md must resolve.

    Spans containing spaces (commands), glob or angle-bracket characters,
    or URLs are skipped by design.
    """
    errors = []
    path = os.path.join(root, "TEST_REPORT.md")
    if not os.path.isfile(path):
        return ["missing required file: TEST_REPORT.md"]
    for span in re.findall(r"`([^`]+)`", _read(root, "TEST_REPORT.md")):
        candidate = span.strip()
        if " " in candidate or "://" in candidate:
            continue
        if any(ch in candidate for ch in "*<> {}"):
            continue
        if "/" not in candidate:
            continue
        if not candidate.lower().endswith(EVIDENCE_EXTENSIONS):
            continue
        if not os.path.exists(os.path.join(root, candidate)):
            errors.append("TEST_REPORT.md evidence path does not resolve: %s" % candidate)
    return errors


def validate(root):
    errors = []
    warnings = []
    errors.extend(check_root_files(root))
    skill_errors, skill_warnings, found = check_skills(root)
    errors.extend(skill_errors)
    warnings.extend(skill_warnings)
    errors.extend(check_registry(root, found))
    errors.extend(check_requirement_ids(root))
    errors.extend(check_settings(root))
    errors.extend(check_referenced_scripts(root))
    errors.extend(check_ci(root))
    errors.extend(check_evidence_paths(root))
    return errors, warnings


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default=None,
                        help="repository root (default: parent of scripts/)")
    parser.add_argument("--quiet", action="store_true",
                        help="only print the final verdict")
    args = parser.parse_args(argv)
    root = args.root or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    errors, warnings = validate(root)
    if not args.quiet:
        for warning in warnings:
            print("WARN  %s" % warning)
        for error in errors:
            print("ERROR %s" % error)
    if errors:
        print("FAIL: %d error(s), %d warning(s) — pipeline structure is NOT valid" % (len(errors), len(warnings)))
        return 1
    print("PASS: permanent engineering system structure is valid (%d skills, %d warning(s))" % (len(EXPECTED_SKILLS), len(warnings)))
    print("Note: structural validation only — application runtime evidence lives in TEST_REPORT.md.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
