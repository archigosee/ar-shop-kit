import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REPORT } from '../site/i18n.mjs';
import { censusCsv, summarise } from '../tools/commands/census.mjs';
import { modelStats } from '../tools/commands/stats.mjs';
import { groupSources, monthRange, niceMax, previousMonth, renderReport, reportCsv } from '../tools/lib/report.mjs';

const shop = {
  id: 'bole',
  name: { en: 'Bole <Furniture> & Co', am: 'ቦሌ ፈርኒቸር' },
  products: [
    { code: 'aaaaa', name: { en: 'Sofa, "big"', am: 'ሶፋ' }, active: true },
    { code: 'bbbbb', name: { en: 'Chair', am: 'ወንበር' }, active: true },
    { code: 'ccccc', name: { en: 'Retired', am: 'የቆየ' }, active: false },
  ],
};
const site = { brand: { en: 'Bete 3D', am: 'ቤቴ 3D' } };
const emptyReport = (from = '2026-11-01', to = '2026-11-30') => ({
  shop: 'bole', from, to,
  totals: { visitors: 0, views3d: 0, arTaps: 0, arOpens: 0, arPlaced: 0, contacts: 0 },
  products: [], catalogueVisitors: 0, sources: {}, days: [], phones: { checked: 0, arButton: 0, arCertain: 0 }, load: { count: 0, medianMs: null, p90Ms: null },
});
const busyReport = () => ({
  ...emptyReport(),
  totals: { visitors: 10, views3d: 8, arTaps: 4, arOpens: 3, arPlaced: 0, contacts: 2 },
  products: [{ code: 'aaaaa', visitors: 7, views3d: 6, arTaps: 3, arOpens: 2, contacts: 2, bySource: { qr: 4, tg: 2, ig: 1 } }],
  sources: { qr: 4, tg: 5, ig: 1 },
  days: [{ day: '2026-11-03', visitors: 4, arOpens: 1 }, { day: '2026-11-10', visitors: 6, arOpens: 2 }],
  phones: { checked: 9, arButton: 6, arCertain: 2 },
});

test('months: ranges, lengths, and the month before', () => {
  assert.deepEqual(monthRange('2026-02'), { from: '2026-02-01', to: '2026-02-28', year: 2026, monthIndex: 1 });
  assert.equal(monthRange('2028-02').to, '2028-02-29');
  assert.equal(previousMonth('2026-01'), '2025-12');
  assert.throws(() => monthRange('2026-13'), /not a month/);
  assert.throws(() => monthRange('Nov 2026'), /not a month/);
});

test('axis tops are round and their halves are whole numbers', () => {
  for (const [value, top] of [[0, 4], [3, 4], [5, 10], [10, 10], [11, 20], [21, 40], [45, 50], [51, 100], [130, 200], [450, 500]]) {
    assert.equal(niceMax(value), top, `niceMax(${value})`);
    assert.equal(niceMax(value) % 2, 0);
  }
});

test('sources outside QR, Telegram and showroom are grouped as "other"', () => {
  assert.deepEqual(groupSources({ qr: 3, tg: 2, ig: 1, direct: 4, web: 1 }), { qr: 3, tg: 2, showroom: 0, other: 6 });
});

test('the report escapes shop text, lists every active product, and is written in one language', () => {
  const en = renderReport({ site, shop, report: busyReport(), lang: 'en', month: '2026-11', generatedOn: '2026-11-17' });
  assert.match(en, /<html lang="en">/);
  assert.match(en, /Bole &lt;Furniture&gt; &amp; Co/);
  assert.doesNotMatch(en, /<Furniture>/);
  assert.match(en, /Sofa, &quot;big&quot;/);
  assert.match(en, /10 people opened your products\. 3 of them opened the room view\./);
  assert.match(en, />bbbbb</, 'a product nobody opened still gets its row');
  assert.doesNotMatch(en, /ccccc/, 'a retired product with no visits is left out');
  assert.match(en, /6 of the 9 phones we could check \(67%\)/);
  assert.match(en, /November 2026/);
  assert.doesNotMatch(en, /ሶፋ/, 'an English report carries no Amharic product names');

  const am = renderReport({ site, shop, report: busyReport(), lang: 'am', month: '2026-11', generatedOn: '2026-11-17' });
  assert.match(am, /<html lang="am">/);
  assert.match(am, /ቦሌ ፈርኒቸር/);
  assert.match(am, /ኖቬምበር 2026/);
});

