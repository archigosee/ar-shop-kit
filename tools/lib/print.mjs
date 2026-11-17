/** Shared console output for the model commands. */
import { compareDimensions } from './glb.mjs';
import { RULES, formatBytes } from './rules.mjs';

const mark = (ok) => (ok ? 'ok ' : 'NO ');

/** Print what a model is: size on disk, real-world size, weight for phones. */
export function printReport(report, { dimensionsCm, title } = {}) {
  if (title) console.log(title);
  console.log(`  File size   ${formatBytes(report.bytes).padStart(8)}   ${mark(report.bytes <= RULES.maxBytes)}(limit ${formatBytes(RULES.maxBytes)})`);
  console.log(`  Real size   ${report.widthCm} x ${report.depthCm} x ${report.heightCm} cm   (width x depth x height)`);
  for (const check of compareDimensions(report, dimensionsCm)) {
    const sign = check.diffCm > 0 ? '+' : '';
    console.log(`    ${check.label.padEnd(7)} measured ${check.targetCm} cm, model ${check.actualCm} cm (${sign}${check.diffCm})   ${mark(check.ok)}`);
  }
  console.log(`  Triangles   ${report.triangles.toLocaleString('en').padStart(8)}   ${mark(report.triangles <= RULES.maxTriangles)}(limit ${RULES.maxTriangles.toLocaleString('en')})`);
  const largest = report.textures.reduce((max, t) => Math.max(max, t.width ?? 0, t.height ?? 0), 0);
  console.log(`  Textures    ${String(report.textures.length).padStart(8)}   ${formatBytes(report.textureBytes)}${largest ? `, largest ${largest}px` : ''}`);
  console.log(`  Materials   ${String(report.materials).padStart(8)}`);
  console.log(`  On floor    ${(report.grounded ? 'yes' : 'no').padStart(8)}`);
  if (report.extensionsRequired.length) console.log(`  Requires    ${report.extensionsRequired.join(', ')}`);
}

/** Print problems; returns the number of errors. */
export function printProblems(problems) {
  const errors = problems.filter((p) => p.level === 'error');
  const warnings = problems.filter((p) => p.level !== 'error');
  for (const problem of errors) console.log(`  PROBLEM  ${problem.message}`);
  for (const problem of warnings) console.log(`  note     ${problem.message}`);
  return errors.length;
}
