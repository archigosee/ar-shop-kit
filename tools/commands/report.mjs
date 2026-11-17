import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { addisDay } from '../../api/core.mjs';
import { parseArgs, text, UsageError } from '../lib/args.mjs';
import { LANGS, loadShops, loadSite } from '../lib/data.mjs';
import { DIRS } from '../lib/paths.mjs';
import { monthRange, previousMonth, renderReport, reportCsv } from '../lib/report.mjs';
import { openSource, SOURCE_HELP } from '../lib/source.mjs';

export const usage = `Write a shop's monthly report: how many people opened each product, viewed it in 3D,
opened the room view, and tapped to contact the shop.

  node tools/cli.mjs report --shop <shop-id> [--month YYYY-MM] [--lang am|en] [options]

  --month <YYYY-MM>  default: the current month in Addis Ababa
  --lang am|en       language of the report (default: the shop's language)
${SOURCE_HELP}

Writes reports/<shop>-<month>-<lang>.html (send it or print it) and a .csv of the product table.`;

export async function run(argv) {
  const { options } = parseArgs(argv);
  const shopId = text(options, 'shop', { required: true });
  const month = text(options, 'month') ?? addisDay(Date.now()).slice(0, 7);
  const range = monthRange(month);
  const shops = await loadShops();
  const shop = shops.find((candidate) => candidate.id === shopId);
  if (!shop) throw new UsageError(`There is no shop "${shopId}". Shops: ${shops.map((s) => s.id).join(', ') || '(none)'}.`);
  const lang = text(options, 'lang') ?? shop.defaultLang ?? 'am';
  if (!LANGS.includes(lang)) throw new UsageError('--lang must be am or en.');

  const source = await openSource(options);
  let report;
  let previous;
  try {
    report = await source.report({ shop: shopId, from: range.from, to: range.to });
    const before = monthRange(previousMonth(month));
    previous = await source.report({ shop: shopId, from: before.from, to: before.to });
  } finally {
    source.close();
  }

  const site = await loadSite();
  await mkdir(DIRS.reports, { recursive: true });
  const base = path.join(DIRS.reports, `${shopId}-${month}-${lang}`);
  await writeFile(`${base}.html`, renderReport({ site, shop, report, previous, lang, month, generatedOn: addisDay(Date.now()) }), 'utf8');
  await writeFile(`${base}.csv`, reportCsv({ shop, report }), 'utf8');

  const t = report.totals;
  console.log(`${shop.name?.en || shop.name?.am}, ${month} (from ${source.where})`);
  console.log(`  People who opened a product   ${t.visitors}`);
  console.log(`  Looked at a product in 3D     ${t.views3d}`);
  console.log(`  Tapped "View in your room"    ${t.arTaps}`);
  console.log(`  Room view opened              ${t.arOpens}`);
  console.log(`  Tapped to contact the shop    ${t.contacts}`);
  if (report.phones.checked > 0) console.log(`  Phones offered the room view  ${report.phones.arButton} of ${report.phones.checked} checked`);
  if (report.load.count > 0) console.log(`  3D load time                  median ${(report.load.medianMs / 1000).toFixed(1)} s over ${report.load.count} loads`);
  console.log(`\nWrote reports/${path.basename(base)}.html and .csv`);
  return 0;
}
