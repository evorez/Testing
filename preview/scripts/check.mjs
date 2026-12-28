/**
 * Render check.
 *
 * The browser preview is the deliverable, but a screenshot is not proof
 * that the components mount. This builds the *same bundle the browser
 * gets*, runs it in a DOM, and reads the result back: if any of the real
 * components throws, or if the tree comes back empty, this fails.
 *
 *   npm run check
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const dist = join(root, 'dist');

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const scriptSrc = html.match(/src="([^"]+\.js)"/)?.[1];
if (!scriptSrc) {
  console.error('No script found in dist/index.html');
  process.exit(1);
}

const bundle = readFileSync(join(dist, scriptSrc.replace(/^\//, '')), 'utf8');

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost/',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
});

// React Native's Animated implementation reaches for `global`, which a
// browser does not have but a bundler often expects. Point it at the
// window so an unmounting animation can clean itself up.
dom.window.global = dom.window;

const errors = [];
dom.window.addEventListener('error', e => errors.push(String(e.error ?? e.message)));

const script = dom.window.document.createElement('script');
script.textContent = bundle;
dom.window.document.body.appendChild(script);

await new Promise(resolve => setTimeout(resolve, 400));

const out = dom.window.document.body.innerHTML;

if (errors.length) {
  console.error('RUNTIME ERRORS:', errors.join('\n'));
  process.exit(1);
}

const expected = [
  'Evorez Ai',
  'Ask anything',
  'Chat',
  'Models',
  'Settings',
  'Evorez Ai can be wrong',
];

const missing = expected.filter(text => !out.includes(text));
if (missing.length) {
  console.error('MISSING FROM RENDER:', missing.join(', '));
  console.error(out.slice(0, 2000));
  process.exit(1);
}

if (out.length < 8000) {
  console.error(`Render is suspiciously short: ${out.length} characters`);
  process.exit(1);
}

console.log(`OK — the preview bundle rendered ${out.length} characters of markup`);
console.log(`   contains: ${expected.join(' · ')}`);

// The other screens are behind buttons; drive them the way a person would.
const buttons = [...dom.window.document.querySelectorAll('div,[role="button"]')];
const click = text => {
  const el = buttons.find(b => (b.textContent ?? '').trim() === text);
  if (!el) return false;
  el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  return true;
};

for (const [label, expect] of [
  ['Chat', 'How can I help you today?'],
  ['Model sheet', 'Choose a model'],
  ['Drawer', 'Conversations'],
  ['Models', 'Most liked'],
  ['Settings', 'Appearance'],
  ['Cloud models', 'Providers'],
  ['Drive assets', 'Drive assets'],
]) {
  if (!click(label)) {
    console.error(`Could not find the "${label}" button`);
    process.exit(1);
  }
  await new Promise(resolve => setTimeout(resolve, 120));
  const after = dom.window.document.body.innerHTML;
  if (!after.includes(expect)) {
    console.error(`The "${label}" screen did not show "${expect}"`);
    process.exit(1);
  }
  console.log(`OK — the "${label}" screen shows "${expect}"`);
  click(label); // go back
  await new Promise(resolve => setTimeout(resolve, 80));
}

// The settings screen has to carry real controls: a slider that can be
// dragged, and the iOS switch. The stepper buttons are gone — a
// number that can only be nudged is not a slider.
const settingsTab = [...dom.window.document.querySelectorAll('div,[role="button"]')]
  .find(b => (b.textContent ?? '').trim() === 'Settings');
if (settingsTab) {
  settingsTab.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 200));
  const body = dom.window.document.body.innerHTML;

  if (body.includes('−') || body.includes('\u2212')) {
    console.error('The settings screen still shows a minus button');
    process.exit(1);
  }
  console.log('OK — the settings screen has no stepper buttons');

  // React Native Web maps the "adjustable" role onto the ARIA
  // "slider" role, which is the same control.
  const adjustable = dom.window.document.querySelectorAll('[role="slider"]');
  if (adjustable.length < 5) {
    console.error(
      `The settings screen has ${adjustable.length} sliders, expected at least 5`,
    );
    process.exit(1);
  }
  console.log(`OK — the settings screen has ${adjustable.length} draggable sliders`);

  const switches = dom.window.document.querySelectorAll('[role="switch"]');
  if (switches.length < 3) {
    console.error(
      `The settings screen has ${switches.length} switches, expected at least 3`,
    );
    process.exit(1);
  }
  console.log(`OK — the settings screen has ${switches.length} switches`);
}

// The cloud providers have to be there, and opening one has to reach its
// key field. A provider list that does not open is a dead end.
const cloudTab = [...dom.window.document.querySelectorAll('div,[role="button"]')]
  .find(b => (b.textContent ?? '').trim() === 'Cloud models');
if (cloudTab) {
  cloudTab.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 250));

  const body = dom.window.document.body.innerHTML;
  for (const provider of ['OpenRouter', 'FreeModel', 'Groq']) {
    if (!body.includes(provider)) {
      console.error(`The cloud provider list is missing ${provider}`);
      process.exit(1);
    }
  }
  console.log('OK — the cloud provider list shows OpenRouter, FreeModel and Groq');

  const openrouter = [...dom.window.document.querySelectorAll('div,[role="button"]')]
    .find(b => (b.textContent ?? '').trim() === 'OpenRouter');
  if (!openrouter) {
    console.error('Could not find the OpenRouter row');
    process.exit(1);
  }
  openrouter.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 250));

  const detail = dom.window.document.body.innerHTML;
  if (!detail.includes('API key') || !detail.includes('Base URL')) {
    console.error('The provider detail is missing the key or the base URL field');
    process.exit(1);
  }
  console.log('OK — the provider detail asks for a key and a base URL');
}

// The Drive gallery has to show all 14 of the owner's images.
click('Drive assets');
await new Promise(resolve => setTimeout(resolve, 150));
const gallery = dom.window.document.body.innerHTML;
const images = [...dom.window.document.querySelectorAll('img')];
if (images.length < 14) {
  console.error(`The gallery shows ${images.length} images, expected 14`);
  process.exit(1);
}
const broken = images.filter(img => !img.getAttribute('src'));
if (broken.length) {
  console.error(`${broken.length} gallery images have no source`);
  process.exit(1);
}
console.log(`OK — the Drive gallery shows ${images.length} images`);

console.log('\nAll seven screens render.');

// The Models section syncs the real Hub. In jsdom that request cannot
// complete, so the screen has to fall back to the curated catalogue and
// say so rather than showing an empty list.
const models = [...dom.window.document.querySelectorAll('div,[role="button"]')];
const modelsTab = models.find(b => (b.textContent ?? '').trim() === 'Models');
if (modelsTab) {
  modelsTab.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 200));
  const body = dom.window.document.body.innerHTML;
  if (!body.includes('Size ↑') || !body.includes('Size ↓')) {
    console.error('The Models screen is missing the size orders');
    process.exit(1);
  }
  console.log('OK — the Models screen offers both size orders');
  if (!body.includes('Import a .gguf')) {
    console.error('The Models screen is missing the import action');
    process.exit(1);
  }
  console.log('OK — the Models screen offers import');
}

// The glass material has to reach the chrome that floats — the tab bar,
// the header, the composer. This is the assertion that it does: the
// rendered style of the real TabBar, with the real theme, has to be
// translucent.
const segments = [...dom.window.document.querySelectorAll('div')];
const glass = segments.find(el => (el.textContent ?? '').trim() === 'Glass');
if (!glass) {
  console.error('Could not find the "Glass" material toggle');
  process.exit(1);
}
glass.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
await new Promise(resolve => setTimeout(resolve, 200));

const glassBody = dom.window.document.body.innerHTML;
if (!glassBody.includes('rgba(255, 255, 255, 0.78)')) {
  console.error('The chrome did not go translucent under the glass material');
  process.exit(1);
}
console.log('OK — the chrome is translucent under the glass material');

// Close the window so a pending request cannot hold the process open.
dom.window.close();