test('the daily line stops at today instead of showing future days as zero', () => {
  const html = renderReport({ site, shop, report: busyReport(), lang: 'en', month: '2026-11', generatedOn: '2026-11-17' });
  const points = JSON.parse(/<script type="application\/json" id="days">(.*?)<\/script>/s.exec(html)[1]).points;
  assert.equal(points.length, 17);
  assert.equal(points.at(-1).label, '17 November');
  assert.equal(points[2].value, 4);
  assert.ok(points.at(-1).x < 60, 'the axis still spans the whole month');
});

test('an empty month says so plainly and draws no charts', () => {
  const html = renderReport({ site, shop, report: emptyReport(), lang: 'en', month: '2026-11', generatedOn: '2026-11-30' });
  assert.match(html, /No visits were recorded in this period\./);
  assert.doesNotMatch(html, /id="plot"/);
  assert.doesNotMatch(html, /class="split"/);
});

test('changes against last month are worded, not just signed', () => {
  const previous = { ...emptyReport('2026-10-01', '2026-10-31'), totals: { visitors: 12, views3d: 8, arTaps: 1, arOpens: 1, arPlaced: 0, contacts: 2 } };
  const html = renderReport({ site, shop, report: busyReport(), previous, lang: 'en', month: '2026-11', generatedOn: '2026-11-30' });
  assert.match(html, /2 fewer than in October/);
  assert.match(html, /2 more than in October/);
  assert.match(html, /Same as in October/);
});

test('every report sentence exists in both languages', () => {
  for (const [key, entry] of Object.entries(REPORT)) {
    if (key === 'months') {
      assert.equal(entry.en.length, 12);
      assert.equal(entry.am.length, 12);
      continue;
    }
    for (const lang of ['en', 'am']) assert.ok(entry[lang]?.trim(), `REPORT.${key} has no ${lang} text`);
    const placeholders = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    assert.equal(placeholders(entry.am), placeholders(entry.en), `REPORT.${key}: the two languages must use the same {placeholders}`);
  }
});

test('the CSV has one row per product, a BOM for Excel, and quotes commas', () => {
  const csv = reportCsv({ shop, report: busyReport() });
  assert.ok(csv.startsWith('﻿code,name_en'));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[1], 'aaaaa,"Sofa, ""big""",ሶፋ,7,6,3,2,2,4,2,0,1');
  assert.equal(lines[2], 'bbbbb,Chair,ወንበር,0,0,0,0,0,0,0,0,0');
});

test('census summary counts answers, and Telegram separately', () => {
  const rows = [
    { ar_answer: 'ar', loaded: 1, load_ms: 2000, inapp: '' },
    { ar_answer: 'ar', loaded: 1, load_ms: 3000, inapp: 'telegram' },
    { ar_answer: '3d-only', loaded: 1, load_ms: 4000, inapp: 'telegram' },
    { ar_answer: 'no-button', loaded: 0, load_ms: null, inapp: '' },
    { ar_answer: 'not-tried', loaded: 1, load_ms: 1000, inapp: '' },
  ];
  const s = summarise(rows);
  assert.deepEqual(
    [s.phones, s.loaded3d, s.answered, s.arWorked, s.viewerOnly, s.noButton, s.telegramPhones, s.telegramAnswered, s.telegramWorked, s.medianLoadMs],
    [5, 4, 4, 2, 1, 1, 2, 2, 1, 3000],
  );
  assert.match(censusCsv([{ id: 1, label: 'Tecno, "Spark"', ua: 'x' }]), /1,,"Tecno, ""Spark"""/);
});

test('stats: minutes per model and the lowest setup fee leave sample models out', () => {
  const products = [
    { made: { method: 'ai', minutes: 90 } },
    { made: { method: 'ai', minutes: 150 } },
    { made: { method: 'blender', minutes: 60 } },
    { made: { method: 'sample', minutes: 5 } },
    { made: { method: 'generator' } },
  ];
  const s = modelStats(products, { hourlyRateEtb: 300, toolCostPerModelEtb: 50, multiplier: 3 });
  assert.equal(s.timed, 3);
  assert.equal(s.averageMinutes, 100);
  assert.equal(s.underTwoHours, true);
  assert.equal(Math.round(s.costEtb), 550); // 100 min at 300 Birr an hour = 500, plus 50 in tools
  assert.equal(s.minimumFeeEtb, 1650);
  assert.deepEqual(s.methods.map((m) => [m.method, m.models]), [['ai', 2], ['blender', 1]]);
  assert.equal(modelStats(products, {}).minimumFeeEtb, null, 'no hourly rate set, so no fee is invented');
});
