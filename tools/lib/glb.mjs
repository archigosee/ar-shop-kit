/**
 * Reading, measuring and preparing GLB files.
 *
 * "Prepare" is steps 3 and 4 of the research pipeline, done by code instead of by hand:
 *   scale the draft to the seller's real measurements, put it on the floor,
 *   then make it small enough for mobile data (under 5 MB).
 *
 * Axis convention (glTF and every AR viewer): 1 unit = 1 metre, +Y is up,
 * width = X, height = Y, depth = Z, and the front of the product faces +Z.
 */
import { Logger, NodeIO, Verbosity } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  cloneDocument,
  compressTexture,
  dedup,
  dequantize,
  draco,
  getGLPrimitiveCount,
  listTextureSlots,
  metalRough,
  prune,
  simplify,
  weld,
} from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { RULES, allowedDeviationCm, formatBytes } from './rules.mjs';

const FIT_NODE = 'ar_fit';
const ORIENT_NODE = 'ar_orient';
const AXES = ['x', 'y', 'z'];
const AXIS_LABEL = { x: 'width', y: 'height', z: 'depth' };

let ioPromise;

/** One shared reader/writer that understands Draco and Meshopt input. */
export function getIO() {
  ioPromise ??= (async () => {
    await MeshoptDecoder.ready;
    await MeshoptSimplifier.ready;
    return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
      'meshopt.decoder': MeshoptDecoder,
    });
  })();
  return ioPromise;
}

export async function readGlb(file) {
  const io = await getIO();
  const doc = await io.read(file);
  doc.setLogger(new Logger(Verbosity.ERROR));
  return doc;
}

export async function readGlbBytes(bytes) {
  const io = await getIO();
  const doc = await io.readBinary(bytes);
  doc.setLogger(new Logger(Verbosity.ERROR));
  return doc;
}

export async function writeGlbBytes(doc) {
  const io = await getIO();
  return io.writeBinary(doc);
}

function defaultScene(doc) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  if (!scene) throw new Error('This file has no scene, so there is nothing to show.');
  return scene;
}

/**
 * Exact bounding box of everything in the scene, in metres.
 * Every vertex is moved into world space first. (The library's own getBounds only
 * transforms box corners, which over-estimates rotated parts. For a product that
 * must be true to size, "roughly" is not good enough.)
 */
export function preciseBounds(scene) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const v = [0, 0, 0];
  scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      for (let i = 0, n = pos.getCount(); i < n; i++) {
        pos.getElement(i, v);
        const x = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12];
        const y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13];
        const z = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14];
        if (x < min[0]) min[0] = x;
        if (y < min[1]) min[1] = y;
        if (z < min[2]) min[2] = z;
        if (x > max[0]) max[0] = x;
        if (y > max[1]) max[1] = y;
        if (z > max[2]) max[2] = z;
      }
    }
  });
  if (!Number.isFinite(min[0])) throw new Error('This file has no geometry, so it has no size.');
  return { min, max };
}

const round1 = (n) => Math.round(n * 10) / 10;

/** Bounding box -> { widthCm, heightCm, depthCm } rounded to a millimetre. */
export function sizeCm(bounds) {
  return {
    widthCm: round1((bounds.max[0] - bounds.min[0]) * 100),
    heightCm: round1((bounds.max[1] - bounds.min[1]) * 100),
    depthCm: round1((bounds.max[2] - bounds.min[2]) * 100),
  };
}

function countTriangles(scene) {
  let triangles = 0;
  scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    for (const prim of mesh.listPrimitives()) {
      const mode = prim.getMode();
      if (mode === 4 || mode === 5 || mode === 6) triangles += getGLPrimitiveCount(prim);
    }
  });
  return triangles;
}

/**
 * Everything worth knowing about a model before it goes in front of a customer.
 * `bytes` is the size of the file on disk (or of the buffer about to be written).
 */
