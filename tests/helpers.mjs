/** Shared test helpers: tiny hand-made models, and throw-away project folders. */
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
import { makeFurniture } from '../tools/lib/furniture.mjs';
import { writeGlbBytes } from '../tools/lib/glb.mjs';
import { DIRS } from '../tools/lib/paths.mjs';

/** A generated table, as GLB bytes. Exactly width x depth x height cm. */
export async function tableGlb(dimensionsCm = { width: 120, depth: 80, height: 75 }) {
  return writeGlbBytes(makeFurniture('table', dimensionsCm).doc);
}

/** Wrap a document's scene in a node with the given transform: how a careless draft arrives. */
export function distort(doc, { scale = [1, 1, 1], translation = [0, 0, 0], rotation = [0, 0, 0, 1] }) {
  const scene = doc.getRoot().getDefaultScene();
  const wrapper = doc.createNode('draft').setScale(scale).setTranslation(translation).setRotation(rotation);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    wrapper.addChild(child);
  }
  scene.addChild(wrapper);
  return doc;
}

const BOX = {
  // 24 vertices: 4 per face, so every face has its own normal and UVs.
  faces: [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    [[-1, 0, 0], [0, 1, 0], [0, 0, -1]],
    [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ],
};

/**
 * A 1 m cube with UVs and `textures` noise images of `size` pixels:
 * the stand-in for a heavy photogrammetry or AI draft.
 */
export async function texturedCube({ size = 1024, textures = 1, mimeType = 'image/png', alpha = false, secondUv = false } = {}) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  for (const [n, u, v] of BOX.faces) {
    const base = positions.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      positions.push(...[0, 1, 2].map((i) => 0.5 * (n[i] + su * u[i] + sv * v[i])));
      normals.push(...n);
      uvs.push((su + 1) / 2, (sv + 1) / 2);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const material = doc.createMaterial('noise');
  const slots = ['setBaseColorTexture', 'setNormalTexture', 'setMetallicRoughnessTexture', 'setEmissiveTexture', 'setOcclusionTexture'];
  for (let i = 0; i < textures; i++) {
    const channels = alpha && i === 0 ? 4 : 3;
    let image = sharp({ create: { width: size, height: size, channels, background: { r: 128, g: 128, b: 128, alpha: 0.5 }, noise: { type: 'gaussian', mean: 128, sigma: 50 } } });
    image = mimeType === 'image/webp' ? image.webp({ quality: 90 }) : mimeType === 'image/jpeg' ? image.jpeg({ quality: 95 }) : image.png({ compressionLevel: 1 });
    const texture = doc.createTexture(`noise-${i}`).setMimeType(alpha && i === 0 && mimeType === 'image/jpeg' ? 'image/png' : mimeType).setImage(new Uint8Array(await image.toBuffer()));
    material[slots[i]](texture);
  }
  if (alpha) material.setAlphaMode('BLEND');
  const primitive = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(positions)).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(normals)).setBuffer(buffer))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvs)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(indices)).setBuffer(buffer))
    .setMaterial(material);
  if (secondUv) {
    primitive.setAttribute('TEXCOORD_1', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvs)).setBuffer(buffer));
    if (material.getOcclusionTexture()) material.getOcclusionTextureInfo().setTexCoord(1);
  }
  const scene = doc.createScene('scene').addChild(doc.createNode('cube').setMesh(doc.createMesh('cube').addPrimitive(primitive)));
  doc.getRoot().setDefaultScene(scene);
  return doc;
}

/** A sphere with far too many triangles (segments x segments x 2). */
export function denseSphere(segments = 400, radius = 0.5) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const positions = [];
  const normals = [];
  const indices = [];
  for (let y = 0; y <= segments; y++) {
    const phi = (y / segments) * Math.PI;
    for (let x = 0; x <= segments; x++) {
      const theta = (x / segments) * Math.PI * 2;
      const n = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
      positions.push(n[0] * radius, n[1] * radius, n[2] * radius);
      normals.push(...n);
    }
  }
  const row = segments + 1;
  for (let y = 0; y < segments; y++) {
    for (let x = 0; x < segments; x++) {
      const a = y * row + x;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const primitive = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(positions)).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(normals)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(indices)).setBuffer(buffer))
    .setMaterial(doc.createMaterial('plain'));
  doc.getRoot().setDefaultScene(doc.createScene('scene').addChild(doc.createNode('sphere').setMesh(doc.createMesh('sphere').addPrimitive(primitive))));
  return doc;
}

/**
 * A throw-away project: its own data/, models/ and dist/, the real site/ templates.
 * Returns { dirs, cleanup, writeShop, writeModel }.
 */
export async function tempProject({ site = {} } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ar-kit-test-'));
  const dirs = {
    data: path.join(root, 'data'),
    shops: path.join(root, 'data', 'shops'),
    models: path.join(root, 'models'),
    modelSources: path.join(root, 'models', 'src'),
    posters: path.join(root, 'models', 'posters'),
    site: DIRS.site,
    dist: path.join(root, 'dist'),
    reports: path.join(root, 'reports'),
    var: path.join(root, 'var'),
  };
  for (const dir of [dirs.shops, dirs.models, dirs.posters, dirs.var]) await mkdir(dir, { recursive: true });
  await writeFile(
    path.join(dirs.data, 'site.json'),
    JSON.stringify({ brand: { en: 'Test Brand', am: 'ሙከራ' }, baseUrl: 'https://example.test', defaultLang: 'am', contact: { telegram: '' }, ...site }),
  );
  return {
    root,
    dirs,
    cleanup: () => rm(root, { recursive: true, force: true }),
    writeShop: (shop) => writeFile(path.join(dirs.shops, `${shop.id}.json`), JSON.stringify(shop, null, 2)),
    writeModel: (name, bytes) => writeFile(path.join(dirs.models, name), bytes),
    copyPoster: async (fromModel, toModel) => {
      for (const ext of ['webp', 'jpg']) {
        await cp(path.join(DIRS.posters, fromModel.replace(/\.glb$/, `.${ext}`)), path.join(dirs.posters, toModel.replace(/\.glb$/, `.${ext}`)));
      }
    },
  };
}

export const product = (overrides = {}) => ({
  code: 'abcde',
  name: { en: 'Test table', am: 'የሙከራ ጠረጴዛ' },
  dimensionsCm: { width: 120, depth: 80, height: 75 },
  model: 'table.glb',
  active: true,
  ...overrides,
});

export const shop = (overrides = {}) => ({
  id: 'test-shop',
  name: { en: 'Test Shop', am: 'የሙከራ ሱቅ' },
  defaultLang: 'am',
  active: true,
  products: [product()],
  ...overrides,
});
