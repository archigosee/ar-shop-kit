import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draco, quantize, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { FURNITURE, makeFurniture } from '../tools/lib/furniture.mjs';
import { compareDimensions, findProblems, inspectDoc, prepareGlb, preciseBounds, readGlbBytes, writeGlbBytes } from '../tools/lib/glb.mjs';
import { RULES, allowedDeviationCm } from '../tools/lib/rules.mjs';
import { makeShape, parseProfile, preparePhoto, SHAPE_NAMES } from '../tools/lib/shapes.mjs';
import { denseSphere, distort, tableGlb, texturedCube } from './helpers.mjs';

const SIZES = {
  table: [{ width: 160, depth: 90, height: 75 }, { width: 40, depth: 40, height: 30 }, { width: 400, depth: 200, height: 120 }],
  bookshelf: [{ width: 90, depth: 30, height: 180 }, { width: 30, depth: 18, height: 40 }],
  wardrobe: [{ width: 180, depth: 60, height: 210 }, { width: 40, depth: 30, height: 80 }, { width: 400, depth: 90, height: 280 }],
  bed: [{ width: 170, depth: 210, height: 110 }, { width: 80, depth: 180, height: 70 }],
  sofa: [{ width: 220, depth: 95, height: 85 }, { width: 70, depth: 65, height: 60 }, { width: 360, depth: 130, height: 110 }],
  'tv-stand': [{ width: 150, depth: 40, height: 55 }, { width: 60, depth: 30, height: 35 }],
  chair: [{ width: 45, depth: 50, height: 90 }, { width: 35, depth: 38, height: 70 }],
};
const errors = (problems) => problems.filter((problem) => problem.level === 'error');

test('every furniture type comes out at exactly the requested size, on the floor, ready to publish', async () => {
  assert.deepEqual(Object.keys(SIZES).sort(), Object.keys(FURNITURE).sort(), 'a furniture type has no size test');
  for (const [type, sizes] of Object.entries(SIZES)) {
    for (const dimensionsCm of sizes) {
      const { doc } = makeFurniture(type, dimensionsCm);
      const bytes = await writeGlbBytes(doc);
      const report = inspectDoc(await readGlbBytes(bytes), bytes.byteLength);
      const label = `${type} ${JSON.stringify(dimensionsCm)}`;
      assert.equal(report.widthCm, dimensionsCm.width, label);
      assert.equal(report.depthCm, dimensionsCm.depth, label);
      assert.equal(report.heightCm, dimensionsCm.height, label);
      assert.equal(report.grounded, true, label);
      assert.deepEqual(findProblems(report, { dimensionsCm }), [], label);
      assert.ok(bytes.byteLength < 100_000, `${label} is ${bytes.byteLength} bytes`);
    }
  }
});

test('the generator refuses nonsense instead of drawing it', () => {
  assert.throws(() => makeFurniture('spaceship', { width: 100, depth: 100, height: 100 }), /Unknown furniture type/);
  assert.throws(() => makeFurniture('wardrobe', { width: 180, depth: 60, height: 21 }), /outside 80-280 cm/);
  assert.throws(() => makeFurniture('table', { width: 160, depth: 90 }), /Missing height/);
  assert.throws(() => makeFurniture('table', { width: 160, depth: 90, height: 75 }, { finish: 'glitter' }), /Unknown finish/);
  assert.throws(() => makeFurniture('table', { width: 160, depth: 90, height: 75 }, { wheels: 4 }), /no option "wheels"/);
});

test('exact bounds follow every vertex, so a rotated part is not over-measured', async () => {
  const doc = denseSphere(64, 0.5);
  distort(doc, { rotation: [0, Math.sin(Math.PI / 8), 0, Math.cos(Math.PI / 8)] }); // 45 degrees about Y
  const bounds = preciseBounds(doc.getRoot().getDefaultScene());
  // A 1 m ball is 1 m wide however it is turned. Measuring its turned bounding BOX would say 1.41 m.
  for (const axis of [0, 1, 2]) {
    const extent = bounds.max[axis] - bounds.min[axis];
    assert.ok(extent > 0.995 && extent <= 1.0000001, `axis ${axis} measured ${extent}`);
  }
});

