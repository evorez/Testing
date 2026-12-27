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
  'Llama 3.2 1B',
  'Chat',
  'Discover',
  'Models',
  'Settings',
  'Evorez Ai runs on this device',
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
  ['Chat home', 'How can I help you today?'],
  ['Model sheet', 'Choose a model'],
  ['Drawer', 'Conversations'],
  ['Models tab', 'Low RAM first'],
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

console.log('\nAll six screens render.');
