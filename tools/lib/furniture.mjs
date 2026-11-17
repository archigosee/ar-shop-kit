/**
 * Parametric furniture: build a true-size GLB straight from measurements.
 *
 * This is the "manual modelling" route of the research pipeline for boxy items
 * (tables, shelves, wardrobes, beds), done in code instead of Blender. It suits
 * made-to-order workshops: type the measurements, get a model of a piece that
 * does not exist yet. The result is exact by construction - the outer box of the
 * model equals width x depth x height - and only a few KB.
 *
 * Space: metres, +Y up, floor at y = 0, centred on x and z, front faces +Z.
 */
import { Document } from '@gltf-transform/core';

/* ----------------------------------------------------------------- finishes */

/** Surface finishes. Colours are sRGB hex; glTF stores them linear, see toLinear(). */
export const FINISHES = Object.freeze({
  oak: { color: '#b38d60', roughness: 0.6, kind: 'wood' },
  wanza: { color: '#7a5338', roughness: 0.55, kind: 'wood' }, // Cordia africana, the classic Ethiopian furniture wood
  walnut: { color: '#5a3e2b', roughness: 0.55, kind: 'wood' },
  mahogany: { color: '#6d2e1f', roughness: 0.45, kind: 'wood' },
  white: { color: '#f1efe9', roughness: 0.4, kind: 'paint' },
  black: { color: '#232323', roughness: 0.45, kind: 'paint' },
  grey: { color: '#8b8d90', roughness: 0.95, kind: 'fabric' },
  beige: { color: '#cdbfa6', roughness: 0.95, kind: 'fabric' },
  green: { color: '#3f5c4c', roughness: 0.95, kind: 'fabric' },
  blue: { color: '#33485c', roughness: 0.95, kind: 'fabric' },
  mustard: { color: '#c2932f', roughness: 0.95, kind: 'fabric' },
  linen: { color: '#f4f1ea', roughness: 0.9, kind: 'fabric' },
  steel: { color: '#b4b7bb', roughness: 0.35, metallic: 1, kind: 'metal' },
  brass: { color: '#b38b4d', roughness: 0.3, metallic: 1, kind: 'metal' },
});

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexToLinear = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

function finish(name) {
  const found = FINISHES[name];
  if (!found) throw new Error(`Unknown finish "${name}". Choose one of: ${Object.keys(FINISHES).join(', ')}.`);
  return found;
}

/* ----------------------------------------------------------------- geometry */

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalize = (a) => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

/** Collects triangles per finish, so each finish becomes one mesh with one material. */
class Builder {
  constructor() {
    this.groups = new Map();
  }

  group(name) {
    finish(name);
    if (!this.groups.has(name)) this.groups.set(name, { positions: [], normals: [], indices: [] });
    return this.groups.get(name);
  }