test('the size tolerance is 0.5 cm or 0.5 %, whichever is larger', () => {
  assert.equal(allowedDeviationCm(40), 0.5);
  assert.equal(allowedDeviationCm(300), 1.5);
  const report = { widthCm: 219.9, heightCm: 79.6, depthCm: 102 };
  const checks = compareDimensions(report, { width: 219, height: 79, depth: 102 });
  assert.deepEqual(checks.map((check) => check.ok), [true, false, true]); // 0.9 of 1.1 allowed; 0.6 of 0.5 allowed; exact
});

test('prepare scales a draft of the wrong size to the measurements and stands it on the floor', async () => {
  const draft = await readGlbBytes(await tableGlb({ width: 120, depth: 80, height: 75 }));
  distort(draft, { scale: [3.7, 3.7, 3.7], translation: [5, -2, 9] });
  const dimensionsCm = { width: 120, depth: 80, height: 75 };
  const result = await prepareGlb({ bytes: await writeGlbBytes(draft), dimensionsCm });
  assert.equal(result.report.widthCm, 120);
  assert.equal(result.report.depthCm, 80);
  assert.equal(result.report.heightCm, 75);
  assert.equal(result.report.grounded, true);
  assert.deepEqual(errors(result.problems), []);
});

test('exact fit corrects wrong proportions; uniform fit keeps them and reports the miss', async () => {
  const draft = await readGlbBytes(await tableGlb({ width: 120, depth: 80, height: 75 }));
  distort(draft, { scale: [1, 1, 1.1] }); // an AI draft that guessed the depth 10 % too big
  const bytes = await writeGlbBytes(draft);
  const dimensionsCm = { width: 120, depth: 80, height: 75 };

  const exact = await prepareGlb({ bytes, dimensionsCm, fit: 'exact' });
  assert.deepEqual([exact.report.widthCm, exact.report.depthCm, exact.report.heightCm], [120, 80, 75]);
  assert.equal(exact.warnings.length, 1, 'a 10 % stretch deserves a "check it still looks right" warning');

  const uniform = await prepareGlb({ bytes, dimensionsCm, fit: 'uniform' });
  assert.ok(uniform.problems.some((problem) => problem.code === 'wrong-size'));
});

test('prepare refuses a draft that is turned the wrong way, and accepts it once turned back', async () => {
  const draft = await readGlbBytes(await tableGlb({ width: 220, depth: 95, height: 85 }));
  distort(draft, { rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] }); // 90 degrees about Y: width and depth swapped
  const bytes = await writeGlbBytes(draft);
  const dimensionsCm = { width: 220, depth: 95, height: 85 };
  await assert.rejects(prepareGlb({ bytes, dimensionsCm }), /turned the wrong way/);
  const fixed = await prepareGlb({ bytes, dimensionsCm, rotate: { y: 90 } });
  assert.deepEqual([fixed.report.widthCm, fixed.report.depthCm, fixed.report.heightCm], [220, 95, 85]);
  assert.equal(fixed.warnings.length, 0);
});

test('preparing an already prepared model changes nothing and does not nest wrappers', async () => {
  const dimensionsCm = { width: 120, depth: 80, height: 75 };
  const once = await prepareGlb({ bytes: await tableGlb(dimensionsCm), dimensionsCm });
  const twice = await prepareGlb({ bytes: once.bytes, dimensionsCm });
  assert.deepEqual([twice.report.widthCm, twice.report.depthCm, twice.report.heightCm], [120, 80, 75]);
  const names = (await readGlbBytes(twice.bytes)).getRoot().listNodes().map((node) => node.getName());
  assert.equal(names.filter((name) => name === 'ar_fit').length, 1);
  assert.equal(names.filter((name) => name === 'ar_orient').length, 1);
});

test('with only one measurement, prepare scales evenly', async () => {
  const result = await prepareGlb({ bytes: await tableGlb({ width: 120, depth: 80, height: 75 }), dimensionsCm: { width: 240 } });
  assert.deepEqual([result.report.widthCm, result.report.depthCm, result.report.heightCm], [240, 160, 150]);
});

test('heavy textures are shrunk until the file fits the 5 MB budget', async () => {
  const doc = await texturedCube({ size: 2048, textures: 4 });
  const bytes = await writeGlbBytes(doc);
  assert.ok(bytes.byteLength > RULES.maxBytes, 'the test draft must start over budget');
  const result = await prepareGlb({ bytes, dimensionsCm: { width: 100, depth: 100, height: 100 } });
  assert.ok(result.bytes.byteLength <= RULES.maxBytes, `still ${result.bytes.byteLength} bytes`);
  assert.ok(result.report.textures.every((texture) => texture.width <= 1024 && texture.mimeType === 'image/jpeg'));
  assert.deepEqual(errors(result.problems), []);
});

