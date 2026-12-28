# Executing Premium — design assets

The 14 PNGs in this folder came from the owner's Google Drive. They are the
**Executing Premium** design-review renders: the paywall screen, the "special
editions" carousel, the Appearance Studio thumbnails, the onboarding previews
and the status-bar / IME / three-button-nav annotations.

They are **not** Evorez Ai screens. They belong to a different Evorez Labs
product (Executing — score, hydration, morning reading), they carry that
product's logo, and they show a paid-tier price list in ₹.

## Why they are not in the APK

* They do not depict Evorez Ai. Shipping them inside the app, or as release
  assets next to `Evorez.Ai.apk`, would misdescribe what the user downloads.
* They are 2.8 MB of PNG — a ~10 % increase in the APK for images the app
  never renders.
* The APK is signed and released from `.github/workflows/release.yml`; adding
  unrelated binaries to the same artifact is not something to do quietly.

So they live in the repository, where they are versioned, reviewable and
re-usable — but they are not referenced by the Android build.

## Using them

If a future release should carry them as downloadable design references, the
clean way is to upload them to the GitHub release as separate assets next to
the APK (not inside it), and link them from the release notes. That has not
been done, because no release is authorized yet.

## The files

| File | What it shows |
| --- | --- |
| `01_premium_system_bar_before_after.png` | Status-bar overlap, contrast and safe-area padding — before / after |
| `02_premium_hero_and_sticky_cta.png` | Premium hero and the sticky "Continue with Yearly" CTA |
| `03_premium_edition_carousel_snapping.png` | The special-editions carousel and its snapping behaviour |
| `04_edition_preview_classic.png` | Edition preview — Classic |
| `05_edition_preview_vertex.png` | Edition preview — Vertex |
| `06_edition_preview_neon.png` | Edition preview — Neon |
| `07_edition_preview_lumina.png` | Edition preview — Lumina |
| `08_edition_preview_mochi.png` | Edition preview — Mochi |
| `09_edition_preview_aura.png` | Edition preview — Aura |
| `10_fullscreen_interactive_preview.png` | Full-screen interactive edition preview |
| `11_appearance_studio_authentic_thumbnails.png` | Appearance Studio with authentic per-edition thumbnails |
| `12_onboarding_authentic_previews_and_bars.png` | Onboarding with authentic previews and bars |
| `13_three_button_nav_and_landscape_cutout.png` | Three-button navigation and the landscape cutout |
| `14_ime_keyboard_and_light_dark_preview_modes.png` | IME/keyboard handling and light/dark preview modes |

Source: the owner's Google Drive (`Executing` design folder), retrieved
2026-12-27.
