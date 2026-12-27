"""Load a script from a skill folder (the folder names have hyphens).

Adapted for the project-local install in this workspace: upstream keeps the
skills at the repo root, here they live in ``.claude/skills/``, so ROOT (the
skills directory) is that folder, not the workspace root.
"""

import importlib.util
import os

WORKSPACE_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(WORKSPACE_ROOT, ".claude", "skills")


def load(folder, name):
    path = os.path.join(ROOT, folder, name + ".py")
    spec = importlib.util.spec_from_file_location("replica_" + name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod
