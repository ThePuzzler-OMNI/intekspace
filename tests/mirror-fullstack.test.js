import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mirror = fs.readFileSync(path.join(root, 'forge/mirror.html'), 'utf8');

test('mirror keeps existing selector options, copy, and URL handling', () => {
  for (const n of ['3', '5', '7', '8', '11', '13']) {
    assert.match(mirror, new RegExp('<option value="' + n + '"'));
  }
  assert.match(mirror, /<option value="21">21 \| base triples<\/option>/);
  assert.match(mirror, /scores run 0 to 9/);
  assert.match(mirror, /get\("door"\)/);
  assert.match(mirror, /qp\.get\("view"\)/);
  assert.match(mirror, /id="invertBtn"/);
  assert.match(mirror, /id="pairBtn"/);
  assert.match(mirror, /id="missionBtn"/);
  assert.match(mirror, /id="spinBtn"/);
  assert.match(mirror, /id="resetCam"/);
  assert.match(mirror, /\/js\/omni-kingdom-auth\.js/);
});

test('mirror carries the approved full-stack layers and EXAMPLE sliders', () => {
  for (const text of [
    '1 · God',
    '1 · Child',
    '2 · Mother · Father',
    '3 · Mission',
    '5 · PAINE gardens',
    'Puzzler · Adam · Israel · Ender · Eve',
    '8 · Octave',
    'Humility · Charity · Chastity · Kindness · Temperance · Patience · Diligence · Care',
    '13 · Shared values',
    '21 · Base, at 0',
    '7 · Center',
    '11 · Axis',
    'Upper layers keep edge 1 to center 10. The base sits at 0.',
    'The first two points in each triple come from the world. The third is your own response.',
    'The octave is the seven virtues that answer the seven sins',
    'Care as the eighth note',
    'Reset EXAMPLE values',
    'Beam straight: the base is even.',
    'The stack beam is an EXAMPLE. It is separate from the soul beam named in the status chip, which stays off unless there is a real 10.',
  ]) {
    assert.equal(mirror.includes(text), true, 'missing ' + text);
  }
  assert.equal((mirror.match(/your apathy EXAMPLE/g) || []).length, 7);
  assert.equal((mirror.match(/octave EXAMPLE/g) || []).length, 8);
  assert.match(mirror, /#fff6c8/);
  assert.match(mirror, /#f2c6a0/);
  assert.match(mirror, /#8fc7ff/);
  assert.match(mirror, /#7fd6e8/);
  assert.match(mirror, /#d3b0f0/);
  assert.match(mirror, /#9fb4ff/);
  assert.match(mirror, /#ffe08a/);
  assert.match(mirror, /#a8e6cc/);
});

test('mirror shows octave and shared-value names in the opening scene', () => {
  for (const name of [
    'Humility', 'Charity', 'Chastity', 'Kindness', 'Temperance', 'Patience', 'Diligence', 'Care',
    'Service', 'Happiness', 'Peacefulness', 'Justice', 'Educational Excellence', 'Work Ethic',
    'Quality', 'Liberty', 'Imagination', 'Creativity', 'Truthfulness', 'Integrity', 'Flourishing',
  ]) {
    assert.equal(mirror.includes(name), true, 'missing ' + name);
  }
  assert.match(mirror, /addPointLabels\(items, "eight", 0, false\)/);
  assert.match(mirror, /addPointLabels\(items, "thirteen", 0, false\)/);
  assert.match(mirror, /key: "sin-" \+ i/);
  assert.match(mirror, /CatmullRomCurve3\(\[base, low, meet, high, tip\]/);
  assert.match(mirror, /id="sceneLeaders"/);
  assert.match(mirror, /id="phoneNameLegend"/);
  assert.match(mirror, /const needLegend = phone;/);
});

test('mirror does not publish preview working notes or persist slider values', () => {
  for (const banned of [
    'new words today',
    'Confirmed by Tim',
    'Lens and guardrails',
    'unchanged',
  ]) {
    assert.equal(mirror.toLowerCase().includes(banned.toLowerCase()), false, banned);
  }
  assert.doesNotMatch(mirror, /localStorage|sessionStorage|sendBeacon/);
  const sliderBlock = mirror.slice(mirror.indexOf('id="exampleSliders"'), mirror.indexOf('id="viewPrefCopy"'));
  assert.doesNotMatch(sliderBlock, /fetch\(|gtag\(|analytics/);
});