  /** A flat polygon. Winding is fixed up so the face always points along `outward`. */
  face(name, points, outward) {
    const g = this.group(name);
    let pts = points;
    let n = normalize(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    if (dot(n, outward) < 0) {
      pts = [...pts].reverse();
      n = [-n[0], -n[1], -n[2]];
    }
    const base = g.positions.length / 3;
    for (const p of pts) {
      g.positions.push(p[0], p[1], p[2]);
      g.normals.push(n[0], n[1], n[2]);
    }
    for (let i = 1; i < pts.length - 1; i++) g.indices.push(base, base + i, base + i + 1);
  }

  /**
   * A box given by its min/max on each axis, with chamfered edges.
   * The chamfer never pushes anything outside the box, so sizes stay exact.
   */
  box({ x, y, z, finish: name, bevel = 0.003 }) {
    const lo = [x[0], y[0], z[0]];
    const hi = [x[1], y[1], z[1]];
    const half = [0, 1, 2].map((i) => (hi[i] - lo[i]) / 2);
    if (half.some((h) => !(h > 0))) throw new Error(`A part has no thickness: x ${x}, y ${y}, z ${z}.`);
    const centre = [0, 1, 2].map((i) => (hi[i] + lo[i]) / 2);
    const r = Math.min(bevel, Math.min(...half) * 0.45);
    // Point on the face that is perpendicular to `axis`, at the corner with signs `s`.
    const P = (axis, s) => [0, 1, 2].map((i) => centre[i] + s[i] * (i === axis ? half[i] : half[i] - r));
    const unit = (axis, sign) => [0, 1, 2].map((i) => (i === axis ? sign : 0));
    const loop = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

    for (let axis = 0; axis < 3; axis++) {
      const [u, v] = [0, 1, 2].filter((i) => i !== axis);
      for (const sign of [-1, 1]) {
        const pts = loop.map(([su, sv]) => {
          const s = [0, 0, 0];
          s[axis] = sign;
          s[u] = su;
          s[v] = sv;
          return P(axis, s);
        });
        this.face(name, pts, unit(axis, sign));
      }
    }
    if (r <= 0) return;

    for (const [i, j, k] of [[0, 1, 2], [0, 2, 1], [1, 2, 0]]) {
      for (const si of [-1, 1]) {
        for (const sj of [-1, 1]) {
          const s = (sk) => {
            const out = [0, 0, 0];
            out[i] = si;
            out[j] = sj;
            out[k] = sk;
            return out;
          };
          const outward = [0, 0, 0];
          outward[i] = si;
          outward[j] = sj;
          this.face(name, [P(i, s(-1)), P(j, s(-1)), P(j, s(1)), P(i, s(1))], outward);
        }
      }
    }
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const s = [sx, sy, sz];
          this.face(name, [P(0, s), P(1, s), P(2, s)], s);
        }
      }
    }
  }

  /** A cylinder along `axis` between `from` and `to`, centred at the two other coordinates. */
  cylinder({ axis = 'y', from, to, centre, radius, finish: name, segments = 20 }) {
    const g = this.group(name);
    const a = { x: 0, y: 1, z: 2 }[axis];
    const [u, v] = [0, 1, 2].filter((i) => i !== a);
    const point = (t, angle, rad) => {
      const p = [0, 0, 0];
      p[a] = t;
      p[u] = centre[0] + Math.cos(angle) * rad;
      p[v] = centre[1] + Math.sin(angle) * rad;
      return p;
    };
    // Side: one quad per segment, smooth normals.
    const base = g.positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const n = [0, 0, 0];
      n[u] = Math.cos(angle);
      n[v] = Math.sin(angle);
      for (const t of [from, to]) {
        const p = point(t, angle, radius);
        g.positions.push(p[0], p[1], p[2]);
        g.normals.push(n[0], n[1], n[2]);
      }
    }
    // Winding depends on the handedness of (u, v, a); test one triangle and flip if needed.
    const p0 = point(from, 0, radius);
    const p1 = point(to, 0, radius);
    const p2 = point(from, (1 / segments) * Math.PI * 2, radius);
    const outward = [0, 0, 0];
    outward[u] = 1;
    const flip = dot(cross(sub(p1, p0), sub(p2, p0)), outward) < 0;
    for (let i = 0; i < segments; i++) {
      const q = base + i * 2;
      if (flip) g.indices.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
      else g.indices.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
    // Caps.
    for (const [t, sign] of [[from, -1], [to, 1]]) {
      const ring = [];
      for (let i = 0; i < segments; i++) ring.push(point(t, (i / segments) * Math.PI * 2, radius));
      const out = [0, 0, 0];
      out[a] = sign;
      this.face(name, ring, out);
    }
  }
}

/* ---------------------------------------------------------------- furniture */

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
/** Depth of the dark strip behind doors (metres). */
const REVEAL = 0.004;

/**
 * Each entry: the sizes that make sense (cm), option defaults, and a `build`
 * that draws the piece inside the box  x: +-W/2,  y: 0..H,  z: +-D/2.
 * Every piece must touch all six sides of that box: that is what makes it true to size.
 */
