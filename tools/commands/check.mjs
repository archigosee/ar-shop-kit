import { checkModels } from '../lib/build.mjs';
import { loadShops, loadSite, validateData } from '../lib/data.mjs';
import { RULES, formatBytes } from '../lib/rules.mjs';

export const usage = `Check all shop data and every model, without building anything.

  node tools/cli.mjs check

Checks: product codes are unique, measurements are present, each model matches its
measurements, is under ${formatBytes(RULES.maxBytes)}, and uses only formats that AR viewers open.`;

export async function run() {
  const site = await loadSite();
  const shops = await loadShops();
  const data = validateData(site, shops);
  const models = data.errors.length ? { errors: [], warnings: [], models: new Map() } : await checkModels(shops);
  const errors = [...data.errors, ...models.errors];
  const warnings = [...data.warnings, ...models.warnings];

  const products = shops.reduce((sum, shop) => sum + (shop.products?.length ?? 0), 0);
  console.log(`${shops.length} shop${shops.length === 1 ? '' : 's'}, ${products} product${products === 1 ? '' : 's'}, ${models.models.size} model file${models.models.size === 1 ? '' : 's'}.`);
  for (const [name, model] of models.models) {
    if (model) console.log(`  ${name.padEnd(36)} ${formatBytes(model.bytes).padStart(8)}  ${model.report.widthCm} x ${model.report.depthCm} x ${model.report.heightCm} cm  ${model.report.triangles.toLocaleString('en')} triangles`);
  }
  for (const warning of warnings) console.log(`  note     ${warning}`);
  for (const error of errors) console.log(`  PROBLEM  ${error}`);
  console.log(errors.length === 0 ? 'Everything is fit to publish.' : `${errors.length} problem${errors.length > 1 ? 's' : ''} to fix before publishing.`);
  return errors.length === 0 ? 0 : 1;
}