export function inspectDoc(doc, bytes) {
  const root = doc.getRoot();
  const scene = defaultScene(doc);
  const bounds = preciseBounds(scene);
  const size = sizeCm(bounds);

  let vertexColors = false;
  let morphTargets = false;
  let uvSets = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const semantics = prim.listSemantics();
      if (semantics.includes('COLOR_0')) vertexColors = true;
      if (prim.listTargets().length > 0) morphTargets = true;
      uvSets = Math.max(uvSets, semantics.filter((s) => s.startsWith('TEXCOORD_')).length);
    }
  }

  const textures = root.listTextures().map((texture) => {
    const dims = texture.getSize();
    return {
      name: texture.getName() || texture.getURI() || '(unnamed)',
      mimeType: texture.getMimeType(),
      width: dims ? dims[0] : null,
      height: dims ? dims[1] : null,
      bytes: texture.getImage()?.byteLength ?? 0,
      slots: listTextureSlots(texture),
    };
  });

  const materials = root.listMaterials();
  const centreX = (bounds.min[0] + bounds.max[0]) / 2;
  const centreZ = (bounds.min[2] + bounds.max[2]) / 2;

  return {
    bytes,
    ...size,
    bounds,
    /** True when the base sits on y = 0 and the model is centred, as AR viewers expect. */
    grounded: Math.abs(bounds.min[1]) < 0.001 && Math.abs(centreX) < 0.001 && Math.abs(centreZ) < 0.001,
    triangles: countTriangles(scene),
    meshes: root.listMeshes().length,
    materials: materials.length,
    alphaMaterials: materials.filter((m) => m.getAlphaMode() !== 'OPAQUE').length,
    textures,
    textureBytes: textures.reduce((sum, t) => sum + t.bytes, 0),
    extensionsUsed: root.listExtensionsUsed().map((e) => e.extensionName).sort(),
    extensionsRequired: root.listExtensionsRequired().map((e) => e.extensionName).sort(),
    animations: root.listAnimations().length,
    skins: root.listSkins().length,
    vertexColors,
    morphTargets,
    uvSets,
  };
}

export async function inspectFile(file) {
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(file);
  const doc = await readGlbBytes(new Uint8Array(bytes));
  return inspectDoc(doc, bytes.byteLength);
}

/**
 * Compare a model with the seller's measurements.
 * Returns one entry per measured axis: { axis, label, targetCm, actualCm, diffCm, allowedCm, ok }.
 */
export function compareDimensions(report, dimensionsCm) {
  const actual = { x: report.widthCm, y: report.heightCm, z: report.depthCm };
  const target = { x: dimensionsCm?.width, y: dimensionsCm?.height, z: dimensionsCm?.depth };
  return AXES.filter((axis) => typeof target[axis] === 'number').map((axis) => {
    const diffCm = round1(actual[axis] - target[axis]);
    const allowedCm = allowedDeviationCm(target[axis]);
    return {
      axis,
      label: AXIS_LABEL[axis],
      targetCm: target[axis],
      actualCm: actual[axis],
      diffCm,
      allowedCm,
      ok: Math.abs(actual[axis] - target[axis]) <= allowedCm + 1e-9,
    };
  });
}

/**
 * Turn an inspection into a list of problems.
 * level "error" = do not publish; "warn" = publish only if you know why it is fine.
 */
export function findProblems(report, { dimensionsCm } = {}) {
  const problems = [];
  const add = (level, code, message) => problems.push({ level, code, message });

  if (report.bytes > RULES.maxBytes) {
    add('error', 'too-big', `File is ${formatBytes(report.bytes)}; the limit is ${formatBytes(RULES.maxBytes)}. Run it through "prepare".`);
  }
  for (const check of compareDimensions(report, dimensionsCm)) {
    if (!check.ok) {
      add(
        'error',
        'wrong-size',
        `${check.label} is ${check.actualCm} cm in the model but ${check.targetCm} cm in the measurements (off by ${check.diffCm} cm, allowed ${round1(check.allowedCm)} cm).`,
      );
    }
  }
  if (!report.grounded) {
    add('warn', 'not-grounded', 'The model does not sit centred on the floor (y = 0). Run it through "prepare".');
  }
  if (report.triangles > RULES.maxTriangles) {
    add('error', 'too-many-triangles', `${report.triangles.toLocaleString('en')} triangles; cheap phones need under ${RULES.maxTriangles.toLocaleString('en')}. Run it through "prepare".`);
  }
  for (const name of report.extensionsRequired) {
    if (name === 'KHR_draco_mesh_compression') {
      add('warn', 'draco', 'Uses Draco compression. It works in the web viewer; Android Scene Viewer support is not confirmed. Test with the /lab/ page before relying on it.');
    } else if (!RULES.arSafeRequiredExtensions.includes(name)) {
      add('error', 'unsafe-extension', `Requires "${name}", which Android's Scene Viewer does not list as supported. Run it through "prepare".`);
    }
  }
  for (const texture of report.textures) {
    if (!RULES.arSafeTextureTypes.includes(texture.mimeType)) {
      add('error', 'texture-format', `Texture "${texture.name}" is ${texture.mimeType}; AR viewers need JPEG or PNG. Run it through "prepare".`);
    }
    if (texture.width > RULES.maxTextureSize || texture.height > RULES.maxTextureSize) {
      add('error', 'texture-size', `Texture "${texture.name}" is ${texture.width}x${texture.height}; the limit is ${RULES.maxTextureSize}. Run it through "prepare".`);
    }
  }
  if (report.uvSets > 1) {
    add('error', 'uv-sets', `Uses ${report.uvSets} UV sets; Scene Viewer allows 1 per mesh. Run it through "prepare".`);
  }
  if (report.materials > RULES.maxMaterials) {
    add('warn', 'many-materials', `${report.materials} materials; more than ${RULES.maxMaterials} is slow on cheap phones. Merge materials in Blender.`);
  }
  if (report.vertexColors) {
    add('warn', 'vertex-colors', 'Uses vertex colours, which Scene Viewer ignores. If the model has no textures it will look white in AR: bake the colours to a texture in Blender.');
  }
  if (report.morphTargets) {
    add('warn', 'morph-targets', 'Uses morph targets, which Scene Viewer does not support.');
  }
  return problems;
}

