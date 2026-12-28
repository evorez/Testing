# Skills

Design guidance vendored into this repository, so that any agent (or human)
working on Evorez Ai can consult the same references without a network
round-trip.

| Skill | Source | Version |
|---|---|---|
| `ui-ux-pro-max/` | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | `main` @ 2026-12-27 |
| `apple-design/` | [dickwu/apple-design-skill](https://github.com/dickwu/apple-design-skill) | `main` @ 2026-12-27 |

Both are MIT-licensed design-reference skills. They are vendored verbatim so
that the UI work is reproducible; upstream attribution lives in each skill's
own `SKILL.md` and `LICENSE`/metadata.

## Using ui-ux-pro-max

```bash
cd skills/ui-ux-pro-max
python3 scripts/search.py "ai chat assistant on-device mobile" --design-system -p "Evorez Ai"
python3 scripts/search.py "chat composer send button loading" --domain ux
python3 scripts/search.py "list rendering performance" --stack react-native
```

The search tool needs Python 3 and no other dependencies.

## Using apple-design

`skills/apple-design/SKILL.md` is the entry point. `references/` holds the
cross-platform adaptation notes, the design principles, the token reference and
the HIG pages for the components this app uses (buttons, search fields).
