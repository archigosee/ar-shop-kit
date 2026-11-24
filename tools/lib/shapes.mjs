/**
 * Photo generators: a seller's photo + real measurements -> a true-size, AR-safe GLB, in seconds.
 *
 * These are the cheapest models in the kit, because "minutes per model" is the number the business
 * depends on. Each one is a simple shape with the seller's photo as its texture:
 *   panel     a flat rectangle, photo on the front: wall art, posters, mirrors, TV screens, clocks, doors
 *   rug       a thin floor slab, top-down photo on top: rectangular, round or oval
 *   box       a box, photo on the front: fridges, washing machines, stoves, speakers, cabinets
 *   cylinder  a turned (lathe) shape, photo wrapped round it: baskets, mesob, pots, vases, lamp bases
 *
 * Same space as the furniture generator: metres, +Y up, floor at y = 0, centred on x and z,
 * front faces +Z. Wall pieces have their back at -Z, which is the side model-viewer's
 * ar-placement="wall" puts against the wall. The outer box always equals width x depth x height.
 *
 * Profile kept AR-safe on purpose: one UV set, JPEG textures, no extensions.
 */
import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
import { FINISHES } from './furniture.mjs';
import { RULES } from './rules.mjs';

/* ------------------------------------------------------------------- photos */

/** How far a photo's shape may differ from the real face before we warn (5 %). */
export const ASPECT_WARN = 0.05;

const pow2 = (value, max) => Math.min(max, Math.max(64, 2 ** Math.round(Math.log2(value))));

/**
 * Turn a seller's photo into a texture for a face of known real shape.
 * The photo is cropped (centred) to the face's width/height ratio, so the picture is not stretched,
 * then resized to power-of-two sides no larger than RULES.defaultTextureSize, as JPEG.
 * @param {string|Buffer} input   a file path or image bytes (JPEG, PNG, WebP, SVG...)
 * @param {number} faceAspect     real width / real height of the face the photo goes on
 * @returns {Promise<{bytes: Buffer, width: number, height: number, photoAspect: number, warning: string|null, average: number[]}>}
 */
export async function preparePhoto(input, faceAspect, { maxSize = RULES.defaultTextureSize, label = 'photo' } = {}) {
  const image = sharp(input, { failOn: 'none' }).rotate(); // rotate() applies the phone's EXIF orientation
  const meta = await image.metadata();
  const swap = (meta.orientation ?? 1) >= 5;
  const w = swap ? meta.height : meta.width;
  const h = swap ? meta.width : meta.height;
  if (!w || !h) throw new Error(`Cannot read the ${label}: is it an image file?`);
  const photoAspect = w / h;
  const off = Math.abs(photoAspect / faceAspect - 1);
  const warning =
    off > ASPECT_WARN
      ? `The ${label} is ${photoAspect.toFixed(2)}:1 but the measurements make the face ${faceAspect.toFixed(2)}:1 ` +
        `(${Math.round(off * 100)} % apart). It was cropped to fit. Check the measurements, and that the photo was taken straight on.`
      : null;

  // Crop the centre of the photo to the face's shape.
  let cropW = w;
  let cropH = h;
  if (photoAspect > faceAspect) cropW = Math.max(1, Math.round(h * faceAspect));
  else cropH = Math.max(1, Math.round(w / faceAspect));
  const left = Math.floor((w - cropW) / 2);
  const top = Math.floor((h - cropH) / 2);

  // Power-of-two sides keep old phones happy; the UVs stretch it back to the real shape.
  const width = faceAspect >= 1 ? pow2(maxSize, maxSize) : pow2(maxSize * faceAspect, maxSize);
  const height = faceAspect >= 1 ? pow2(maxSize / faceAspect, maxSize) : pow2(maxSize, maxSize);
  const cropped = await image.extract({ left, top, width: cropW, height: cropH }).toBuffer();
  const bytes = await sharp(cropped).resize(width, height, { fit: 'fill' }).flatten({ background: '#ffffff' }).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  const { channels } = await sharp(bytes).stats();
  const average = channels.slice(0, 3).map((c) => c.mean / 255);
  return { bytes, width, height, photoAspect, warning, average };
}