/* ------------------------------------------------------------------ prepare */

function quaternionFromDegrees({ x = 0, y = 0, z = 0 }) {
  // Rotate about X, then Y, then Z (fixed world axes): q = qz * qy * qx.
  const half = (deg) => (deg * Math.PI) / 360;
  const q = (ax, deg) => {
    const s = Math.sin(half(deg));
    const c = Math.cos(half(deg));
    return [ax === 0 ? s : 0, ax === 1 ? s : 0, ax === 2 ? s : 0, c];
  };
  const mul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  return mul(q(2, z), mul(q(1, y), q(0, x)));
}

/**
 * Wrap the whole scene in two nodes:
 *   ar_fit    (scale to the measurements, then move onto the floor)
 *     ar_orient (optional turn, for drafts that face the wrong way)
 *       ...the original model, untouched
 * Renderers multiply these matrices exactly, so a non-uniform stretch stays exact
 * even when parts inside the model are rotated.
 */
function wrapScene(doc, scene) {
  const roots = scene.listChildren();
  let fit = roots.length === 1 && roots[0].getName() === FIT_NODE ? roots[0] : null;
  let orient = fit?.listChildren().length === 1 && fit.listChildren()[0].getName() === ORIENT_NODE ? fit.listChildren()[0] : null;
  if (fit && orient) return { fit, orient, reused: true };

  fit = doc.createNode(FIT_NODE);
  orient = doc.createNode(ORIENT_NODE);
  for (const child of roots) {
    scene.removeChild(child);
    orient.addChild(child);
  }
  fit.addChild(orient);
  scene.addChild(fit);
  return { fit, orient, reused: false };
}

function removeIncompatibleEncodings(doc, notes) {
  const root = doc.getRoot();

  // Other scenes are never shown by a product viewer.
  const keep = defaultScene(doc);
  for (const scene of root.listScenes()) if (scene !== keep) scene.dispose();
  root.setDefaultScene(keep);

  for (const camera of root.listCameras()) camera.dispose();

  for (const extension of root.listExtensionsUsed()) {
    const name = extension.extensionName;
    if (name === 'KHR_draco_mesh_compression' || name === 'EXT_meshopt_compression') {
      extension.dispose(); // geometry was decoded on read; write it back plain
      notes.push(`Removed ${name} (decoded the geometry).`);
    } else if (name === 'KHR_lights_punctual') {
      extension.dispose(); // lamps exported from Blender would change how the product is lit
      notes.push('Removed lights that were exported with the model.');
    } else if (name === 'KHR_texture_basisu') {
      throw new Error('This file uses KTX2/Basis textures, which AR viewers on phones cannot open. Export it again with PNG or JPEG textures.');
    }
  }
}

/**
 * Scene Viewer allows one UV set per mesh. In practice the second set is almost always
 * used for one thing: a baked shadow (ambient occlusion) map. Drop that map, and the
 * second set goes with it when unused attributes are pruned. Anything else on a second
 * UV set cannot be fixed automatically.
 */
function dropSecondUvSet(doc, notes) {
  let dropped = 0;
  for (const material of doc.getRoot().listMaterials()) {
    const slots = [
      ['base colour', material.getBaseColorTexture(), material.getBaseColorTextureInfo()],
      ['normal', material.getNormalTexture(), material.getNormalTextureInfo()],
      ['emissive', material.getEmissiveTexture(), material.getEmissiveTextureInfo()],
      ['metal/roughness', material.getMetallicRoughnessTexture(), material.getMetallicRoughnessTextureInfo()],
    ];
    for (const [slot, texture, info] of slots) {
      if (texture && info && info.getTexCoord() > 0) {
        throw new Error(
          `Material "${material.getName()}" puts its ${slot} texture on a second UV set, which Android's Scene Viewer cannot show. ` +
            'Re-export from Blender with a single UV map, or pass --keep-uv2 to publish it anyway.',
        );
      }
    }
    if (material.getOcclusionTexture() && material.getOcclusionTextureInfo().getTexCoord() > 0) {
      material.setOcclusionTexture(null);
      dropped++;
    }
  }
  if (dropped > 0) {
    notes.push(`Removed ${dropped} baked-shadow (occlusion) map${dropped > 1 ? 's' : ''} that needed a second UV set; Scene Viewer allows one.`);
  }
}

