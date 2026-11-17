import { dimensions, parseArgs, UsageError } from '../lib/args.mjs';
import { findProblems, inspectFile } from '../lib/glb.mjs';
import { printProblems, printReport } from '../lib/print.mjs';

export const usage = `Measure a GLB and list anything that would stop it being published.

  node tools/cli.mjs inspect <file.glb> [--width cm] [--depth cm] [--height cm]

Give the seller's measurements to check that the model is true to size.`;

export async function run(argv) {
  const { options, words } = parseArgs(argv);
  if (words.length !== 1) throw new UsageError('Give one .glb file to inspect.');
  const dimensionsCm = dimensions(options);
  const report = await inspectFile(words[0]);
  printReport(report, { dimensionsCm, title: words[0] });
  const errors = printProblems(findProblems(report, { dimensionsCm }));
  console.log(errors === 0 ? '\nReady to publish.' : `\nNot ready: ${errors} problem${errors > 1 ? 's' : ''} to fix.`);
  return errors === 0 ? 0 : 1;
}