test('a see-through material keeps its alpha channel (PNG); everything else becomes JPEG', async () => {
  const doc = await texturedCube({ size: 256, textures: 2, alpha: true });
  const result = await prepareGlb({ bytes: await writeGlbBytes(doc) });
  const types = result.report.textures.map((texture) => texture.mimeType).sort();
  assert.deepEqual(types, ['image/jpeg', 'image/png']);
});

test('a mesh with too many triangles is simplified', async () => {
  const bytes = await writeGlbBytes(denseSphere(300));
  const result = await prepareGlb({ bytes, dimensionsCm: { width: 60, depth: 60, height: 60 } });
  assert.ok(result.before.triangles > 150_000);
  assert.ok(result.report.triangles <= RULES.maxTriangles, `still ${result.report.triangles} triangles`);
  assert.deepEqual([result.report.widthCm, result.report.depthCm, result.report.heightCm], [60, 60, 60]);
});

test('formats that phone AR viewers cannot open are converted away', async () => {
  const doc = await texturedCube({ size: 256, textures: 2 });
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp' }), quantize(), draco());
  const bytes = await writeGlbBytes(doc);
  const before = inspectDoc(await readGlbBytes(bytes), bytes.byteLength);
  assert.ok(before.extensionsRequired.includes('KHR_draco_mesh_compression'));
  assert.ok(before.extensionsRequired.includes('EXT_texture_webp'));
  assert.ok(errors(findProblems(before)).length > 0, 'the raw draft must be rejected');

  const result = await prepareGlb({ bytes });
  assert.deepEqual(result.report.extensionsRequired, []);
  assert.ok(result.report.textures.every((texture) => RULES.arSafeTextureTypes.includes(texture.mimeType)));
  assert.deepEqual(errors(result.problems), []);

  const withDraco = await prepareGlb({ bytes, draco: true });
  assert.deepEqual(withDraco.report.extensionsRequired, ['KHR_draco_mesh_compression']);
  assert.ok(withDraco.problems.some((problem) => problem.code === 'draco' && problem.level === 'warn'));
});

test('a baked-shadow map on a second UV set is dropped unless asked to keep it', async () => {
  const doc = await texturedCube({ size: 128, textures: 5, secondUv: true });
  const bytes = await writeGlbBytes(doc);
  assert.equal(inspectDoc(await readGlbBytes(bytes), bytes.byteLength).uvSets, 2);

  const safe = await prepareGlb({ bytes });
  assert.equal(safe.report.uvSets, 1);
  assert.ok(safe.notes.some((note) => /second UV set/.test(note)));

  const kept = await prepareGlb({ bytes, keepSecondUv: true });
  assert.equal(kept.report.uvSets, 2);
  assert.ok(kept.problems.some((problem) => problem.code === 'uv-sets'));
});

/* ------------------------------------------------------------ photo shapes */

const photo = (width, height, colour = '#2f6f8f') => sharp({ create: { width, height, channels: 3, background: colour } }).jpeg().toBuffer();

const SHAPE_CASES = [
  ['panel', { width: 70, depth: 3, height: 50 }, { frame: 4 }, [620, 420]],
  ['panel', { width: 120, depth: 2, height: 70 }, {}, [1200, 700]],
  ['panel', { width: 60, height: 160 }, { mirror: true }, null],
  ['rug', { width: 200, depth: 140, height: 1 }, {}, [1000, 700]],
  ['rug', { width: 160, depth: 160 }, { shape: 'round' }, [800, 800]],
  ['rug', { width: 240, depth: 160, height: 2 }, { shape: 'oval' }, [1200, 800]],
  ['box', { width: 60, depth: 68, height: 180 }, { corner: 2, handle: true }, [560, 1800]],
  ['box', { width: 60, depth: 58, height: 85 }, {}, [600, 850]],
  ['cylinder', { width: 50, depth: 50, height: 75 }, { profile: 'mesob' }, [1050, 1000]],
  ['cylinder', { width: 40, depth: 30, height: 25 }, { profile: 'basket', repeat: 1 }, [1100, 500]],
  ['cylinder', { width: 30, depth: 30, height: 40 }, { profile: '0.6,0 1,0.5 0.7,1' }, [700, 600]],
];

