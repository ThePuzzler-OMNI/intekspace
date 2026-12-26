import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mirror = fs.readFileSync(path.join(root, 'forge/mirror.html'), 'utf8');

test('mirror keeps existing selector options, copy, and URL handling', () => {
  assert.match(mirror, /scores run 0 to 10/);
  assert.match(mirror, /get\("door"\)/);
  assert.match(mirror, /qp\.get\("view"\)/);
  assert.match(mirror, /id="invertBtn"/);
  assert.match(mirror, /id="spinBtn"/);
  assert.match(mirror, /id="resetCam"/);
  assert.match(mirror, /id="layerSelect"/);
  assert.match(mirror, /\/js\/omni-kingdom-auth\.js/);
  assert.doesNotMatch(mirror, /id="nSelect"/);
  assert.doesNotMatch(mirror, /id="playBtn"/);
  assert.doesNotMatch(mirror, /id="waveBtn"/);
  assert.doesNotMatch(mirror, /id="pairBtn"/);
  assert.doesNotMatch(mirror, /id="missionBtn"/);
  assert.doesNotMatch(mirror, /id="soulBtn"/);
  assert.doesNotMatch(mirror, /id="layerList"/);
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
    'Scores run 0 at the edge to 10 at the center line. The base sits at 0.',
    'The first two points in each triple come from the world. The third is your own response.',
    'The octave is the seven virtues that answer the seven sins',
    'Care as the eighth note',
    'Reset EXAMPLE values',
    'Beam straight: the base is even.',
    'The stack beam is an EXAMPLE. It leans when your apathy is uneven.',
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
  assert.match(mirror, /addPointLabels\(items, "three", 0, false\)/);
  assert.match(mirror, /addPointLabels\(items, "five", 0, false\)/);
  assert.match(mirror, /key: "sin-" \+ i/);
  assert.match(mirror, /text: kind === 1 \? "their" : "your"/);
  assert.match(mirror, /id="sceneLeaders"/);
  assert.match(mirror, /id="phoneNameLegend"/);
  for (const name of ['Creator', 'Mission', 'Reality', 'Puzzler', 'Adam', 'Israel', 'Ender', 'Eve']) {
    assert.equal(mirror.includes(name), true, 'missing ' + name);
  }
});