function textureNeedsAlpha(doc, texture) {
  return doc
    .getRoot()
    .listMaterials()
    .some((material) => material.getBaseColorTexture() === texture && material.getAlphaMode() !== 'OPAQUE');
}

async function shrinkTextures(doc, { maxTexture, jpegQuality }) {
  for (const texture of doc.getRoot().listTextures()) {
    if (!texture.getImage()) continue;
    // Only a see-through material needs the alpha channel, and JPEG never had one.
    const keepAlpha = texture.getMimeType() !== 'image/jpeg' && textureNeedsAlpha(doc, texture);
    const dims = texture.getSize();
    const tooLarge = !dims || dims[0] > maxTexture || dims[1] > maxTexture;
    await compressTexture(texture, {
      encoder: sharp,
      targetFormat: keepAlpha ? 'png' : 'jpeg',
      // Passing "resize" forces a re-encode even when nothing shrinks, so only ask when needed.
      ...(tooLarge ? { resize: [maxTexture, maxTexture] } : {}),
      ...(keepAlpha ? {} : { quality: jpegQuality }),
      // The library keeps full colour detail for normal and roughness maps (they are data,
      // not pictures) and halves it for colour maps, which is what we want.
    });
  }
  // WebP/AVIF textures were converted above, so the extensions that declared them can go.
  for (const extension of doc.getRoot().listExtensionsUsed()) {
    if (extension.extensionName === 'EXT_texture_webp' || extension.extensionName === 'EXT_texture_avif') {
      extension.dispose();
    }
  }
}

/**
 * Prepare a draft model for publishing.
 *
 * @param {object} options
 * @param {Uint8Array} options.bytes        the draft GLB
 * @param {{width?:number,height?:number,depth?:number}} [options.dimensionsCm] the seller's measurements
 * @param {'exact'|'uniform'|'none'} [options.fit]  exact = stretch each axis to its measurement (default),
 *                                                  uniform = one scale factor, none = keep the draft's size
 * @param {{x?:number,y?:number,z?:number}} [options.rotate] degrees, applied before fitting
 * @param {number} [options.maxTexture]     longest texture side in pixels
 * @param {number} [options.maxTriangles]   simplify the mesh when it has more triangles than this
 * @param {boolean} [options.draco]         also Draco-compress the geometry (smaller, but see the /lab/ page)
 * @param {boolean} [options.keepSecondUv]  keep a second UV set and its baked-shadow map (see the /lab/ page)
 * @param {boolean} [options.force]         accept a draft whose proportions are far from the measurements
 * @returns {Promise<{bytes:Uint8Array, report:object, before:object, notes:string[], warnings:string[], settings:object}>}
 */
