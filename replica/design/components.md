# Components - index.html particle showcase

Measured from the shipped page for the score audit (replica-design skill).
Tokens live in `tokens.json` / `tokens.css`; contrast is checked with
`python3 .claude/skills/replica-design/contrast.py replica/design/tokens.json`
(all 10 pairs AAA or PASS, 0 AA failures after the faint fix: #7c8ab3 -> #93a7d4).

```
Header (sticky glass pill)
  variants  brand link, section nav, pause-particles button
  states    default, hover, focus-visible (3px cyan outline), pressed (aria-pressed)
  tokens    bg surface/blur, text, radius pill, font sm/600
  a11y      real <a>/<button>, skip link first in DOM, nav scrolls horizontally on mobile (never hidden)

Button (.btn / .btn-primary / .btn-ghost / .btn-small)
  variants  primary (cyan->violet->pink gradient), ghost, small
  states    default, hover (lift), active (press), focus-visible, disabled (reduced-motion pause)
  tokens    text on-accent on primary, text on ghost, radius pill
  a11y      real <button>/<a>, aria-pressed on the particle toggle

Card (skill cards, install cards, level cards)
  variants  default, featured (success border = "you are here")
  states    default, hover (lift + accent top rule)
  tokens    bg surface, border, radius lg
  a11y      static content, no interaction needed; headings h3 under section h2

Codeblock (tools, install)
  variants  with copy button in the bar
  states    default, copied (label switches to "Copied!" + aria-live status)
  tokens    bg darker than bg role, mono font, radius 16px
  a11y      pre overflow-x auto, copy feedback announced via #copyStatus live region

Particle canvas (fixed background)
  states    running, paused (button), reduced-motion (single static frame, then still)
  tokens    accent/violet/danger/success particle colours, prerendered glow sprites
  a11y      aria-hidden decorative, pointer interaction is an enhancement only

Reveal sections
  states    hidden pre-observer, in (visible), always visible with no JS (<noscript>)
  a11y      content never depends on JS to exist

Table (skill locations)
  states    default; wrapped in .table-wrap with overflow-x auto under 560px
  a11y      real th scope headers via thead, aria-label on the table
```