/* ---------------------------------------------------------------- materials */

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexToSrgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** A finish name from furniture.mjs, or "#rrggbb". */
function look(name) {
  if (/^#[0-9a-f]{6}$/i.test(name)) return { color: name, roughness: 0.6 };
  const found = FINISHES[name];
  if (!found) throw new Error(`Unknown finish "${name}". Choose one of: ${Object.keys(FINISHES).join(', ')}, or a colour like #e8e4dc.`);
  return found;
}

/* ------------------------------------------------------------------ builder */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

/** Triangles with UVs, grouped by material. */
class Mesh {
  constructor() {
    this.parts = new Map();
  }

  part(material) {
    if (!this.parts.has(material)) this.parts.set(material, { positions: [], normals: [], uvs: [], indices: [] });
    return this.parts.get(material);
  }

  vertex(material, p, n, uv) {
    const g = this.part(material);
    g.positions.push(p[0], p[1], p[2]);
    g.normals.push(n[0], n[1], n[2]);
    g.uvs.push(uv[0], uv[1]);
    return g.positions.length / 3 - 1;
  }

  /** A flat polygon (convex), facing `outward`. `uvs` default to 0. */
  face(material, points, outward, uvs = points.map(() => [0, 0])) {
    let pts = points;
    let tex = uvs;
    const n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    if (dot(n, outward) < 0) {
      pts = [...pts].reverse();
      tex = [...tex].reverse();
    }
    const normal = unit(outward);
    const ids = pts.map((p, i) => this.vertex(material, p, normal, tex[i]));
    const g = this.part(material);
    for (let i = 1; i < ids.length - 1; i++) g.indices.push(ids[0], ids[i], ids[i + 1]);
  }

  /** An axis-aligned box without its front (+Z) face when `skipFront`. */
  box(material, x, y, z, { skipFront = false } = {}) {
    const corners = (axis, sign) => {
      const [u, v] = [0, 1, 2].filter((i) => i !== axis);
      const lo = [x[0], y[0], z[0]];
      const hi = [x[1], y[1], z[1]];
      return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => {
        const p = [0, 0, 0];
        p[axis] = sign > 0 ? hi[axis] : lo[axis];
        p[u] = a ? hi[u] : lo[u];
        p[v] = b ? hi[v] : lo[v];
        return p;
      });
    };
    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [-1, 1]) {
        if (skipFront && axis === 2 && sign > 0) continue;
        const out = [0, 0, 0];
        out[axis] = sign;
        this.face(material, corners(axis, sign), out);
      }
    }
  }
}

/** Front-facing quad in the plane z = `z`, with the photo mapped so its top is at y1. */
function photoQuad(mesh, material, x0, x1, y0, y1, z) {
  mesh.face(material, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], [[0, 1], [1, 1], [1, 0], [0, 0]]);
}

/* ---------------------------------------------------------------- the shapes */

const PROFILES = Object.freeze({
  // [radius as a fraction of the widest point, height as a fraction of the total], bottom to top.
  basket: { open: true, points: [[0.78, 0], [0.84, 0.06], [0.92, 0.5], [1, 1]] },
  mesob: {
    open: false,
    points: [[0.55, 0], [0.6, 0.03], [0.42, 0.12], [0.3, 0.28], [0.5, 0.36], [0.92, 0.46], [1, 0.53], [0.94, 0.59], [0.7, 0.74], [0.36, 0.89], [0.12, 0.97], [0, 1]],
  },
  pot: { open: true, points: [[0.55, 0], [0.84, 0.18], [1, 0.48], [0.88, 0.78], [0.62, 0.92], [0.68, 1]] },
  vase: { open: true, points: [[0.5, 0], [0.88, 0.22], [1, 0.42], [0.62, 0.72], [0.34, 0.88], [0.46, 1]] },
});

/** "0.5,0 1,0.4 0.6,1" -> { open, points } scaled so the widest radius is 1 and the height runs 0..1. */
export function parseProfile(value) {
  if (PROFILES[value]) return PROFILES[value];
  const points = String(value)
    .trim()
    .split(/\s+|;/)
    .filter(Boolean)
    .map((pair) => pair.split(',').map(Number));
  if (points.length < 2 || points.some((p) => p.length !== 2 || !p.every(Number.isFinite) || p[0] < 0)) {
    throw new Error(`Profile "${value}" is not ${Object.keys(PROFILES).join(', ')} or a list like "0.6,0 1,0.5 0.7,1" (radius,height pairs, bottom to top).`);
  }
  const maxR = Math.max(...points.map((p) => p[0]));
  const minY = Math.min(...points.map((p) => p[1]));
  const maxY = Math.max(...points.map((p) => p[1]));
  if (!(maxR > 0) || !(maxY > minY)) throw new Error(`Profile "${value}" has no width or no height.`);
  const scaled = points.map(([r, y]) => [r / maxR, (y - minY) / (maxY - minY)]);
  return { open: scaled[scaled.length - 1][0] > 0, points: scaled };
}