export async function prepareGlb({
  bytes,
  dimensionsCm = {},
  fit = 'exact',
  rotate = {},
  maxTexture = RULES.defaultTextureSize,
  maxTriangles = RULES.targetTriangles,
  jpegQuality = 82,
  draco: useDraco = false,
  keepSecondUv = false,
  force = false,
} = {}) {
  if (!['exact', 'uniform', 'none'].includes(fit)) throw new Error(`Unknown fit "${fit}". Use exact, uniform or none.`);
  const notes = [];
  const warnings = [];

  const doc = await readGlbBytes(bytes);
  const before = inspectDoc(doc, bytes.byteLength);
  const scene = defaultScene(doc);

  removeIncompatibleEncodings(doc, notes);
  await doc.transform(dequantize(), metalRough());
  for (const extension of doc.getRoot().listExtensionsUsed()) {
    if (extension.extensionName === 'KHR_mesh_quantization') extension.dispose();
  }
  if (!keepSecondUv) dropSecondUvSet(doc, notes);

  // 1. Orientation, then size.
  const { fit: fitNode, orient } = wrapScene(doc, scene);
  if (rotate.x || rotate.y || rotate.z) {
    orient.setRotation(quaternionFromDegrees(rotate));
    notes.push(`Turned the draft by x ${rotate.x || 0}, y ${rotate.y || 0}, z ${rotate.z || 0} degrees.`);
  }
  fitNode.setTranslation([0, 0, 0]);

  const target = { x: dimensionsCm.width, y: dimensionsCm.height, z: dimensionsCm.depth };
  const measured = AXES.filter((axis) => typeof target[axis] === 'number' && target[axis] > 0);
  if (fit !== 'none' && measured.length > 0) {
    const current = preciseBounds(scene);
    const ratio = {};
    for (const axis of measured) {
      const i = AXES.indexOf(axis);
      const extent = current.max[i] - current.min[i];
      if (extent <= 0) throw new Error(`The draft is flat along its ${AXIS_LABEL[axis]}; it cannot be scaled to ${target[axis]} cm.`);
      ratio[axis] = target[axis] / 100 / extent;
    }
    const values = measured.map((axis) => ratio[axis]);
    const stretch = Math.max(...values) / Math.min(...values);
    const uniform = Math.exp(values.reduce((sum, r) => sum + Math.log(r), 0) / values.length);
    const describe = measured.map((axis) => `${AXIS_LABEL[axis]} x${ratio[axis].toFixed(3)}`).join(', ');

    if (stretch > 1.25 && !force) {
      throw new Error(
        `The draft's shape is far from the measurements (${describe}). ` +
          'It is probably turned the wrong way (try --ry 90) or the measurements are in the wrong order. ' +
          'Use --force only if you are sure.',
      );
    }
    if (stretch > 1.08) {
      warnings.push(`The draft's proportions were off by ${Math.round((stretch - 1) * 100)}% (${describe}). Check that the result still looks like the product.`);
    }

    const existing = fitNode.getScale();
    const applied =
      fit === 'exact' && measured.length === 3 ? [ratio.x, ratio.y, ratio.z] : [uniform, uniform, uniform];
    fitNode.setScale([existing[0] * applied[0], existing[1] * applied[1], existing[2] * applied[2]]);
    notes.push(
      fit === 'exact' && measured.length === 3
        ? `Scaled to the measurements (${describe}).`
        : `Scaled by one factor, x${uniform.toFixed(3)}, from ${measured.map((a) => AXIS_LABEL[a]).join(' and ')}.`,
    );
  }

  // 2. Stand it on the floor, centred. AR viewers place the model's origin on the detected surface.
  const scaled = preciseBounds(scene);
  fitNode.setTranslation([
    -(scaled.min[0] + scaled.max[0]) / 2,
    -scaled.min[1],
    -(scaled.min[2] + scaled.max[2]) / 2,
  ]);

  // 3. Geometry: drop what phones do not need.
  await doc.transform(weld());
  const trianglesBefore = countTriangles(scene);
  if (trianglesBefore > maxTriangles) {
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: maxTriangles / trianglesBefore, error: 0.01 }));
    const trianglesAfter = countTriangles(scene);
    notes.push(`Simplified the mesh from ${trianglesBefore.toLocaleString('en')} to ${trianglesAfter.toLocaleString('en')} triangles.`);
    if (trianglesAfter > RULES.maxTriangles) {
      warnings.push(`Still ${trianglesAfter.toLocaleString('en')} triangles after simplifying. Reduce it further in Blender (Decimate).`);
    }
  }

  // 4. Textures: step down until the file fits the budget.
  const ladder = [
    { maxTexture, jpegQuality },
    { maxTexture: Math.max(256, Math.round(maxTexture / 2)), jpegQuality },
    { maxTexture: Math.max(256, Math.round(maxTexture / 4)), jpegQuality: Math.max(60, jpegQuality - 10) },
  ];
  let out;
  let settings;
  for (const step of ladder) {
    const candidate = cloneDocument(doc);
    candidate.setLogger(new Logger(Verbosity.ERROR));
    await shrinkTextures(candidate, step);
    await candidate.transform(prune(), dedup());
    if (useDraco) await candidate.transform(draco());
    out = await writeGlbBytes(candidate);
    settings = { ...step, draco: useDraco, fit };
    if (out.byteLength <= RULES.maxBytes) break;
  }
  if (settings.maxTexture !== maxTexture) {
    notes.push(`Textures reduced to ${settings.maxTexture}px to fit under ${formatBytes(RULES.maxBytes)}.`);
  }

  // 5. Check the file we are about to hand over, not the one we think we made.
  const report = inspectDoc(await readGlbBytes(out), out.byteLength);
  const problems = findProblems(report, { dimensionsCm: fit === 'none' ? undefined : dimensionsCm });
  return { bytes: out, report, before, notes, warnings, problems, settings };
}