export const FURNITURE = Object.freeze({
  table: {
    label: 'Table (dining, coffee or desk)',
    limitsCm: { width: [40, 400], depth: [40, 200], height: [30, 120] },
    defaults: { finish: 'oak', legs: 'oak', round: false },
    build(b, { W, D, H }, o) {
      const t = clamp(H * 0.05, 0.025, 0.045);
      const leg = clamp(Math.min(W, D) * 0.07, 0.035, 0.07);
      const inset = 0.03;
      b.box({ x: [-W / 2, W / 2], y: [H - t, H], z: [-D / 2, D / 2], finish: o.finish, bevel: 0.004 });
      const lx = W / 2 - inset - leg / 2;
      const lz = D / 2 - inset - leg / 2;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          if (o.round) {
            b.cylinder({ axis: 'y', from: 0, to: H - t, centre: [sx * lx, sz * lz], radius: leg / 2, finish: o.legs });
          } else {
            b.box({ x: [sx * lx - leg / 2, sx * lx + leg / 2], y: [0, H - t], z: [sz * lz - leg / 2, sz * lz + leg / 2], finish: o.legs });
          }
        }
      }
      // Apron: the frame under the top that ties the legs together.
      const ah = clamp(H * 0.1, 0.04, 0.08);
      const at = 0.02;
      for (const sz of [-1, 1]) {
        b.box({ x: [-lx + leg / 2, lx - leg / 2], y: [H - t - ah, H - t], z: [sz * lz - at / 2, sz * lz + at / 2], finish: o.legs });
      }
      for (const sx of [-1, 1]) {
        b.box({ x: [sx * lx - at / 2, sx * lx + at / 2], y: [H - t - ah, H - t], z: [-lz + leg / 2, lz - leg / 2], finish: o.legs });
      }
    },
  },

  bookshelf: {
    label: 'Bookshelf / open shelving',
    limitsCm: { width: [30, 300], depth: [18, 80], height: [40, 280] },
    defaults: { finish: 'oak', shelves: 4 },
    build(b, { W, D, H }, o) {
      const t = 0.02;
      const kick = Math.min(0.06, H * 0.1);
      for (const sx of [-1, 1]) {
        const x0 = sx < 0 ? -W / 2 : W / 2 - t;
        b.box({ x: [x0, x0 + t], y: [0, H], z: [-D / 2, D / 2], finish: o.finish });
      }
      const inner = [-W / 2 + t, W / 2 - t];
      b.box({ x: inner, y: [H - t, H], z: [-D / 2, D / 2], finish: o.finish });
      b.box({ x: inner, y: [kick, kick + t], z: [-D / 2, D / 2 - 0.004], finish: o.finish });
      b.box({ x: inner, y: [0, kick], z: [D / 2 - 0.04 - t, D / 2 - 0.04], finish: o.finish });
      b.box({ x: inner, y: [kick + t, H - t], z: [-D / 2, -D / 2 + 0.006], finish: o.finish, bevel: 0 });
      const count = clamp(Math.round(o.shelves), 0, 12);
      const space = H - t - (kick + t);
      for (let i = 1; i <= count; i++) {
        const y = kick + t + (space * i) / (count + 1);
        b.box({ x: inner, y: [y - t / 2, y + t / 2], z: [-D / 2 + 0.006, D / 2 - 0.01], finish: o.finish });
      }
    },
  },

  wardrobe: {
    label: 'Wardrobe / cupboard with doors',
    limitsCm: { width: [40, 400], depth: [30, 90], height: [80, 280] },
    defaults: { finish: 'walnut', handles: 'steel', doors: 0 },
    build(b, { W, D, H }, o) {
      const plinth = 0.07;
      const doorT = 0.02;
      const grip = 0.025; // how far the handles stand out; counted inside the depth
      const front = D / 2 - grip - doorT;
      const gap = 0.003;
      const doors = clamp(Math.round(o.doors) || Math.max(1, Math.round(W / 0.55)), 1, 8);
      b.box({ x: [-W / 2, W / 2], y: [plinth, H], z: [-D / 2, front - REVEAL], finish: o.finish });
      // A dark strip behind the doors, so the gaps between them read as gaps.
      b.box({ x: [-W / 2 + 0.002, W / 2 - 0.002], y: [plinth + 0.002, H - 0.002], z: [front - REVEAL, front], finish: 'black', bevel: 0 });
      b.box({ x: [-W / 2 + 0.02, W / 2 - 0.02], y: [0, plinth], z: [-D / 2 + 0.02, front - 0.04], finish: o.finish });
      const doorW = (W - gap * (doors + 1)) / doors;
      const handleH = clamp(H * 0.1, 0.1, 0.22);
      const handleY = clamp(H * 0.5, plinth + 0.3, 1.1);
      for (let i = 0; i < doors; i++) {
        const x0 = -W / 2 + gap + i * (doorW + gap);
        b.box({ x: [x0, x0 + doorW], y: [plinth + gap, H - gap], z: [front, front + doorT], finish: o.finish, bevel: 0.002 });
        // Doors open in pairs, so each handle sits on the edge where its pair meets.
        const hx = i % 2 === 0 ? x0 + doorW - 0.04 : x0 + 0.04;
        b.box({ x: [hx - 0.006, hx + 0.006], y: [handleY - handleH / 2, handleY + handleH / 2], z: [front + doorT, D / 2], finish: o.handles, bevel: 0.002 });
      }
    },
  },

  bed: {
    label: 'Bed with headboard, mattress and pillows',
    limitsCm: { width: [80, 220], depth: [180, 230], height: [70, 160] },
    defaults: { finish: 'walnut', headboard: '', bedding: 'linen' },
    build(b, { W, D, H }, o) {
      const legH = 0.1;
      const railH = 0.2;
      const railT = 0.04;
      const headT = 0.06;
      const mattressT = 0.22;
      const deck = legH + railH - 0.04;
      b.box({ x: [-W / 2, W / 2], y: [0, H], z: [-D / 2, -D / 2 + headT], finish: o.headboard || o.finish, bevel: 0.01 });
      const footLeg = 0.06;
      for (const sx of [-1, 1]) {
        const rail = sx < 0 ? [-W / 2, -W / 2 + railT] : [W / 2 - railT, W / 2];
        const leg = sx < 0 ? [-W / 2, -W / 2 + footLeg] : [W / 2 - footLeg, W / 2];
        b.box({ x: rail, y: [legH, legH + railH], z: [-D / 2 + headT, D / 2 - railT], finish: o.finish });
        b.box({ x: leg, y: [0, legH], z: [D / 2 - footLeg, D / 2], finish: o.finish });
      }
      b.box({ x: [-W / 2, W / 2], y: [legH, legH + railH], z: [D / 2 - railT, D / 2], finish: o.finish });
      b.box({ x: [-W / 2 + railT, W / 2 - railT], y: [deck - 0.02, deck], z: [-D / 2 + headT, D / 2 - railT], finish: o.finish, bevel: 0 });
      const mx = [-W / 2 + railT + 0.01, W / 2 - railT - 0.01];
      const mz = [-D / 2 + headT + 0.01, D / 2 - railT - 0.01];
      b.box({ x: mx, y: [deck, deck + mattressT], z: mz, finish: o.bedding, bevel: 0.04 });
      const pillows = W >= 1.3 ? 2 : 1;
      const pw = Math.min(0.7, (mx[1] - mx[0] - 0.08 - (pillows - 1) * 0.06) / pillows);
      const total = pillows * pw + (pillows - 1) * 0.06;
      for (let i = 0; i < pillows; i++) {
        const x0 = -total / 2 + i * (pw + 0.06);
        b.box({ x: [x0, x0 + pw], y: [deck + mattressT, deck + mattressT + 0.12], z: [mz[0] + 0.05, mz[0] + 0.47], finish: o.bedding, bevel: 0.05 });
      }
    },
  },

  sofa: {
    label: 'Sofa (1 to 4 seats, by width)',
    limitsCm: { width: [70, 360], depth: [65, 130], height: [60, 110] },
    defaults: { finish: 'grey', legs: 'black', seats: 0 },
    build(b, { W, D, H }, o) {
      const legH = 0.1;
      const armW = clamp(W * 0.08, 0.12, 0.2);
      const backT = clamp(D * 0.22, 0.16, 0.24);
      const seatH = clamp(H * 0.52, 0.38, 0.46);
      const cushionT = 0.14;
      const armH = clamp(seatH + 0.2, seatH + 0.1, H - 0.06);
      const inner = [-W / 2 + armW, W / 2 - armW];
      const seats = clamp(Math.round(o.seats) || Math.max(1, Math.round((inner[1] - inner[0]) / 0.62)), 1, 5);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.cylinder({ axis: 'y', from: 0, to: legH, centre: [sx * (W / 2 - 0.08), sz * (D / 2 - 0.08)], radius: 0.022, finish: o.legs, segments: 16 });
        }
        const x0 = sx < 0 ? -W / 2 : W / 2 - armW;
        b.box({ x: [x0, x0 + armW], y: [legH, armH], z: [-D / 2, D / 2], finish: o.finish, bevel: 0.03 });
      }
      b.box({ x: inner, y: [legH, seatH - cushionT], z: [-D / 2, D / 2 - 0.015], finish: o.finish, bevel: 0.01 });
      b.box({ x: inner, y: [legH, H], z: [-D / 2, -D / 2 + backT], finish: o.finish, bevel: 0.03 });
      const gap = 0.006;
      const cw = (inner[1] - inner[0] - gap * (seats - 1)) / seats;
      for (let i = 0; i < seats; i++) {
        const x0 = inner[0] + i * (cw + gap);
        b.box({ x: [x0, x0 + cw], y: [seatH - cushionT, seatH], z: [-D / 2 + backT, D / 2 - 0.005], finish: o.finish, bevel: 0.035 });
        b.box({ x: [x0 + 0.01, x0 + cw - 0.01], y: [seatH, H - 0.03], z: [-D / 2 + backT, -D / 2 + backT + 0.14], finish: o.finish, bevel: 0.045 });
      }
    },
  },

  'tv-stand': {
    label: 'TV stand / sideboard on legs',
    limitsCm: { width: [60, 300], depth: [30, 70], height: [35, 110] },
    defaults: { finish: 'wanza', legs: 'black', handles: 'brass', doors: 0 },
    build(b, { W, D, H }, o) {
      const legH = clamp(H * 0.25, 0.08, 0.18);
      const doorT = 0.018;
      const knob = 0.014;
      const front = D / 2 - knob - doorT;
      const gap = 0.003;
      const doors = clamp(Math.round(o.doors) || Math.max(2, Math.round(W / 0.5)), 1, 8);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.cylinder({ axis: 'y', from: 0, to: legH, centre: [sx * (W / 2 - 0.07), sz * (D / 2 - 0.07)], radius: 0.018, finish: o.legs, segments: 16 });
        }
      }
      b.box({ x: [-W / 2, W / 2], y: [legH, H], z: [-D / 2, front - REVEAL], finish: o.finish });
      b.box({ x: [-W / 2 + 0.002, W / 2 - 0.002], y: [legH + 0.002, H - 0.002], z: [front - REVEAL, front], finish: 'black', bevel: 0 });
      const doorW = (W - gap * (doors + 1)) / doors;
      for (let i = 0; i < doors; i++) {
        const x0 = -W / 2 + gap + i * (doorW + gap);
        b.box({ x: [x0, x0 + doorW], y: [legH + gap, H - gap], z: [front, front + doorT], finish: o.finish, bevel: 0.002 });
        const hx = i % 2 === 0 ? x0 + doorW - 0.035 : x0 + 0.035;
        b.cylinder({ axis: 'z', from: front + doorT, to: D / 2, centre: [hx, H - 0.07], radius: 0.011, finish: o.handles, segments: 14 });
      }
    },
  },

  chair: {
    label: 'Dining chair',
    limitsCm: { width: [35, 70], depth: [38, 70], height: [70, 120] },
    defaults: { finish: 'oak', seat: '' },
    build(b, { W, D, H }, o) {
      const leg = 0.04;
      const seatH = clamp(H * 0.5, 0.42, 0.48);
      const seatT = 0.045;
      for (const sx of [-1, 1]) {
        const x0 = sx < 0 ? -W / 2 : W / 2 - leg;
        b.box({ x: [x0, x0 + leg], y: [0, seatH - seatT], z: [D / 2 - leg, D / 2], finish: o.finish });
        b.box({ x: [x0, x0 + leg], y: [0, H], z: [-D / 2, -D / 2 + leg], finish: o.finish });
      }
      b.box({ x: [-W / 2, W / 2], y: [seatH - seatT, seatH], z: [-D / 2 + leg, D / 2], finish: o.finish, bevel: 0.008 });
      if (o.seat) {
        b.box({ x: [-W / 2 + 0.015, W / 2 - 0.015], y: [seatH, seatH + 0.03], z: [-D / 2 + leg + 0.01, D / 2 - 0.015], finish: o.seat, bevel: 0.012 });
      }
      const slat = [-D / 2 + 0.008, -D / 2 + leg - 0.008];
      b.box({ x: [-W / 2 + leg, W / 2 - leg], y: [H - 0.13, H - 0.01], z: slat, finish: o.finish, bevel: 0.006 });
      b.box({ x: [-W / 2 + leg, W / 2 - leg], y: [H - 0.26, H - 0.19], z: slat, finish: o.finish, bevel: 0.006 });
    },
  },
});

