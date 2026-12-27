# Testing

## Installed skills: replica-skill

Eleven Claude skills that clone any app: reverse-engineer it, rebuild it,
test it for bugs, then fix what its users hate. Free, MIT, no signup, no API
key, nothing to connect.

- Source: https://github.com/Jakeschincariol/replica-skill
- Installed from upstream commit `77c9436fb3d18c3d58169efb8caf4fe906b0dc51` (branch `main`)
- License: MIT. See `.claude/skills/LICENSE` (upstream license for the vendored pack).
- Author: Jake Schincariol, https://opusjake.ai

### Where it is installed

Project-local install, per the upstream README ("copy the same folders into
your repo's `.claude/skills/`"):

```
.claude/skills/
  replica-recon/        SKILL.md, recon-map.md, features.csv
  replica-architect/    SKILL.md, architecture.md
  replica-design/       SKILL.md, tokens.json, contrast.py
  replica-build/        SKILL.md
  replica-backend/      SKILL.md
  replica-test/         SKILL.md, test-plan.md, bug-report.md, e2e.example.spec.ts
  replica-diff/         SKILL.md, imgdiff.py, parity.py
  replica-entrepreneur/ SKILL.md, reviews.py, themes.json
  replica-brand/        SKILL.md, sweep.py
  replica-launch/       SKILL.md, listing.py, listing.example.json
  replica-deploy/       SKILL.md, preflight.md
  .claude-plugin/       plugin.json, marketplace.json (pack metadata)
  LICENSE
.agents/skills -> ../.claude/skills   (symlink, for agents that read .agents/skills/)
tests/                                upstream test suite, adapted (see Tests)
```

The canonical copy is `.claude/skills/`. `.agents/skills` is a symlink to it,
so agents that look in `.agents/skills/` find the same eleven skills. Edit
the `.claude/skills/` copy only - do not edit through both paths.

### The eleven skills

Run them in order. Each one reads what the last one wrote, in a `replica/`
folder in this project (created when a skill first runs).

```
recon -> architect -> design -> build -> backend -> test -> diff -> entrepreneur -> brand -> launch -> deploy
```

| command | what it does |
| --- | --- |
| `/replica-recon` | Reverse-engineers any app: screens, flows, components, data model. |
| `/replica-architect` | Plans the stack, database schema and API for your clone. |
| `/replica-design` | Rebuilds the design system: colours, type, spacing, components, as tokens. |
| `/replica-build` | Rebuilds the app screen by screen from the recon map. |
| `/replica-backend` | Auth, database, payments and integrations. |
| `/replica-test` | Clicks through every flow and tests it for bugs. |
| `/replica-diff` | Compares your clone against the original: parity score and what is missing. |
| `/replica-entrepreneur` | Reads what the app's users hate in real reviews and turns it into fixes and a positioning angle. |
| `/replica-brand` | Names and rebrands your version so it is yours. |
| `/replica-launch` | Landing page, pricing and App Store / Google Play listing. |
| `/replica-deploy` | Ships it live on your own domain. |

Each skill can also be run on its own. For example, `/replica-recon` with an
app URL is the usual starting point: "clone this app", "reverse engineer X",
or just paste the app's URL.

### How to use it here

In Claude Code, project-local skills in `.claude/skills/` are picked up from
this repo automatically - invoke them as `/replica-recon`, `/replica-build`,
etc. (No `/plugin` namespace prefix: that only applies to the plugin-market
install below.)

Alternatives from upstream, for other machines:

```
/plugin marketplace add Jakeschincariol/replica-skill
/plugin install replica-skill@replica-skill
```

Or global instead of project-local:

```bash
git clone https://github.com/Jakeschincariol/replica-skill.git
cp -r replica-skill/replica-* ~/.claude/skills/
```

### The Python tools

Six tools, all standard-library Python 3.8+, no pip install, no network.
Run them from the workspace root with their installed paths:

```bash
python3 .claude/skills/replica-diff/imgdiff.py original.png clone.png --out diff.png
python3 .claude/skills/replica-diff/parity.py replica/features.csv
python3 .claude/skills/replica-entrepreneur/reviews.py replica/reviews.csv
python3 .claude/skills/replica-design/contrast.py replica/design/tokens.json
python3 .claude/skills/replica-brand/sweep.py . --avoid "Original App"
python3 .claude/skills/replica-launch/listing.py replica/launch/listing.json
```

### Tests

```bash
python3 -m unittest discover -s tests -v
```

`tests/` is the upstream test suite for the six tools plus the skill-folder
checks, adapted only for this install location: `tests/_load.py` points ROOT
at `.claude/skills/` (upstream expects the skills at the repo root), and
`tests/test_repo.py` checks this workspace README instead of a skills-dir
README. The tool tests themselves are unchanged. All 57 tests pass against
the installed copy.

### Updating

Re-clone upstream and copy the folders over `.claude/skills/` again, keeping
the adaptations in `tests/`:

```bash
git clone https://github.com/Jakeschincariol/replica-skill.git /tmp/replica-skill
cp -r /tmp/replica-skill/replica-* .claude/skills/
cp /tmp/replica-skill/LICENSE .claude/skills/LICENSE
mkdir -p .claude/skills/.claude-plugin
cp /tmp/replica-skill/.claude-plugin/*.json .claude/skills/.claude-plugin/
python3 -m unittest discover -s tests -v
```

Then update the upstream commit recorded at the top of this file.

### Fine print

It rebuilds what an app does, never what it owns: features and flows,
clean-room style. Not its code, its logo, its copy or its content. It only
reads public pages, screenshots, store listings and your own account. It
always rebrands before launch, and `/replica-deploy` will not ship until the
rebrand sweep is clean. This is not legal advice - check trademarks and
terms before you sell anything. Full fine print: each `SKILL.md` under
`.claude/skills/`, and upstream at
https://github.com/Jakeschincariol/replica-skill
