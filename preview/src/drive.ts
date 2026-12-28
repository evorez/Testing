/**
 * The owner's Google Drive assets.
 *
 * These are the *Executing Premium* design renders — the paywall screen,
 * the special-editions carousel, the Appearance Studio thumbnails, the
 * onboarding previews and the system-bar / IME / three-button-nav
 * annotations. They are not Evorez Ai screens.
 *
 * The images live in design/executing-premium/ and are imported from there
 * so the preview shows the real files, not copies.
 */
import img01 from '../../design/executing-premium/01_premium_system_bar_before_after.png';
import img02 from '../../design/executing-premium/02_premium_hero_and_sticky_cta.png';
import img03 from '../../design/executing-premium/03_premium_edition_carousel_snapping.png';
import img04 from '../../design/executing-premium/04_edition_preview_classic.png';
import img05 from '../../design/executing-premium/05_edition_preview_vertex.png';
import img06 from '../../design/executing-premium/06_edition_preview_neon.png';
import img07 from '../../design/executing-premium/07_edition_preview_lumina.png';
import img08 from '../../design/executing-premium/08_edition_preview_mochi.png';
import img09 from '../../design/executing-premium/09_edition_preview_aura.png';
import img10 from '../../design/executing-premium/10_fullscreen_interactive_preview.png';
import img11 from '../../design/executing-premium/11_appearance_studio_authentic_thumbnails.png';
import img12 from '../../design/executing-premium/12_onboarding_authentic_previews_and_bars.png';
import img13 from '../../design/executing-premium/13_three_button_nav_and_landscape_cutout.png';
import img14 from '../../design/executing-premium/14_ime_keyboard_and_light_dark_preview_modes.png';

export type DriveAsset = {
  file: string;
  title: string;
  note: string;
  src: string;
};

export const DRIVE_ASSETS: DriveAsset[] = [
  {
    file: '01_premium_system_bar_before_after.png',
    title: 'Status bar, contrast and safe-area padding',
    note: 'Before / after — the header was clipped under the status bar.',
    src: img01,
  },
  {
    file: '02_premium_hero_and_sticky_cta.png',
    title: 'Premium hero and the sticky CTA',
    note: 'Monthly ₹99 · Quarterly ₹249 · Yearly ₹799, with the sticky button.',
    src: img02,
  },
  {
    file: '03_premium_edition_carousel_snapping.png',
    title: 'Special-edition carousel',
    note: 'How the carousel snaps between the editions.',
    src: img03,
  },
  {
    file: '04_edition_preview_classic.png',
    title: 'Edition preview — Classic',
    note: 'The original look.',
    src: img04,
  },
  {
    file: '05_edition_preview_vertex.png',
    title: 'Edition preview — Vertex',
    note: 'Green accent edition.',
    src: img05,
  },
  {
    file: '06_edition_preview_neon.png',
    title: 'Edition preview — Neon',
    note: 'Cyan accent edition.',
    src: img06,
  },
  {
    file: '07_edition_preview_lumina.png',
    title: 'Edition preview — Lumina',
    note: 'Violet accent edition.',
    src: img07,
  },
  {
    file: '08_edition_preview_mochi.png',
    title: 'Edition preview — Mochi',
    note: 'Lavender accent edition.',
    src: img08,
  },
  {
    file: '09_edition_preview_aura.png',
    title: 'Edition preview — Aura',
    note: 'Light theme edition.',
    src: img09,
  },
  {
    file: '10_fullscreen_interactive_preview.png',
    title: 'Full-screen interactive preview',
    note: 'The edition preview as a full screen.',
    src: img10,
  },
  {
    file: '11_appearance_studio_authentic_thumbnails.png',
    title: 'Appearance Studio',
    note: 'Authentic per-edition thumbnails, with the active one marked.',
    src: img11,
  },
  {
    file: '12_onboarding_authentic_previews_and_bars.png',
    title: 'Onboarding',
    note: 'Authentic previews and the system bars.',
    src: img12,
  },
  {
    file: '13_three_button_nav_and_landscape_cutout.png',
    title: 'Three-button navigation',
    note: 'The landscape cutout, where the gesture pill would be wrong.',
    src: img13,
  },
  {
    file: '14_ime_keyboard_and_light_dark_preview_modes.png',
    title: 'IME and the light/dark preview modes',
    note: 'Keyboard handling and both preview modes.',
    src: img14,
  },
];