/* -------------------------------------------------------------------- build */

/**
 * Build a piece of furniture.
 * @param {string} type                       a key of FURNITURE
 * @param {{width:number,depth:number,height:number}} dimensionsCm
 * @param {object} [options]                  finish names and counts; see FURNITURE[type].defaults
 * @returns {{doc: Document, dimensionsCm: object, options: object, triangles: number}}
 */
export function makeFurniture(type, dimensionsCm, options = {}) {
  const spec = FURNITURE[type];
  if (!spec) throw new Error(`Unknown furniture type "${type}". Choose one of: ${Object.keys(FURNITURE).join(', ')}.`);

  for (const key of ['width', 'depth', 'height']) {
    const value = dimensionsCm?.[key];
    const [lo, hi] = spec.limitsCm[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Missing ${key} (cm) for the ${type}.`);
    if (value < lo || value > hi) {
      throw new Error(`A ${type} with ${key} ${value} cm is outside ${lo}-${hi} cm. Check the measurement (and that it is in cm).`);
    }
  }
  const unknown = Object.keys(options).filter((key) => !(key in spec.defaults));
  if (unknown.length) {
    throw new Error(`The ${type} has no option "${unknown[0]}". It takes: ${Object.keys(spec.defaults).join(', ')}.`);
  }
  const resolved = { ...spec.defaults, ...options };

  const size = { W: dimensionsCm.width / 100, D: dimensionsCm.depth / 100, H: dimensionsCm.height / 100 };
  const builder = new Builder();
  spec.build(builder, size, resolved);

  // Self-check: the outer box of what we drew must be exactly the measurements.
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const group of builder.groups.values()) {
    for (let i = 0; i < group.positions.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], group.positions[i + a]);
        max[a] = Math.max(max[a], group.positions[i + a]);
      }
    }
  }
  const expected = { min: [-size.W / 2, 0, -size.D / 2], max: [size.W / 2, size.H, size.D / 2] };
  for (let a = 0; a < 3; a++) {
    if (Math.abs(min[a] - expected.min[a]) > 5e-5 || Math.abs(max[a] - expected.max[a]) > 5e-5) {
      throw new Error(
        `Generator bug: the ${type} came out ${((max[0] - min[0]) * 100).toFixed(2)} x ${((max[2] - min[2]) * 100).toFixed(2)} x ${((max[1] - min[1]) * 100).toFixed(2)} cm ` +
          `instead of ${dimensionsCm.width} x ${dimensionsCm.depth} x ${dimensionsCm.height} cm. Nothing was written.`,
      );
    }
  }

  const doc = new Document();
  doc.getRoot().getAsset().generator = 'ar-shop-kit furniture generator';
  const buffer = doc.createBuffer();
  const scene = doc.createScene(type);
  doc.getRoot().setDefaultScene(scene);
  let triangles = 0;
  for (const [name, group] of builder.groups) {
    const look = finish(name);
    const material = doc
      .createMaterial(name)
      .setBaseColorFactor([...hexToLinear(look.color), 1])
      .setRoughnessFactor(look.roughness)
      .setMetallicFactor(look.metallic ?? 0);
    const vertexCount = group.positions.length / 3;
    const indexArray = vertexCount > 65535 ? new Uint32Array(group.indices) : new Uint16Array(group.indices);
    const primitive = doc
      .createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(group.positions)).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(group.normals)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(indexArray).setBuffer(buffer))
      .setMaterial(material);
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
    triangles += group.indices.length / 3;
  }
  return { doc, dimensionsCm: { ...dimensionsCm }, options: resolved, triangles };
}