test('every photo shape comes out at exactly the requested size, AR-safe, small, with one JPEG texture', async () => {
  const covered = new Set();
  for (const [type, dims, options, size] of SHAPE_CASES) {
    covered.add(type);
    const label = `${type} ${JSON.stringify(dims)} ${JSON.stringify(options)}`;
    const made = await makeShape(type, dims, options, { photo: size ? await photo(...size) : undefined });
    const expected = made.dimensionsCm;
    const bytes = await writeGlbBytes(made.doc);
    const report = inspectDoc(await readGlbBytes(bytes), bytes.byteLength);
    assert.equal(report.widthCm, expected.width, label);
    assert.equal(report.depthCm, expected.depth, label);
    assert.equal(report.heightCm, expected.height, label);
    assert.equal(report.grounded, true, label);
    assert.deepEqual(findProblems(report, { dimensionsCm: expected }).filter((p) => p.level === 'error'), [], label);
    assert.ok(bytes.byteLength < RULES.maxBytes, `${label} is ${bytes.byteLength} bytes`);
    assert.deepEqual(report.extensionsUsed, [], `${label} uses no extensions`);
    assert.ok(report.uvSets <= 1, `${label} has one UV set`);
    for (const texture of report.textures) {
      assert.equal(texture.mimeType, 'image/jpeg', label);
      assert.ok(texture.width <= RULES.defaultTextureSize && texture.height <= RULES.defaultTextureSize, label);
      for (const side of [texture.width, texture.height]) assert.equal(Math.log2(side) % 1, 0, `${label}: ${side} px is a power of two`);
    }
    assert.equal(report.textures.length, size ? 1 : 0, label);
  }
  assert.deepEqual([...covered].sort(), [...SHAPE_NAMES].sort(), 'a shape has no size test');
});

test('a panel hangs with its back at -Z, the side model-viewer puts against the wall', async () => {
  const made = await makeShape('panel', { width: 70, depth: 3, height: 50 }, {}, { photo: await photo(700, 500) });
  assert.equal(made.placement, 'wall');
  const front = made.doc.getRoot().listNodes().find((node) => node.getName() === 'photo');
  const positions = front.getMesh().listPrimitives()[0].getAttribute('POSITION').getArray();
  for (let i = 2; i < positions.length; i += 3) assert.ok(Math.abs(positions[i] - 0.015) < 1e-6, 'the photo is on the front face, z = +depth/2');
});

test('photos are cropped to the real shape, and a mismatch over 5 % is reported', async () => {
  const fits = await preparePhoto(await photo(1400, 700), 2);
  assert.equal(fits.warning, null);
  assert.deepEqual([fits.width, fits.height], [1024, 512], 'power-of-two sides, longest side 1024');
  const off = await preparePhoto(await photo(1000, 1000), 1.4, { label: 'front photo' });
  assert.match(off.warning, /front photo is 1\.00:1 but the measurements make the face 1\.40:1 \(29 % apart\)/);
  const small = await preparePhoto(await photo(1000, 1000), 1.04);
  assert.equal(small.warning, null, '4 % is within tolerance');
  const tall = await preparePhoto(await photo(560, 1800), 0.31);
  assert.deepEqual([tall.width, tall.height], [256, 1024]);
});

test('photo shapes refuse nonsense instead of drawing it', async () => {
  const jpeg = await photo(400, 400);
  await assert.rejects(makeShape('panel', { width: 70, depth: 2, height: 50 }), /needs a photo/);
  await assert.rejects(makeShape('rug', { width: 200, depth: 140 }, { shape: 'round' }, { photo: jpeg }), /same width and depth/);
  await assert.rejects(makeShape('rug', { width: 2000, depth: 140 }, {}, { photo: jpeg }), /outside 20-600 cm/);
  await assert.rejects(makeShape('panel', { width: 20, height: 20 }, { frame: 10 }, { photo: jpeg }), /does not fit/);
  await assert.rejects(makeShape('box', { width: 60, depth: 60, height: 85 }, { doors: 2 }, { photo: jpeg }), /no option "doors"/);
  await assert.rejects(makeShape('cylinder', { width: 30, depth: 30, height: 30 }, { profile: 'teapot' }, { photo: jpeg }), /Profile "teapot"/);
  assert.deepEqual(parseProfile('0,0 2,1 1,3').points, [[0, 0], [1, 1 / 3], [0.5, 1]], 'custom profiles are scaled to the widest point');
});
