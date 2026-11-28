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

/* ------------------------------------------------ joystick and turn buttons */

/** Below this share of the pad's radius the stick does nothing (a resting thumb). */
export var STICK_DEAD = 0.15;
/** Full stick = this many metres per second across the floor: slow enough to line up with a wall. */
export var MOVE_SPEED = 0.5;
/** Holding a turn button turns the product this many degrees per second. */
export var TURN_SPEED_DEG = 60;

/**
 * Where the thumb is on the pad, as a stick position.
 * dx, dy: pixels from the pad's centre (screen: right = +x, down = +y); radius: the pad's radius in pixels.
 * Returns {x, y} inside the unit circle, y > 0 = pushed up (= away from you). Inside the dead zone: {0, 0};
 * outside it the range is rescaled so movement starts gently instead of jumping.
 */
export function stickVector(dx, dy, radius) {
  if (!(radius > 0)) return { x: 0, y: 0 };
  var x = dx / radius;
  var y = -dy / radius;
  var length = Math.sqrt(x * x + y * y);
  if (length <= STICK_DEAD) return { x: 0, y: 0 };
  var clamped = Math.min(length, 1);
  var scale = (clamped - STICK_DEAD) / (1 - STICK_DEAD) / length;
  return { x: x * scale, y: y * scale };
}

function flat(x, z) {
  var length = Math.sqrt(x * x + z * z);
  return length < 1e-6 ? null : { x: x / length, z: z / length };
}

/**
 * How far to slide the product across the floor this frame, in metres, relative to where the phone points.
 * m: the AR camera's matrixWorld.elements (column-major: [0..2] right, [4..6] up, [8..10] backward).
 * "Away from you" mixes the camera's forward and up directions flattened onto the floor, so it stays right
 * whether the phone looks ahead (forward counts) or straight down at the floor (screen-up counts).
 */
export function floorStep(stick, m, speed, seconds) {
  if (!stick || (!stick.x && !stick.y) || !(seconds > 0)) return { x: 0, z: 0 };
  var right = flat(m[0], m[2]);
  var away = flat(-m[8] + m[4], -m[10] + m[6]);
  if (!right || !away) return { x: 0, z: 0 };
  var step = speed * Math.min(seconds, 0.1); // a stalled frame must not throw the product across the room
  return {
    x: (right.x * stick.x + away.x * stick.y) * step,
    z: (right.z * stick.x + away.z * stick.y) * step,
  };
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
