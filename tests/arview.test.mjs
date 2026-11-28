import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { arHintKeys, CLEARANCE_CATEGORIES, CLEARANCE_CM, fillSlots, floorStep, MOVE_SPEED, needsClearance, overlayPoints, SHAPES, stickVector, TURN_SPEED_DEG } from '../site/assets/arview.js';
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

test('arview: joystick position, with a dead zone and a clamp', () => {
  assert.deepEqual(stickVector(0, 0, 50), { x: 0, y: 0 });
  assert.deepEqual(stickVector(5, 0, 50), { x: 0, y: 0 }, 'a resting thumb does nothing');
  const up = stickVector(0, -50, 50);
  assert.ok(Math.abs(up.x) < 1e-9 && Math.abs(up.y - 1) < 1e-9, 'pushed up = forward, full speed');
  const far = stickVector(400, 0, 50);
  assert.ok(Math.abs(far.x - 1) < 1e-9, 'dragging past the edge is still full speed');
  const half = stickVector(0, 30, 50);
  assert.ok(half.y < 0 && half.y > -0.6, 'pulled down = towards you, part speed');
  assert.deepEqual(stickVector(10, 10, 0), { x: 0, y: 0 });
});

test('arview: joystick moves along the floor, relative to where the phone points', () => {
  const close = (a, b) => Math.abs(a - b) < 1e-9;
  // Phone held upright, looking along -Z (three.js default): right = +X, away = -Z.
  const ahead = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.4, 0, 1];
  let s = floorStep({ x: 0, y: 1 }, ahead, 0.5, 0.1);
  assert.ok(close(s.x, 0) && close(s.z, -0.05), `forward: ${JSON.stringify(s)}`);
  s = floorStep({ x: 1, y: 0 }, ahead, 0.5, 0.1);
  assert.ok(close(s.x, 0.05) && close(s.z, 0), `right: ${JSON.stringify(s)}`);
  // Phone looking straight down at the floor, top of the phone towards -Z: away is still -Z.
  const down = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 1.4, 0, 1];
  s = floorStep({ x: 0, y: 1 }, down, 0.5, 0.1);
  assert.ok(close(s.x, 0) && close(s.z, -0.05), `forward while looking down: ${JSON.stringify(s)}`);
  // A stalled frame (2 s) moves no more than a 0.1 s frame; a still stick moves nothing.
  assert.deepEqual(floorStep({ x: 0, y: 1 }, ahead, 0.5, 2), floorStep({ x: 0, y: 1 }, ahead, 0.5, 0.1));
  assert.deepEqual(floorStep({ x: 0, y: 0 }, ahead, 0.5, 0.1), { x: 0, z: 0 });
  assert.ok(MOVE_SPEED > 0 && MOVE_SPEED <= 1 && TURN_SPEED_DEG > 0);
});

test('arview: the model-viewer internals the joystick uses are in the copy we ship', async () => {
  // If an upgrade renames these, the page hides the joystick; this test says so before customers see it.
  const file = await readFile(new URL('../node_modules/@google/model-viewer/dist/model-viewer.min.js', import.meta.url), 'utf8');
  for (const name of ['Symbol("renderer")', '.arRenderer', '.goalPosition', '.goalYaw', 'presentedScene', 'getCamera', 'beforexrselect', '"interactive"']) {
    assert.ok(file.includes(name), `model-viewer.min.js no longer has ${name}`);
  }
});
