import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arHintKeys, CLEARANCE_CATEGORIES, CLEARANCE_CM, fillSlots, needsClearance, overlayPoints, SHAPES } from '../site/assets/arview.js';
import { STRINGS, tf } from '../site/i18n.mjs';
import { CATEGORIES } from '../tools/lib/data.mjs';

test('arview: the free-space band is for floor things people sit on or open', () => {
  for (const category of ['sofa', 'chair', 'bed', 'wardrobe', 'fridge', 'washing-machine']) {
    assert.equal(needsClearance(category, 'floor'), true, category);
    assert.equal(needsClearance(category, undefined), true, `${category} with no placement = floor`);
  }
  for (const category of ['table', 'shelf', 'tv-stand', 'rug', 'lamp', 'vase', 'mesob', 'stove', undefined, '']) {
    assert.equal(needsClearance(category, 'floor'), false, String(category));
  }
  assert.equal(needsClearance('wardrobe', 'wall'), false, 'nothing on a wall gets a floor band');
  assert.equal(CLEARANCE_CM, 60);
  for (const category of CLEARANCE_CATEGORIES) assert.ok(CATEGORIES.includes(category), `${category} is a real category`);
});

test('arview: hints, and the wall hint only for things standing on the floor', () => {
  const sofa = { width: 200, depth: 90, height: 85 };
  assert.deepEqual(arHintKeys(sofa, 'floor'), ['arWallHint', 'arScreenshot']);
  assert.deepEqual(arHintKeys({ width: 200, depth: 140, height: 1 }, 'floor'), ['arScreenshot'], 'a rug');
  assert.deepEqual(arHintKeys({ width: 70, depth: 3, height: 50 }, 'wall'), ['arScreenshot'], 'wall art');
  for (const key of ['arWallHint', 'arScreenshot', 'arRealSize', 'arClearance']) assert.ok(STRINGS[key]?.en && STRINGS[key]?.am, key);
});

test('arview: real-size banner text in both languages', () => {
  assert.equal(fillSlots(STRINGS.arRealSize.en, { w: 200, d: 90, h: 85 }), 'Real size: 200 × 90 × 85 cm. You cannot resize it.');
  assert.equal(fillSlots(STRINGS.arRealSize.am, { w: 200, d: 90, h: 85 }), 'እውነተኛ መጠን፦ 200 × 90 × 85 ሴ.ሜ። መጠኑን መቀየር አይቻልም።');
  assert.equal(fillSlots('{w} and {x}', { w: 1 }), '1 and {x}', 'unknown slots stay visible, never "undefined"');
  const markup = String(tf('arRealSize', { w: 120.5, d: 60, h: 75 }));
  assert.match(markup, /lang="en"[^>]*>Real size: 120\.5 × 60 × 75 cm\./);
  assert.match(markup, /lang="am"[^>]*>እውነተኛ መጠን፦ 120\.5 × 60 × 75 ሴ\.ሜ።/);
  assert.match(String(tf('arClearance', { n: CLEARANCE_CM })), />60 cm free in front</);
});

test('arview: overlay points sit on the outer box, footprint on the floor, band in front (+Z)', () => {
  const center = { x: 0, y: 0.425, z: 0 };
  const size = { x: 2, y: 0.85, z: 0.9 };
  const p = overlayPoints(center, size, { footprint: true, clearanceM: 0.6 });
  assert.deepEqual(p['dot-corner'], [1, 0, 0.45]);
  assert.deepEqual(p['dot-w'], [-1, 0, 0.45]);
  assert.deepEqual(p['dot-d'], [1, 0, -0.45]);
  assert.deepEqual(p['dot-h'], [1, 0.85, 0.45]);
  assert.deepEqual(p['dot-bl'], [-1, 0, -0.45]);
  assert.deepEqual(p['dot-cl'], [-1, 0, 1.05]);
  assert.deepEqual(p['dot-cr'], [1, 0, 1.05]);
  assert.deepEqual(p['dim-c'], [0, 0, 0.75]);
  // Every shape only uses points that exist.
  for (const name of [...SHAPES.lines.flat(), ...SHAPES.footprint, ...SHAPES.clearance]) assert.ok(p[name], name);

  const wall = overlayPoints(center, size, {});
  assert.equal(wall['dot-bl'], undefined, 'no footprint for a wall item');
  assert.equal(wall['dot-cl'], undefined, 'no band without clearance');
  assert.deepEqual(Object.keys(wall).sort(), ['dim-d', 'dim-h', 'dim-w', 'dot-corner', 'dot-d', 'dot-h', 'dot-w']);
});
