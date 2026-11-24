import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkFit, fitAxes, formatCm, parseCm, TIGHT_CM } from '../site/assets/fit.js';
import { STRINGS } from '../site/i18n.mjs';

const sofa = { width: 200, depth: 90, height: 85 };
const none = { width: null, depth: null, height: null };

test('fit: the sides asked for depend on the product (wall, flat, standing)', () => {
  assert.deepEqual(fitAxes(sofa, 'floor'), ['width', 'depth', 'height']);
  assert.deepEqual(fitAxes(sofa, undefined), ['width', 'depth', 'height']);
  assert.deepEqual(fitAxes({ width: 70, depth: 3, height: 50 }, 'wall'), ['width', 'height']);
  assert.deepEqual(fitAxes({ width: 200, depth: 140, height: 1 }, 'floor'), ['width', 'depth'], 'a rug has no height to check');
});

test('fit: typed measurements are read as centimetres; nonsense is ignored, not guessed', () => {
  assert.equal(parseCm('220'), 220);
  assert.equal(parseCm(' 2 20 '), 220);
  assert.equal(parseCm('85,5'), 85.5);
  assert.equal(parseCm('.5'), 0.5);
  for (const bad of ['', '   ', 'abc', '2m', '-10', '0', '1.2.3', '99999', null, undefined]) assert.equal(parseCm(bad), null, `"${bad}"`);
});

test('fit: plenty of room, only just, and too big', () => {
  const roomy = checkFit(sofa, { width: 250, depth: 100, height: null }, 'floor');
  assert.equal(roomy.verdict, 'fits');
  assert.deepEqual(roomy.rows, [
    { axis: 'width', spare: 50, state: 'spare' },
    { axis: 'depth', spare: 10, state: 'spare' },
  ]);

  const tight = checkFit(sofa, { width: 200 + TIGHT_CM - 1, depth: 120, height: null }, 'floor');
  assert.equal(tight.verdict, 'tight');
  assert.equal(tight.rows[0].state, 'tight');

  const exact = checkFit(sofa, { width: 200, depth: null, height: null }, 'floor');
  assert.equal(exact.verdict, 'tight', 'zero spare is "only just", not "too big"');

  const small = checkFit(sofa, { width: 180, depth: null, height: 100 }, 'floor');
  assert.equal(small.verdict, 'no');
  assert.deepEqual(small.rows, [
    { axis: 'width', spare: -20, state: 'over' },
    { axis: 'height', spare: 15, state: 'spare' },
  ]);
});

test('fit: on the floor it may fit turned a quarter turn; on a wall it may not', () => {
  const rug = { width: 200, depth: 140, height: 1 };
  const turned = checkFit(rug, { width: 150, depth: 210, height: null }, 'floor');
  assert.equal(turned.verdict, 'turned');
  assert.deepEqual(turned.rows, [
    { axis: 'width', spare: 10, state: 'spare' },
    { axis: 'depth', spare: 10, state: 'spare' },
  ]);
  // Only one side measured: turning cannot be judged, so the plain answer stands.
  assert.equal(checkFit(rug, { width: 150, depth: null, height: null }, 'floor').verdict, 'no');
  // Too big either way.
  assert.equal(checkFit(rug, { width: 120, depth: 120, height: null }, 'floor').verdict, 'no');
  // A picture on a wall is not turned on its side.
  const picture = { width: 70, depth: 3, height: 50 };
  assert.equal(checkFit(picture, { width: 60, depth: null, height: 80 }, 'wall').verdict, 'no');
});

test('fit: a side the product does not use is ignored, and nothing typed means no answer', () => {
  assert.equal(checkFit(sofa, none, 'floor').verdict, 'empty');
  const picture = { width: 70, depth: 3, height: 50 };
  // A wall has no "depth" field; a stray value must not decide the answer.
  assert.equal(checkFit(picture, { width: 100, depth: 1, height: 100 }, 'wall').verdict, 'fits');
  const rug = { width: 200, depth: 140, height: 1 };
  assert.equal(checkFit(rug, { width: 250, depth: 150, height: 0.5 }, 'floor').verdict, 'fits');
});

test('fit: spare room is shown without minus signs or long decimals', () => {
  assert.equal(formatCm(20), '20');
  assert.equal(formatCm(-20), '20');
  assert.equal(formatCm(2.5), '2.5');
  assert.equal(checkFit(sofa, { width: 200.33, depth: null, height: null }, 'floor').rows[0].spare, 0.3);
});

test('fit: every row sentence has a slot for the number in both languages', () => {
  for (const key of ['fitRowSpare', 'fitRowTight', 'fitRowOver']) {
    for (const lang of ['en', 'am']) assert.equal(STRINGS[key][lang].split('{n}').length, 2, `${key} ${lang}`);
  }
});