/**
 * Each entry: what it is for, the sizes that make sense (cm), option defaults, the face the photo
 * goes on (to crop the photo to the right shape), and a `build`.
 */
export const SHAPES = Object.freeze({
  panel: {
    label: 'Flat picture with real size: wall art, poster, mirror, TV screen, clock, door. Hangs on a wall.',
    limitsCm: { width: [5, 400], depth: [1, 15], height: [5, 300] },
    defaultsCm: { depth: 2 },
    placement: 'wall',
    defaults: { frame: 0, frameFinish: 'black', finish: 'white', mirror: false },
    photoAspect: ({ W, H }, o) => (W - 2 * (o.frame / 100)) / (H - 2 * (o.frame / 100)),
    needsPhoto: (o) => !o.mirror,
    check({ W, H }, o) {
      if (!(o.frame >= 0) || (o.frame / 100) * 2 >= Math.min(W, H)) {
        throw new Error(`A ${o.frame} cm frame does not fit on a ${Math.round(W * 100)} x ${Math.round(H * 100)} cm panel.`);
      }
    },
    build(mesh, { W, D, H }, o) {
      const f = o.frame / 100;
      const front = o.mirror ? 'mirror' : 'photo';
      if (f > 0) {
        // Frame: the whole block in the frame's finish, the picture set 5 mm into its front.
        const recess = Math.min(0.005, D * 0.4);
        const zf = D / 2;
        const zp = zf - recess;
        mesh.box('frame', [-W / 2, W / 2], [0, H], [-D / 2, zf], { skipFront: true });
        const ix = [-W / 2 + f, W / 2 - f];
        const iy = [f, H - f];
        // Front of the frame: four bands round the opening.
        mesh.face('frame', [[-W / 2, 0, zf], [W / 2, 0, zf], [ix[1], iy[0], zf], [ix[0], iy[0], zf]], [0, 0, 1]);
        mesh.face('frame', [[ix[0], iy[1], zf], [ix[1], iy[1], zf], [W / 2, H, zf], [-W / 2, H, zf]], [0, 0, 1]);
        mesh.face('frame', [[-W / 2, 0, zf], [ix[0], iy[0], zf], [ix[0], iy[1], zf], [-W / 2, H, zf]], [0, 0, 1]);
        mesh.face('frame', [[ix[1], iy[0], zf], [W / 2, 0, zf], [W / 2, H, zf], [ix[1], iy[1], zf]], [0, 0, 1]);
        // Inside edges of the opening, down to the picture.
        mesh.face('frame', [[ix[0], iy[0], zp], [ix[1], iy[0], zp], [ix[1], iy[0], zf], [ix[0], iy[0], zf]], [0, 1, 0]);
        mesh.face('frame', [[ix[0], iy[1], zp], [ix[1], iy[1], zp], [ix[1], iy[1], zf], [ix[0], iy[1], zf]], [0, -1, 0]);
        mesh.face('frame', [[ix[0], iy[0], zp], [ix[0], iy[1], zp], [ix[0], iy[1], zf], [ix[0], iy[0], zf]], [1, 0, 0]);
        mesh.face('frame', [[ix[1], iy[0], zp], [ix[1], iy[1], zp], [ix[1], iy[1], zf], [ix[1], iy[0], zf]], [-1, 0, 0]);
        photoQuad(mesh, front, ix[0], ix[1], iy[0], iy[1], zp);
      } else {
        mesh.box('back', [-W / 2, W / 2], [0, H], [-D / 2, D / 2], { skipFront: true });
        photoQuad(mesh, front, -W / 2, W / 2, 0, H, D / 2);
      }
    },
  },

  rug: {
    label: 'Rug or mat: a thin slab on the floor with a top-down photo. Rectangular, round or oval.',
    limitsCm: { width: [20, 600], depth: [20, 600], height: [1, 5] },
    defaultsCm: { height: 1 },
    placement: 'floor',
    defaults: { shape: 'rect' },
    photoAspect: ({ W, D }) => W / D,
    needsPhoto: () => true,
    build(mesh, { W, D, H }, o) {
      if (!['rect', 'round', 'oval'].includes(o.shape)) throw new Error('--shape must be rect, round or oval.');
      if (o.shape === 'round' && Math.abs(W - D) > 0.005) throw new Error('A round rug has the same width and depth. Use --shape oval.');
      // Top: photo seen from above, image top towards the back (-Z).
      const uv = ([x, , z]) => [(x + W / 2) / W, (z + D / 2) / D];
      if (o.shape === 'rect') {
        const top = [[-W / 2, H, -D / 2], [W / 2, H, -D / 2], [W / 2, H, D / 2], [-W / 2, H, D / 2]];
        mesh.face('photo', top, [0, 1, 0], top.map(uv));
        mesh.box('edge', [-W / 2, W / 2], [0, H - 0.0005], [-D / 2, D / 2]);
        return;
      }
      const segments = 64;
      const ring = (y) => Array.from({ length: segments }, (_, i) => {
        const a = (i / segments) * Math.PI * 2;
        return [Math.cos(a) * (W / 2), y, Math.sin(a) * (D / 2)];
      });
      const top = ring(H);
      const bottom = ring(0);
      const centre = [0, H, 0];
      for (let i = 0; i < segments; i++) {
        const a = top[i];
        const b = top[(i + 1) % segments];
        mesh.face('photo', [centre, b, a], [0, 1, 0], [uv(centre), uv(b), uv(a)]);
        mesh.face('edge', [[0, 0, 0], bottom[i], bottom[(i + 1) % segments]], [0, -1, 0]);
        const mid = (i + 0.5) / segments * Math.PI * 2;
        mesh.face('edge', [bottom[i], bottom[(i + 1) % segments], [b[0], H, b[2]], [a[0], H, a[2]]], [Math.cos(mid) / W, 0, Math.sin(mid) / D]);
      }
    },
  },

  box: {
    label: 'Box with a photo on its front: fridge, washing machine, stove, speaker, cabinet. Depth includes the handle.',
    limitsCm: { width: [10, 300], depth: [10, 200], height: [10, 250] },
    defaultsCm: {},
    placement: 'floor',
    defaults: { finish: 'white', corner: 0, handle: false, handleFinish: 'steel' },
    photoAspect: ({ W, H }, o) => (W - 2 * (o.corner / 100)) / H,
    needsPhoto: () => true,
    build(mesh, { W, D, H }, o) {
      const handleDepth = o.handle ? Math.min(0.035, D * 0.2) : 0;
      const zb = -D / 2;
      const zf = D / 2 - handleDepth; // the front of the body
      const r = Math.min(o.corner / 100, W / 4, (zf - zb) / 4);
      // Footprint seen from above, counter-clockwise, rounded on the four vertical edges.
      const outline = [];
      const arc = (cx, cz, from) => {
        const steps = r > 0 ? 6 : 0;
        for (let i = 0; i <= steps; i++) {
          const a = from + (i / (steps || 1)) * (Math.PI / 2);
          outline.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
          if (steps === 0) break;
        }
      };
      arc(W / 2 - r, zf - r, 0); // front right
      arc(-W / 2 + r, zf - r, Math.PI / 2); // front left
      arc(-W / 2 + r, zb + r, Math.PI); // back left
      arc(W / 2 - r, zb + r, (3 * Math.PI) / 2); // back right
      const pts = outline.filter((p, i) => i === 0 || Math.hypot(p[0] - outline[i - 1][0], p[1] - outline[i - 1][1]) > 1e-9);
      // Sides: the straight front edge carries the photo, everything else the finish.
      for (let i = 0; i < pts.length; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[(i + 1) % pts.length];
        if (Math.abs(z0 - zf) < 1e-9 && Math.abs(z1 - zf) < 1e-9) {
          photoQuad(mesh, 'photo', Math.min(x0, x1), Math.max(x0, x1), 0, H, zf);
          continue;
        }
        const out = [z1 - z0, 0, -(x1 - x0)];
        mesh.face('body', [[x0, 0, z0], [x1, 0, z1], [x1, H, z1], [x0, H, z0]], dot(out, [(x0 + x1) / 2, 0, (z0 + z1) / 2 - (zf + zb) / 2]) >= 0 ? out : out.map((v) => -v));
      }
      mesh.face('body', pts.map(([x, z]) => [x, H, z]), [0, 1, 0]);
      mesh.face('body', pts.map(([x, z]) => [x, 0, z]), [0, -1, 0]);
      if (o.handle) {
        // A vertical bar handle near the right edge, in the top half (the fridge-door place).
        const hw = 0.022;
        const hx = W / 2 - Math.max(r, 0.03) - 0.04;
        mesh.box('handle', [hx - hw / 2, hx + hw / 2], [H * 0.5, H * 0.82], [zf, D / 2]);
      }
    },
  },

  cylinder: {
    label: 'Turned shape with a photo wrapped round it: basket, mesob, pot, vase, lamp base. Width and depth are the widest diameters.',
    limitsCm: { width: [3, 200], depth: [3, 200], height: [3, 250] },
    defaultsCm: {},
    placement: 'floor',
    defaults: { profile: 'basket', repeat: 2, finish: '' },
    photoAspect: ({ W, D, H }, o) => (Math.PI * ((W + D) / 2)) / o.repeat / H,
    needsPhoto: () => true,
    build(mesh, { W, D, H }, o) {
      const profile = parseProfile(o.profile);
      const repeat = Math.max(1, Math.round(o.repeat));
      const segments = 48; // a multiple of 4, so the widest points land exactly on the box sides
      const material = profile.open ? 'photoTwoSided' : 'photo';
      const pts = profile.points;
      // Smooth normals from the profile: perpendicular to the neighbouring segments, in unit space.
      const segNormal = (a, b) => {
        const dr = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dr, dy) || 1;
        return [dy / len, -dr / len];
      };
      const normals = pts.map((p, i) => {
        const n0 = i > 0 ? segNormal(pts[i - 1], p) : null;
        const n1 = i < pts.length - 1 ? segNormal(p, pts[i + 1]) : null;
        const sum = [(n0?.[0] ?? 0) + (n1?.[0] ?? 0), (n0?.[1] ?? 0) + (n1?.[1] ?? 0)];
        const len = Math.hypot(sum[0], sum[1]) || 1;
        return [sum[0] / len, sum[1] / len];
      });
      const g = mesh.part(material);
      const columns = segments + 1; // the seam is duplicated so the photo wraps cleanly
      const first = g.positions.length / 3;
      for (let i = 0; i < pts.length; i++) {
        const [r, y] = pts[i];
        const [nr, ny] = normals[i];
        for (let j = 0; j < columns; j++) {
          const a = (j / segments) * Math.PI * 2;
          const c = Math.cos(a);
          const s = Math.sin(a);
          const n = unit([(nr * c) / (W / 2), ny / H, (nr * s) / (D / 2)]);
          mesh.vertex(material, [c * r * (W / 2), y * H, s * r * (D / 2)], n, [(j / segments) * repeat, 1 - y]);
        }
      }
      for (let i = 0; i < pts.length - 1; i++) {
        for (let j = 0; j < segments; j++) {
          const a = first + i * columns + j;
          const b = a + columns;
          // Counter-clockwise seen from outside (angle grows from +X towards +Z).
          g.indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      const cap = (index, y, outward) => {
        const r = pts[index][0];
        if (r <= 0) return;
        const ring = Array.from({ length: segments }, (_, j) => {
          const a = (j / segments) * Math.PI * 2;
          return [Math.cos(a) * r * (W / 2), y * H, Math.sin(a) * r * (D / 2)];
        });
        mesh.face('inside', ring, outward);
      };
      cap(0, 0, [0, -1, 0]);
      if (profile.open) cap(0, 0.002, [0, 1, 0]); // the floor of an open basket, seen from inside
      else cap(pts.length - 1, 1, [0, 1, 0]);
    },
  },
});

export const SHAPE_NAMES = Object.freeze(Object.keys(SHAPES));

/** Fill in the thin dimension a shape does not need (a panel's depth, a rug's height). */
export function shapeDimensions(type, dimensionsCm) {
  const spec = SHAPES[type];
  if (!spec) throw new Error(`Unknown shape "${type}". Choose one of: ${SHAPE_NAMES.join(', ')}.`);
  return { ...spec.defaultsCm, ...dimensionsCm };
}

/**
 * Build a photo model.
 * @param {string} type                 a key of SHAPES
 * @param {{width:number,depth:number,height:number}} dimensionsCm  (a panel's depth and a rug's height may be left out)
 * @param {object} [options]            see SHAPES[type].defaults
 * @param {{photo?: string|Buffer, maxTexture?: number}} [input]
 * @returns {Promise<{doc: Document, dimensionsCm: object, options: object, triangles: number, warnings: string[], placement: string}>}
 */
export async function makeShape(type, dimensionsCm, options = {}, { photo, maxTexture = RULES.defaultTextureSize } = {}) {
  const spec = SHAPES[type];
  if (!spec) throw new Error(`Unknown shape "${type}". Choose one of: ${SHAPE_NAMES.join(', ')}.`);
  const dims = shapeDimensions(type, dimensionsCm);
  for (const key of ['width', 'depth', 'height']) {
    const value = dims[key];
    const [lo, hi] = spec.limitsCm[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Missing ${key} (cm) for the ${type}.`);
    if (value < lo || value > hi) throw new Error(`A ${type} with ${key} ${value} cm is outside ${lo}-${hi} cm. Check the measurement (and that it is in cm).`);
  }
  const unknown = Object.keys(options).filter((key) => !(key in spec.defaults));
  if (unknown.length) throw new Error(`The ${type} has no option "${unknown[0]}". It takes: ${Object.keys(spec.defaults).join(', ')}.`);
  const o = { ...spec.defaults, ...options };
  const size = { W: dims.width / 100, D: dims.depth / 100, H: dims.height / 100 };

  spec.check?.(size, o);
  if (type === 'cylinder') parseProfile(o.profile); // a bad profile is reported before the photo is touched

  const warnings = [];
  let texture = null;
  if (spec.needsPhoto(o)) {
    if (!photo) throw new Error(`A ${type} needs a photo (--photo <file>): it is what the customer sees.`);
    texture = await preparePhoto(photo, spec.photoAspect(size, o), { maxSize: maxTexture });
    if (texture.warning) warnings.push(texture.warning);
  }

  const mesh = new Mesh();
  spec.build(mesh, size, o);

  // Self-check: the outer box of what we drew must be exactly the measurements.
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const part of mesh.parts.values()) {
    for (let i = 0; i < part.positions.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], part.positions[i + a]);
        max[a] = Math.max(max[a], part.positions[i + a]);
      }
    }
  }
  const expected = { min: [-size.W / 2, 0, -size.D / 2], max: [size.W / 2, size.H, size.D / 2] };
  for (let a = 0; a < 3; a++) {
    if (Math.abs(min[a] - expected.min[a]) > 5e-5 || Math.abs(max[a] - expected.max[a]) > 5e-5) {
      throw new Error(
        `Generator bug: the ${type} came out ${((max[0] - min[0]) * 100).toFixed(2)} x ${((max[2] - min[2]) * 100).toFixed(2)} x ${((max[1] - min[1]) * 100).toFixed(2)} cm ` +
          `instead of ${dims.width} x ${dims.depth} x ${dims.height} cm. Nothing was written.`,
      );
    }
  }

  // Materials: the photo, and plain colours picked to go with it.
  const photoTint = texture ? '#' + texture.average.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('') : '#cccccc';
  const plain = {
    frame: look(o.frameFinish ?? 'black'),
    back: look(o.finish || 'white'),
    body: look(o.finish || 'white'),
    handle: look(o.handleFinish ?? 'steel'),
    edge: { color: photoTint, roughness: 0.95 },
    inside: { color: o.finish ? look(o.finish).color : photoTint, roughness: 0.9 },
    mirror: { color: '#dfe3e6', roughness: 0.04, metallic: 1 },
  };

  const doc = new Document();
  doc.getRoot().getAsset().generator = `ar-shop-kit ${type} generator`;
  const buffer = doc.createBuffer();
  const scene = doc.createScene(type);
  doc.getRoot().setDefaultScene(scene);
  const image = texture ? doc.createTexture('photo').setImage(new Uint8Array(texture.bytes)).setMimeType('image/jpeg').setURI('photo.jpg') : null;
  let triangles = 0;
  for (const [name, part] of mesh.parts) {
    const material = doc.createMaterial(name);
    if (name === 'photo' || name === 'photoTwoSided') {
      material.setBaseColorTexture(image).setRoughnessFactor(0.85).setMetallicFactor(0).setDoubleSided(name === 'photoTwoSided');
    } else {
      const spec2 = plain[name];
      const srgb = hexToSrgb(spec2.color);
      material
        .setBaseColorFactor([...srgb.map(toLinear), 1])
        .setRoughnessFactor(spec2.roughness ?? 0.6)
        .setMetallicFactor(spec2.metallic ?? 0)
        .setDoubleSided(name === 'inside');
    }
    const vertexCount = part.positions.length / 3;
    const primitive = doc
      .createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(part.positions)).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(part.normals)).setBuffer(buffer))
      .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(part.uvs)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(vertexCount > 65535 ? new Uint32Array(part.indices) : new Uint16Array(part.indices)).setBuffer(buffer))
      .setMaterial(material);
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
    triangles += part.indices.length / 3;
  }
  return { doc, dimensionsCm: dims, options: o, triangles, warnings, placement: spec.placement };
}
