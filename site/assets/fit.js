/*
 * "Will it fit?": compares the customer's space with the product's measurements.
 *
 * Pure functions, no page access, so tests/fit.test.mjs can run them in Node.
 * Nothing typed here is stored or sent anywhere.
 * Kept to old-phone JavaScript (var, no arrow functions), like every customer page script.
 */

/** Less spare room than this (cm) is "only just": a tape measure or the phone's AR can be off by a few cm. */
export var TIGHT_CM = 3;

/** Lower than this (cm) the product lies flat (a rug), so its height does not matter. */
export var FLAT_CM = 5;

/**
 * Which sides of the space to ask for.
 * Wall items: the free wall's width and height. Flat items: the floor's width and depth. Others: all three.
 */
export function fitAxes(dims, placement) {
  if (placement === 'wall') return ['width', 'height'];
  if (dims.height < FLAT_CM) return ['width', 'depth'];
  return ['width', 'depth', 'height'];
}

/** A typed measurement in cm, or null when it is empty or not a sensible number. Accepts "1,5" as 1.5. */
export function parseCm(text) {
  if (text === null || text === undefined) return null;
  var clean = String(text).replace(/\s+/g, '').replace(',', '.');
  if (clean === '' || !/^\d*\.?\d+$/.test(clean)) return null;
  var value = Number(clean);
  if (!(value > 0) || value > 10000) return null;
  return value;
}

function round(value) {
  return Math.round(value * 10) / 10;
}

function compare(space, sizes, axes) {
  var rows = [];
  for (var i = 0; i < axes.length; i++) {
    var axis = axes[i];
    if (space[axis] === null || space[axis] === undefined) continue;
    var spare = round(space[axis] - sizes[axis]);
    rows.push({ axis: axis, spare: spare, state: spare < 0 ? 'over' : spare < TIGHT_CM ? 'tight' : 'spare' });
  }
  return rows;
}

function verdictOf(rows) {
  var tight = false;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].state === 'over') return 'no';
    if (rows[i].state === 'tight') tight = true;
  }
  return tight ? 'tight' : 'fits';
}

/**
 * dims: the product's { width, depth, height } in cm. space: the same keys, each a number or null (not measured).
 * Returns { verdict, rows }:
 *   verdict 'empty' (nothing measured), 'fits', 'tight' (fits with under TIGHT_CM to spare),
 *           'turned' (fits only when turned a quarter turn on the floor), or 'no';
 *   rows: one per measured side of the space, { axis, spare (cm, negative = too big), state 'spare'|'tight'|'over' }.
 *         For 'turned', the rows describe the turned product.
 */
export function checkFit(dims, space, placement) {
  var axes = fitAxes(dims, placement);
  var rows = compare(space, dims, axes);
  if (!rows.length) return { verdict: 'empty', rows: rows };
  var verdict = verdictOf(rows);
  // On the floor, a product can be turned a quarter turn: its width then runs along the space's depth.
  var canTurn = placement !== 'wall' && dims.width !== dims.depth && space.width && space.depth;
  if (verdict === 'no' && canTurn) {
    var turnedRows = compare(space, { width: dims.depth, depth: dims.width, height: dims.height }, axes);
    if (verdictOf(turnedRows) !== 'no') return { verdict: 'turned', rows: turnedRows };
  }
  return { verdict: verdict, rows: rows };
}

/** A number for display: whole numbers stay whole, otherwise one decimal. */
export function formatCm(value) {
  var abs = Math.abs(value);
  return String(Math.round(abs) === abs ? abs : abs.toFixed(1));
}
