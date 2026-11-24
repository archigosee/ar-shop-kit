import { allProducts, loadShops, loadSite } from '../lib/data.mjs';

export const usage = `Minutes per model, and the lowest setup fee that covers your cost.

  node tools/cli.mjs stats

Uses the "made" record of each product (pass --method and --minutes to "add") and
"pricing" in data/site.json:
  hourlyRateEtb        what an hour of your time must earn
  toolCostPerModelEtb  tool fees per model, if any
  multiplier           the plan says price at no less than 3 times your cost

Sample and generated demo models are left out: only models you actually produced count.`;

/** Exported for tests. `products` = [{ made: { method, minutes } }]. */
export function modelStats(products, pricing = {}) {
  const timed = products.filter((p) => typeof p.made?.minutes === 'number' && p.made.minutes > 0 && p.made.method !== 'sample');
  const byMethod = new Map();
  for (const product of timed) {
    const method = product.made.method ?? 'unknown';
    if (!byMethod.has(method)) byMethod.set(method, []);
    byMethod.get(method).push(product.made.minutes);
  }
  const average = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const all = timed.map((p) => p.made.minutes);
  const rate = Number(pricing.hourlyRateEtb) || 0;
  const tools = Number(pricing.toolCostPerModelEtb) || 0;
  const multiplier = Number(pricing.multiplier) || 3;
  const averageMinutes = all.length ? average(all) : null;
  const costEtb = averageMinutes != null && rate > 0 ? (averageMinutes / 60) * rate + tools : null;
  return {
    timed: all.length,
    averageMinutes,
    medianMinutes: all.length ? median(all) : null,
    methods: [...byMethod].map(([method, list]) => ({ method, models: list.length, averageMinutes: average(list), medianMinutes: median(list) })),
    underTwoHours: averageMinutes != null ? averageMinutes < 120 : null,
    costEtb,
    minimumFeeEtb: costEtb != null ? Math.ceil((costEtb * multiplier) / 10) * 10 : null,
    multiplier,
  };
}

export async function run() {
  const site = await loadSite();
  const entries = allProducts(await loadShops());
  const products = entries.map(({ product }) => product);
  const stats = modelStats(products, site.pricing);
  const demoTimed = entries.filter(({ shop, product }) => shop.demo === true && product.made?.minutes > 0 && product.made.method !== 'sample').length;
  console.log(`${products.length} product${products.length === 1 ? '' : 's'} in total, ${stats.timed} with a recorded time.`);
  if (stats.timed === 0) {
    console.log('No timed models yet. When you add a product, pass --method and --minutes (your real time, start to finish).');
    console.log('The plan\'s Phase 0 gate: a true-to-size model under 5 MB in under two hours.');
    return 0;
  }
  for (const entry of stats.methods) {
    console.log(`  ${entry.method.padEnd(10)} ${String(entry.models).padStart(3)} model${entry.models === 1 ? ' ' : 's'}   average ${Math.round(entry.averageMinutes)} min   median ${Math.round(entry.medianMinutes)} min`);
  }
  console.log(`  ${'all'.padEnd(10)} ${String(stats.timed).padStart(3)} models   average ${Math.round(stats.averageMinutes)} min   median ${Math.round(stats.medianMinutes)} min`);
  console.log(stats.underTwoHours ? '\nPhase 0 gate (under two hours per model): met.' : '\nPhase 0 gate (under two hours per model): NOT met yet.');
  if (demoTimed > 0) {
    console.log(`Careful: ${demoTimed} of these ${stats.timed} times belong to demo shops. Demo times can be estimates; only your own timed work counts for the gate.`);
  }
  if (stats.costEtb == null) {
    console.log('Set "pricing.hourlyRateEtb" in data/site.json to see your cost per model and the lowest setup fee.');
  } else {
    console.log(`Cost per model: about ${Math.round(stats.costEtb).toLocaleString('en-US')} Birr.`);
    console.log(`Lowest setup fee (${stats.multiplier} x cost): ${stats.minimumFeeEtb.toLocaleString('en-US')} Birr per model.`);
  }
  return 0;
}
