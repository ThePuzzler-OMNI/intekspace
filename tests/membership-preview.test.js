import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function walkHtml(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walkHtml(full, out);
    else if (name.endsWith('.html')) out.push(full);
  }
  return out;
}

test('every existing html page is still present and still loads kingdom auth', () => {
  const html = walkHtml(root, []).map((file) => path.relative(root, file)).sort();
  assert.deepEqual(html, [
    'ai-tv.html',
    'education-apply.html',
    'education.html',
    'electrons-code.html',
    'forge.html',
    'forge/five-ps.html',
    'forge/mirror.html',
    'hive-king.html',
    'index.html',
    'launch.html',
    'omni-home.html',
    'omni-vision.html',
    'omnibot.html',
    'philosophy.html',
    'poop-to-loop.html',
    'projects.html',
    'solar-charge.html',
    'store.html',
    'tesla/callback.html',
    'yard-to-loop.html',
  ]);
  for (const rel of html) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(
      text.includes('site-chrome.js') || text.includes('omni-kingdom-auth.js'),
      rel + ' loads neither site-chrome nor kingdom auth'
    );
  }
});

test('mirror page and controls are unchanged', () => {
  const mirror = fs.readFileSync(path.join(root, 'forge/mirror.html'), 'utf8');
  for (const marker of [
    'id="invertBtn"',
    'id="spinBtn"',
    'id="resetCam"',
    'id="layerSelect"',
    '/js/omni-kingdom-auth.js',
    'id="fivePsNext"',
  ]) {
    assert.equal(mirror.includes(marker), true, 'missing ' + marker);
  }
  assert.equal(mirror.includes('site-chrome.js'), false);
  assert.equal(mirror.includes('My usage'), false);
  assert.equal(mirror.includes('membership-preview'), false);
});

test('site registry nav still includes Join and the existing primary links', () => {
  const registry = JSON.parse(fs.readFileSync(path.join(root, 'site-registry.json'), 'utf8'));
  assert.deepEqual(
    registry.chrome.nav.map((item) => item.label),
    ['Philosophy', 'Projects', 'Education', 'Forge', 'Vision', 'Hive King', 'Contact', 'Join']
  );
});

test('preview stays a hub link and does not add Stripe, payments, or live writes', () => {
  const auth = fs.readFileSync(path.join(root, 'js/omni-kingdom-auth.js'), 'utf8');
  const status = fs.readFileSync(path.join(root, 'js/omni-membership-status.js'), 'utf8');
  const chrome = fs.readFileSync(path.join(root, 'js/site-chrome.js'), 'utf8');
  const vercel = fs.readFileSync(path.join(root, 'vercel.json'), 'utf8');
  assert.match(auth, /profile\.html#my-usage|PROFILE_URL \+ '#my-usage'/);
  assert.doesNotMatch(auth, /stripe/i);
  assert.doesNotMatch(status, /\/api\/membership-preview\/me\/usage\/record/);
  assert.doesNotMatch(status, /X-OMNI-Admin-Secret/);
  assert.match(status, /\/api\/membership-preview\/me/);
  assert.match(status, /\/api\/membership-preview\/me\/usage/);
  assert.match(status, /\/api\/kingdom\/handoff\/member-session/);
  assert.match(status, /Content-Type': 'text\/plain'/);
  assert.doesNotMatch(status, /Content-Type': 'application\/json'/);
  assert.doesNotMatch(chrome, /My usage/);
  assert.match(vercel, /onemission-omni-chat\.azurewebsites\.net/);
  assert.doesNotMatch(vercel, /localhost|127\.0\.0\.1|ALLOW_LOCALHOST/);
  assert.match(auth, /session\/revoke/);
  assert.match(auth, /preview_steward_/);
  assert.match(auth, /Sign in/);
  assert.match(auth, /Sign out/);
  assert.match(auth, /HUB \+ '\/profile.html'/);
});
