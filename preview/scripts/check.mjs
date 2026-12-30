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
  'Message Evorez AI...',
  'YOUR AI. YOUR MODELS. YOUR RULES.',
  'Chat',
  'Models',
  'Settings',
];

const missing = expected.filter(text => !out.includes(text));
if (missing.length) {
  console.error('MISSING FROM RENDER:', missing.join(', '));
  console.error(out.slice(0, 2000));
  process.exit(1);
}

const renderedText = () => dom.window.document.querySelector('#root')?.textContent ?? '';
if (renderedText().includes('MCP connectors')) {
  console.error('The homepage still shows the MCP connector bar');
  process.exit(1);
}

if (out.length < 8000) {
  console.error(`Render is suspiciously short: ${out.length} characters`);
  process.exit(1);
}

console.log(`OK — the preview bundle rendered ${out.length} characters of markup`);
console.log(`   contains: ${expected.join(' · ')}`);

// The other screens are behind buttons; drive them the way a person would.
const click = text => {
  const el = [...dom.window.document.querySelectorAll('div,[role="button"]')]
    .find(b => (b.textContent ?? '').trim() === text);
  if (!el) return false;
  el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  return true;
};
const clickAccessibility = label => {
  const el = dom.window.document.querySelector(`[aria-label="${label}"]`);
  if (!el) return false;
  el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  return true;
};

for (const [label, expect] of [
  ['Chat', 'YOUR AI. YOUR MODELS. YOUR RULES.'],
  ['Model sheet', 'Local'],
  ['Drawer', 'Conversations'],
  ['Models', 'Popular Models'],
  ['Settings', 'Assistant'],
  ['Cloud models', 'API providers'],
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

// Settings groups the requested controls into two consolidated cards.
// Check the removed sections are gone, then open each kind of real control.
click('Settings');
await new Promise(resolve => setTimeout(resolve, 200));
let settingsBody = renderedText();
let appearanceBody = '';
for (const removed of ['Support & Legal', 'Community', 'Share the app']) {
  if (settingsBody.includes(removed)) {
    console.error(`The Settings index still shows ${removed}`);
    process.exit(1);
  }
}
if (
  !settingsBody.includes('Assistant settings') ||
  !settingsBody.includes('Model settings') ||
  !settingsBody.includes('Agent mode') ||
  !settingsBody.includes('Model Doctor')
) {
  console.error('The Settings index is missing a consolidated settings card');
  process.exit(1);
}
console.log('OK — Settings opens grouped cards without removed sections');

for (const [category, role, minimum] of [
  ['Assistant settings', 'switch', 2],
  ['Model settings', 'slider', 3],
  ['Cloud models', 'switch', 1],
  ['Cloud spending', 'switch', 1],
]) {
  click('Settings');
  await new Promise(resolve => setTimeout(resolve, 80));
  if (!clickAccessibility(category)) {
    console.error(`Could not find the Settings category "${category}"`);
    process.exit(1);
  }
  await new Promise(resolve => setTimeout(resolve, 140));
  const count = dom.window.document.querySelectorAll(`[role="${role}"]`).length;
  if (count < minimum) {
    console.error(
      `${category} has ${count} ${role} controls, expected at least ${minimum}`,
    );
    process.exit(1);
  }
  console.log(`OK — ${category} has ${count} real ${role} controls`);
}

// A category back button returns to the index, not directly to chat.
click('Settings');
await new Promise(resolve => setTimeout(resolve, 80));
clickAccessibility('Appearance');
await new Promise(resolve => setTimeout(resolve, 120));
appearanceBody = renderedText();
for (const label of [
  'Accent color',
  'Text size',
  'Reduce motion',
  'Opaque low-performance mode',
  'Glass material',
]) {
  if (!appearanceBody.includes(label)) {
    console.error(`Appearance is missing the ${label} control`);
    process.exit(1);
  }
}
console.log('OK — Appearance offers accent, text size, motion and material controls');
if (!clickAccessibility('Back to Settings')) {
  console.error('The category screen has no Back to Settings button');
  process.exit(1);
}
await new Promise(resolve => setTimeout(resolve, 120));
settingsBody = renderedText();
if (
  !settingsBody.includes('Assistant settings') ||
  !settingsBody.includes('Model settings')
) {
  console.error('Back to Settings did not restore the Settings index');
  process.exit(1);
}
console.log('OK — category back navigation returns to the Settings index');

for (const [category, expected] of [
  ['Backup & restore', 'Export a backup'],
  ['Storage', 'Downloaded models'],
  ['Privacy & security', 'Allow network tools'],
  ['Advanced', 'Runtime & generation'],
  ['Download settings', 'Maximum download speed'],
]) {
  click('Settings');
  await new Promise(resolve => setTimeout(resolve, 80));
  if (!clickAccessibility(category)) {
    console.error(`Could not find the Settings category "${category}"`);
    process.exit(1);
  }
  await new Promise(resolve => setTimeout(resolve, 140));
  if (!renderedText().includes(expected)) {
    console.error(`The "${category}" screen is missing "${expected}"`);
    process.exit(1);
  }
  console.log(`OK — ${category} renders its real controls`);
  if (!clickAccessibility('Back to Settings')) {
    console.error(`Could not leave the ${category} screen`);
    process.exit(1);
  }
  await new Promise(resolve => setTimeout(resolve, 80));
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

// Appearance keeps content cards solid by default, while offering an
// explicit material control for users who want translucent floating chrome.
if (!appearanceBody.includes('Glass material') || !appearanceBody.includes('content cards stay solid')) {
  console.error('Appearance is missing the explicit material explanation');
  process.exit(1);
}
const renderedStyles = [...dom.window.document.querySelectorAll('[style]')]
  .map(el => el.getAttribute('style') ?? '')
  .join('\n');
if (renderedStyles.includes('rgba(255, 255, 255, 0.78)')) {
  console.error('The preview is rendering the legacy translucent drawer');
  process.exit(1);
}
console.log('OK — the preview offers material controls with solid content cards');

// Close the window so a pending request cannot hold the process open.
dom.window.close();
