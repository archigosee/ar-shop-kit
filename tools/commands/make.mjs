import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dimensions, number, parseArgs, text, UsageError } from '../lib/args.mjs';
import { FINISHES, FURNITURE, makeFurniture } from '../lib/furniture.mjs';
import { RULES } from '../lib/rules.mjs';
import { makeShape, SHAPE_NAMES, SHAPES, shapeDimensions } from '../lib/shapes.mjs';
import { findProblems, inspectDoc, writeGlbBytes } from '../lib/glb.mjs';
import { DIRS } from '../lib/paths.mjs';
import { printProblems, printReport } from '../lib/print.mjs';
import { modelFileName } from './prepare.mjs';

const typeList = Object.entries(FURNITURE)
  .map(([name, spec]) => `  ${name.padEnd(10)} ${spec.label}\n             options: ${Object.entries(spec.defaults).map(([k, v]) => `--${k} ${v === '' ? '(none)' : v}`).join('  ')}`)
  .join('\n');

const shapeList = Object.entries(SHAPES)
  .map(([name, spec]) => `  ${name.padEnd(10)} ${spec.label}\n             options: --photo <file>  ${Object.entries(spec.defaults).map(([k, v]) => `--${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)} ${v === '' ? '(auto)' : v}`).join('  ')}`)
  .join('\n');

export const usage = `Build a true-size model from its measurements. No 3D skills needed.

  node tools/cli.mjs make <type> --width cm --depth cm --height cm [--out name] [options]

Furniture (boxy, made-to-order pieces: the customer sees a design before it is built):
${typeList}

Photo shapes (one straight-on photo + the measurements; the fastest route):
${shapeList}
  A panel's --depth defaults to 2 cm and a rug's --height to 1 cm. --frame and --corner are in cm.
  Cylinder profiles: basket, mesob, pot, vase, or your own "radius,height" pairs bottom to top,
  for example --profile "0.6,0 1,0.5 0.7,1". --repeat is how many times the photo goes round.
  The photo is cropped to the real shape; you are warned if it differs by more than 5 %.

Finishes: ${Object.keys(FINISHES).join(', ')} (photo shapes also take a colour like #e8e4dc)
Counts such as --doors, --shelves and --seats are chosen from the size when left at 0.
Depth includes handles. A bed's depth is its length.`;

/** Turn "--doors 3 --round true" style values into the right types for a furniture type or a photo shape. */
export function furnitureOptions(type, options) {
  const spec = FURNITURE[type] ?? SHAPES[type];
  if (!spec) throw new UsageError(`Unknown type "${type}". Choose one of: ${[...Object.keys(FURNITURE), ...SHAPE_NAMES].join(', ')}.`);
  const out = {};
  for (const [key, fallback] of Object.entries(spec.defaults)) {
    if (options[key] === undefined) continue;
    if (typeof fallback === 'number') {
      const value = Number(options[key]);
      if (!Number.isFinite(value)) throw new UsageError(`--${key} must be a number.`);
      out[key] = value;
    } else if (typeof fallback === 'boolean') {
      out[key] = options[key] === true || options[key] === 'true' || options[key] === 'yes';
    } else {
      out[key] = String(options[key]);
    }
  }
  return out;
}

/** Flags (yes/no options) of every type, so "--handle photo.jpg" style mistakes cannot swallow a value. */
export const MAKE_FLAGS = ['round', 'mirror', 'handle'];

/** Options that belong to `make`/`add` themselves, not to a generator. */
const OWN_OPTIONS = new Set(['width', 'depth', 'height', 'out', 'photo', 'maxTexture', 'make', 'shop', 'model', 'name', 'nameAm', 'price', 'category', 'placement',
  'text', 'textAm', 'credit', 'method', 'minutes', 'noPrepare', 'noPoster']);

/**
 * Build any generated model: furniture from measurements, or a photo shape.
 * @returns {Promise<{doc, dimensionsCm, options, triangles, warnings: string[], placement: string}>}
 */
export async function makeModel(type, options) {
  if (SHAPES[type]) {
    const generatorOptions = Object.fromEntries(Object.entries(options).filter(([key]) => !OWN_OPTIONS.has(key)));
    const dimensionsCm = shapeDimensions(type, dimensions(options));
    for (const key of ['width', 'depth', 'height']) {
      if (dimensionsCm[key] === undefined) throw new UsageError(`Give the ${type}'s --${key} in cm.`);
    }
    const photo = text(options, 'photo');
    if (photo && !existsSync(photo)) throw new UsageError(`Cannot find the photo "${photo}".`);
    return makeShape(type, dimensionsCm, furnitureOptions(type, generatorOptions), {
      photo,
      maxTexture: number(options, 'maxTexture', { min: 64, max: RULES.maxTextureSize }) ?? RULES.defaultTextureSize,
    });
  }
  const dimensionsCm = dimensions(options, { required: true });
  const made = makeFurniture(type, dimensionsCm, furnitureOptions(type, options));
  return { ...made, warnings: [], placement: 'floor' };
}

export async function run(argv) {
  const { options, words } = parseArgs(argv, { flags: MAKE_FLAGS });
  if (words.length !== 1) throw new UsageError('Say which piece to make, for example: make wardrobe --width 180 --depth 60 --height 210');
  const type = words[0];
  const made = await makeModel(type, options);
  const dimensionsCm = made.dimensionsCm;
  const bytes = await writeGlbBytes(made.doc);

  const finishName = made.options.finish || made.options.profile || made.options.shape || 'photo';
  const outName = modelFileName(text(options, 'out') ?? `${type}-${dimensionsCm.width}x${dimensionsCm.depth}x${dimensionsCm.height}-${finishName}`);
  const report = inspectDoc(made.doc, bytes.byteLength);
  console.log(`${type} -> models/${outName}`);
  for (const warning of made.warnings) console.log(`  warning  ${warning}`);
  if (made.placement === 'wall') console.log('  note     Hangs on a wall: give the product --placement wall.');
  printReport(report, { dimensionsCm });
  const errors = printProblems(findProblems(report, { dimensionsCm }));
  if (errors > 0) return 1;
  await mkdir(DIRS.models, { recursive: true });
  await writeFile(path.join(DIRS.models, outName), bytes);
  console.log(`\nWrote models/${outName}.`);
  return 0;
}
