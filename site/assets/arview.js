/*
 * What the room view (AR) shows on top of the product, so a customer can tell whether it fits:
 * measurement lines, the footprint on the floor, a free-space band in front, and short hints.
 * Pure functions: product.js and the product template use them, tests/arview.test.mjs checks them.
 * Nothing here touches the GLB: Scene Viewer and Quick Look get the same files as before.
 */
import { FLAT_CM } from './fit.js';

/** Room to sit down, walk past, or open doors and drawers in front of the product. */
export var CLEARANCE_CM = 60;

/** Floor products people sit on or open. */
export var CLEARANCE_CATEGORIES = ['sofa', 'chair', 'bed', 'wardrobe', 'fridge', 'washing-machine'];

/** Does this product get the lighter free-space band in front of its footprint? */
export function needsClearance(category, placement) {
  if (placement === 'wall') return false;
  return CLEARANCE_CATEGORIES.indexOf(category) !== -1;
}

/**
 * Which hints the room view shows, as keys in site/i18n.mjs.
 * "Push the back against the wall" only makes sense for something standing on the floor (not a rug, not wall art).
 */
export function arHintKeys(dims, placement) {
  var keys = [];
  if (placement !== 'wall' && dims.height >= FLAT_CM) keys.push('arWallHint');
  keys.push('arScreenshot');
  return keys;
}

/** Fill {w}, {d}, {h}, {n} slots in a sentence. */
export function fillSlots(text, values) {
  return text.replace(/\{(\w+)\}/g, function (all, name) {
    return Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : all;
  });
}

/**
 * Points (in the model's own space, metres) for the overlay, from the model's bounding box.
 * Axes: width = X, height = Y, depth = Z, front faces +Z, base at the bottom of the box.
 *   dot-corner  front-right bottom, where the three measured edges meet
 *   dot-w, dot-d, dot-h  far ends of the width, depth and height edges
 *   dim-w, dim-d, dim-h  label positions, halfway along each edge
 *   dot-bl      back-left bottom: with the others, the four floor corners (footprint)
 *   dot-cl, dot-cr, dim-c  the free-space band in front (only with clearanceM > 0)
 * @param {{x:number,y:number,z:number}} center
 * @param {{x:number,y:number,z:number}} size
 * @param {{footprint?: boolean, clearanceM?: number}} options
 */
export function overlayPoints(center, size, options) {
  var opts = options || {};
  var x = size.x / 2;
  var y = size.y / 2;
  var z = size.z / 2;
  var c = center;
  var floor = c.y - y;
  var front = c.z + z;
  var points = {
    'dot-corner': [c.x + x, floor, front],
    'dot-w': [c.x - x, floor, front],
    'dot-d': [c.x + x, floor, c.z - z],
    'dot-h': [c.x + x, c.y + y, front],
    'dim-w': [c.x, floor, front],
    'dim-d': [c.x + x, floor, c.z],
    'dim-h': [c.x + x, c.y, front],
  };
  if (opts.footprint) points['dot-bl'] = [c.x - x, floor, c.z - z];
  if (opts.clearanceM > 0) {
    points['dot-cl'] = [c.x - x, floor, front + opts.clearanceM];
    points['dot-cr'] = [c.x + x, floor, front + opts.clearanceM];
    points['dim-c'] = [c.x, floor, front + opts.clearanceM / 2];
  }
  return points;
}

/** The shapes drawn between the points: names of the points, in order. */
export var SHAPES = {
  lines: [
    ['dot-corner', 'dot-w'],
    ['dot-corner', 'dot-d'],
    ['dot-corner', 'dot-h'],
  ],
  footprint: ['dot-w', 'dot-corner', 'dot-d', 'dot-bl'],
  clearance: ['dot-w', 'dot-corner', 'dot-cr', 'dot-cl'],
};