test('mirror draws a polygon on every stack level, including 5', () => {
  assert.match(mirror, /const fivePts = addRing\("five", 5, layerYOf\("five"\), layerROf\("five"\), COL_FIVE\);/);
  assert.doesNotMatch(mirror, /if \(N < 5\) addRing\("five"/);
  assert.match(mirror, /addRing\("two", 2,/);
  assert.match(mirror, /addRing\("three", 3,/);
  assert.match(mirror, /addRing\("eight", 8,/);
  assert.match(mirror, /addRing\("thirteen", 13,/);
  assert.match(mirror, /stackG\.userData\.corners\.base = 21/);
  assert.match(mirror, /corners\.seven = 7/);
  assert.doesNotMatch(mirror, /new THREE\.TorusGeometry\(baseR\(\)/);
  assert.doesNotMatch(mirror, /CatmullRomCurve3\(curvePts/);
  assert.match(mirror, /function addPolyEdges/);
});

test('mirror maps scores linearly from the edge to the center line', () => {
  assert.match(mirror, /function scoreRadius\(cornerRadius, score\)/);
  assert.match(mirror, /const along = invertView \? s \/ 10 : 1 - s \/ 10;/);
  assert.match(mirror, /return cornerRadius \* along;/);
  const scoreRadius = (cornerRadius, score, invert) => {
    const s = Math.max(0, Math.min(10, Number(score) || 0));
    const along = invert ? s / 10 : 1 - s / 10;
    return cornerRadius * along;
  };
  assert.equal(scoreRadius(2, 0, false), 2);
  assert.equal(scoreRadius(2, 5, false), 1);
  assert.equal(scoreRadius(2, 10, false), 0);
  assert.equal(scoreRadius(2, 0, true), 0);
  assert.equal(scoreRadius(2, 10, true), 2);
  assert.equal(scoreRadius(2, 5, true), 1);
});

test('mirror builds one EXAMPLE soul body from a scores object', () => {
  assert.match(mirror, /function buildSoulBody\(scores, core, rim\)/);
  assert.match(mirror, /function currentScores\(\)/);
  assert.match(mirror, /id="soulBodyDesc"/);
  assert.match(mirror, /id="soulScoreList"/);
  assert.match(mirror, /id="scoreGroupThree"/);
  assert.match(mirror, /id="scoreGroupFive"/);
  assert.match(mirror, /id="scoreGroupThirteen"/);
  assert.match(mirror, /EXAMPLE soul body/);
  assert.doesNotMatch(mirror, /addSoulDots\(EXAMPLE_A/);
});

test('mirror fades far names without hiding them and fits the camera to the stack', () => {
  assert.match(mirror, /node\.el\.style\.opacity = String\(Math\.max\(0\.62, 1 - fade \* 0\.38\)\)/);
  assert.match(mirror, /row\.node\.el\.style\.opacity = String\(Math\.max\(0\.62, 1 - fade \* 0\.38\)\)/);
  assert.match(mirror, /function fitContentCamera/);
  assert.match(mirror, /const target = phone \? 0\.78 : 0\.94/);
  assert.match(mirror, /whiteGold/);
  assert.match(mirror, /0\.46 \+ mean \* 0\.058/);
  assert.match(mirror, /function ringWithVertices/);
  assert.match(mirror, /lean\.lx \* reach \* 1\.22/);
  assert.match(mirror, /lean\.lx \* reach \* 1\.92/);
  assert.match(mirror, /0xfff8e0/);
  assert.match(mirror, /7 · Center/);
  assert.match(mirror, /item\.world\.distanceTo\(camera\.position\)/);
  assert.match(mirror, /labelMaxY - labelMinY/);
  assert.match(mirror, /m\.column = true/);
  assert.match(mirror, /stackAxis\.material\.opacity = lean\.mag > 0\.001 \? 0\.16 : 1/);
  assert.match(mirror, /AdditiveBlending/);
  assert.match(mirror, /toneMapped: false/);
  assert.match(mirror, /kind: "point"/);
});

test('mirror keeps score controls beside the pyramid and a compact layer selector', () => {
  const stageAt = mirror.indexOf('id="stage"');
  const canvasAt = mirror.indexOf('id="c3d"');
  const scoresAt = mirror.indexOf('id="exampleSliders"');
  const controlsAt = mirror.indexOf('class="controls"');
  const stackAt = mirror.indexOf('id="stackPanel"');
  const invertAt = mirror.indexOf('id="invertBtn"');
  assert.ok(stageAt >= 0 && canvasAt > stageAt && controlsAt > canvasAt, 'view controls should follow the canvas');
  assert.ok(scoresAt > controlsAt, 'score panel should follow the view controls');
  assert.ok(stackAt > scoresAt, 'stack write-up should follow the stage');
  assert.match(mirror, /"view panel"/);
  assert.match(mirror, /"controls"/);
  assert.match(mirror, /scrollbar-color: #3d4d6b #0b1220/);
  assert.ok(invertAt > controlsAt, 'Invert should sit in the view controls');
  assert.match(mirror, /grid-template-columns: minmax\(0, 1fr\) minmax\(240px, 300px\)/);
  assert.match(mirror, /id="layerSelect"/);
  assert.equal((mirror.match(/id="invertBtn"/g) || []).length, 1);
  assert.equal((mirror.match(/id="apathy0"/g) || []).length, 1);
  assert.equal((mirror.match(/id="resetExample"/g) || []).length, 1);
  assert.equal((mirror.match(/Thank you @example/g) || []).length, 1);
});

test('mirror restores the inside-pyramid Invert camera and URL view', () => {
  assert.match(mirror, /function placeInvertCamera\(phone\)/);
  assert.match(mirror, /camera\.position\.set\(0, 1\.6, phone \? 2\.15 : 2\.4\)/);
  assert.match(mirror, /controls\.target\.set\(0, 1\.8, 0\)/);
  assert.match(mirror, /controls\.minDistance = 0\.35/);
  assert.match(mirror, /if \(invertView\) return;/);
  assert.match(mirror, /qp\.get\("view"\)/);
  assert.match(mirror, /if \(\(qp\.get\("view"\) \|\| ""\)\.toLowerCase\(\) === "invert"\)/);
});

test('mirror selects every stack layer from pyramid taps and name labels', () => {
  assert.match(mirror, /function addLayerPickProxies\(\)/);
  assert.match(mirror, /function pickLayerAt\(clientX, clientY\)/);
  assert.match(mirror, /function nearestLayerByScreen\(clientX, clientY\)/);
  assert.match(mirror, /addPickProxy\(twoBar, "two"\)/);
  assert.match(mirror, /addPickProxy\(seven, "seven"\)/);
  assert.match(mirror, /addPickProxy\(axis, "axis"\)/);
  assert.match(mirror, /\.scene-label\.layer \{[^}]*pointer-events: auto/);
  assert.match(mirror, /sceneLabelsEl\.addEventListener\("pointerup"/);
  assert.match(mirror, /lab\.dataset\.layer/);
  assert.match(mirror, /ev\.pointerType === "touch"/);
  assert.match(mirror, /if \(nearest && nearest\.dist <= \(rect\.width < 520 \? 36 : 28\)\) return nearest\.id;/);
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
  const sliderBlock = mirror.slice(mirror.indexOf('id="exampleSliders"'), mirror.indexOf('id="stackPanel"'));
  assert.doesNotMatch(sliderBlock, /fetch\(|gtag\(|analytics/);
});
