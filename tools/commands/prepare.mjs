import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dimensions, number, parseArgs, text, UsageError } from '../lib/args.mjs';
import { prepareGlb } from '../lib/glb.mjs';
import { DIRS } from '../lib/paths.mjs';
import { printProblems, printReport } from '../lib/print.mjs';
import { RULES, formatBytes } from '../lib/rules.mjs';

export const usage = `Scale a draft GLB to the real measurements, stand it on the floor, and shrink it for phones.

  node tools/cli.mjs prepare <draft.glb> --out <name> --width cm --depth cm --height cm [options]

  --out <name>          file name to write in models/ (for example "bole-sofa-3seat")
  --width --depth --height   the seller's measurements in cm; width is left-right, depth is front-back
  --fit exact|uniform|none   exact (default) stretches each side to its measurement;
                             uniform uses one scale factor; none keeps the draft's size
  --rx --ry --rz <deg>  turn the draft first, if it faces the wrong way (try --ry 90)
  --max-texture <px>    longest texture side, default ${RULES.defaultTextureSize}
  --max-triangles <n>   simplify above this, default ${RULES.targetTriangles}
  --draco               also Draco-compress the geometry (test with the /lab/ page first)
  --keep-uv2            keep baked-shadow maps on a second UV set (test with the /lab/ page first)
  --force               accept a draft whose shape is far from the measurements`;

/** Shared with the `add` command. */
export function prepareOptions(options) {
  return {
    dimensionsCm: dimensions(options),
    fit: text(options, 'fit') ?? 'exact',
    rotate: { x: number(options, 'rx') ?? 0, y: number(options, 'ry') ?? 0, z: number(options, 'rz') ?? 0 },
    maxTexture: number(options, 'maxTexture', { min: 64, max: RULES.maxTextureSize }) ?? RULES.defaultTextureSize,
    maxTriangles: number(options, 'maxTriangles', { min: 500, max: RULES.maxTriangles }) ?? RULES.targetTriangles,
    draco: options.draco === true,
    keepSecondUv: options.keepUv2 === true,
    force: options.force === true,
  };
}

export const PREPARE_FLAGS = ['draco', 'keepUv2', 'force'];

export function modelFileName(name) {
  const clean = String(name)
    .toLowerCase()
    .replace(/\.glb$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!clean) throw new UsageError('--out needs a name made of letters or digits.');
  return `${clean}.glb`;
}

export function printPrepared(result, { dimensionsCm }) {
  console.log(`  Before      ${formatBytes(result.before.bytes)}, ${result.before.widthCm} x ${result.before.depthCm} x ${result.before.heightCm} cm, ${result.before.triangles.toLocaleString('en')} triangles`);
  for (const note of result.notes) console.log(`  did      ${note}`);
  for (const warning of result.warnings) console.log(`  CHECK    ${warning}`);
  printReport(result.report, { dimensionsCm });
  return printProblems(result.problems);
}

export async function run(argv) {
  const { options, words } = parseArgs(argv, { flags: PREPARE_FLAGS });
  if (words.length !== 1) throw new UsageError('Give one draft .glb file to prepare.');
  const outName = modelFileName(text(options, 'out', { required: true }));
  const settings = prepareOptions(options);

  const started = Date.now();
  const bytes = new Uint8Array(await readFile(words[0]));
  const result = await prepareGlb({ bytes, ...settings });
  console.log(`${words[0]} -> models/${outName}`);
  const errors = printPrepared(result, settings);
  if (errors > 0) {
    console.log(`\nNot written: ${errors} problem${errors > 1 ? 's' : ''} left. Fix the draft and run prepare again.`);
    return 1;
  }
  await mkdir(DIRS.models, { recursive: true });
  await writeFile(path.join(DIRS.models, outName), result.bytes);
  console.log(`\nWrote models/${outName} in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
  return 0;
}
