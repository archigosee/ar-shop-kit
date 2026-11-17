import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, text, UsageError } from '../lib/args.mjs';
import { prepareGlb } from '../lib/glb.mjs';
import { DIRS } from '../lib/paths.mjs';
import { formatBytes } from '../lib/rules.mjs';

const DEFAULT_SOURCE = path.join(DIRS.modelSources, 'khronos', 'SheenChair.glb');

export const usage = `Make the test models for the /lab/ page: the same model saved three ways.

  node tools/cli.mjs lab [--from <draft.glb>]

  plain   what "prepare" makes by default
  draco   the same, with Draco-compressed geometry
  uv2     the same, keeping baked shadows on a second UV set

Then build, open /lab/ on real Android phones, and see which versions open in AR.
The default draft is the Khronos "Sheen Chair" sample (it has a second UV set).`;

export async function run(argv) {
  const { options } = parseArgs(argv);
  const source = text(options, 'from') ?? DEFAULT_SOURCE;
  if (!existsSync(source)) throw new UsageError(`Cannot find "${source}". Give a draft with --from <file.glb>.`);
  const bytes = new Uint8Array(await readFile(source));
  const outDir = path.join(DIRS.models, 'lab');
  await mkdir(outDir, { recursive: true });
  const variants = [
    ['plain', {}],
    ['draco', { draco: true }],
    ['uv2', { keepSecondUv: true }],
  ];
  for (const [name, settings] of variants) {
    const result = await prepareGlb({ bytes, fit: 'none', ...settings });
    await writeFile(path.join(outDir, `${name}.glb`), result.bytes);
    console.log(`  models/lab/${name}.glb  ${formatBytes(result.bytes.byteLength).padStart(8)}  UV sets ${result.report.uvSets}  requires ${result.report.extensionsRequired.join(', ') || 'nothing special'}`);
  }
  console.log('Now build, and open /lab/ on a phone.');
  return 0;
}
