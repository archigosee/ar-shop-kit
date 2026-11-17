import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dimensions, parseArgs, text, UsageError } from '../lib/args.mjs';
import { FINISHES, FURNITURE, makeFurniture } from '../lib/furniture.mjs';
import { findProblems, inspectDoc, writeGlbBytes } from '../lib/glb.mjs';
import { DIRS } from '../lib/paths.mjs';
import { printProblems, printReport } from '../lib/print.mjs';
import { modelFileName } from './prepare.mjs';

const typeList = Object.entries(FURNITURE)
  .map(([name, spec]) => `  ${name.padEnd(10)} ${spec.label}\n             options: ${Object.entries(spec.defaults).map(([k, v]) => `--${k} ${v === '' ? '(none)' : v}`).join('  ')}`)
  .join('\n');

export const usage = `Build a true-size piece of furniture from its measurements. No 3D skills needed.
Good for boxy, made-to-order pieces: the customer sees a design before it is built.

  node tools/cli.mjs make <type> --width cm --depth cm --height cm [--out name] [options]

Types and their options (defaults shown):
${typeList}

Finishes: ${Object.keys(FINISHES).join(', ')}
Counts such as --doors, --shelves and --seats are chosen from the size when left at 0.
Depth includes handles. A bed's depth is its length.`;

/** Turn "--doors 3 --round true" style values into the right types for a furniture type. */
export function furnitureOptions(type, options) {
  const spec = FURNITURE[type];
  if (!spec) throw new UsageError(`Unknown furniture type "${type}". Choose one of: ${Object.keys(FURNITURE).join(', ')}.`);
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

export async function run(argv) {
  const { options, words } = parseArgs(argv, { flags: ['round'] });
  if (words.length !== 1) throw new UsageError('Say which piece to make, for example: make wardrobe --width 180 --depth 60 --height 210');
  const type = words[0];
  const dimensionsCm = dimensions(options, { required: true });
  const made = makeFurniture(type, dimensionsCm, furnitureOptions(type, options));
  const bytes = await writeGlbBytes(made.doc);

  const finishName = made.options.finish;
  const outName = modelFileName(text(options, 'out') ?? `${type}-${dimensionsCm.width}x${dimensionsCm.depth}x${dimensionsCm.height}-${finishName}`);
  const report = inspectDoc(made.doc, bytes.byteLength);
  console.log(`${type} -> models/${outName}`);
  printReport(report, { dimensionsCm });
  const errors = printProblems(findProblems(report, { dimensionsCm }));
  if (errors > 0) return 1;
  await mkdir(DIRS.models, { recursive: true });
  await writeFile(path.join(DIRS.models, outName), bytes);
  console.log(`\nWrote models/${outName}.`);
  return 0;
}
