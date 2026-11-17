import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { DIRS } from '../lib/paths.mjs';
import { openSource, SOURCE_HELP } from '../lib/source.mjs';

export const usage = `Show the phone census: which phones loaded 3D, and which launched AR.
This answers the biggest open question in the plan: what share of phones around you can do AR?

  node tools/cli.mjs census [options]

${SOURCE_HELP}

Also writes reports/census.csv. Collect results by opening /census/ on every phone you can borrow.`;

const ANSWERS = {
  ar: 'AR worked',
  '3d-only': '3D viewer only',
  nothing: 'nothing happened',
  'no-button': 'no AR button',
  'not-answered': 'tapped, no answer',
  'not-tried': 'not tried',
};

/** Summary numbers for the census; exported for tests. */
export function summarise(rows) {
  const tried = rows.filter((row) => ['ar', '3d-only', 'nothing', 'no-button'].includes(row.ar_answer));
  const worked = tried.filter((row) => row.ar_answer === 'ar');
  const inTelegram = rows.filter((row) => row.inapp === 'telegram');
  const telegramTried = inTelegram.filter((row) => ['ar', '3d-only', 'nothing', 'no-button'].includes(row.ar_answer));
  const loads = rows.filter((row) => row.loaded === 1 && row.load_ms != null).map((row) => row.load_ms).sort((a, b) => a - b);
  return {
    phones: rows.length,
    loaded3d: rows.filter((row) => row.loaded === 1).length,
    answered: tried.length,
    arWorked: worked.length,
    viewerOnly: tried.filter((row) => row.ar_answer === '3d-only').length,
    nothing: tried.filter((row) => row.ar_answer === 'nothing').length,
    noButton: tried.filter((row) => row.ar_answer === 'no-button').length,
    telegramPhones: inTelegram.length,
    telegramAnswered: telegramTried.length,
    telegramWorked: telegramTried.filter((row) => row.ar_answer === 'ar').length,
    medianLoadMs: loads.length ? loads[Math.floor(loads.length / 2)] : null,
  };
}

export function censusCsv(rows) {
  const columns = ['id', 'day', 'label', 'model', 'platform', 'browser', 'inapp', 'network', 'memory', 'gpu', 'webgl', 'xr', 'can_ar', 'loaded', 'load_ms', 'ar_tapped', 'ar_signal', 'ar_answer', 'note', 'screen', 'source', 'ua'];
  const cell = (value) => {
    const s = value == null ? '' : String(value);
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return `﻿${[columns.join(','), ...rows.map((row) => columns.map((column) => cell(row[column])).join(','))].join('\r\n')}\r\n`;
}

export async function run(argv) {
  const { options } = parseArgs(argv);
  const source = await openSource(options);
  let rows;
  try {
    rows = await source.census();
  } finally {
    source.close();
  }
  if (rows.length === 0) {
    console.log('No census results yet. Open /census/ on a phone, finish the four steps, and tap Save.');
    return 0;
  }

  const pad = (value, width) => String(value ?? '').slice(0, width).padEnd(width);
  console.log(`${pad('#', 4)}${pad('Phone', 26)}${pad('System', 13)}${pad('Browser', 24)}${pad('3D', 9)}What happened in AR`);
  for (const row of rows) {
    const browser = `${row.browser || '?'}${row.inapp ? ` in ${row.inapp}` : ''}`;
    const loaded = row.loaded === 1 ? `${(row.load_ms / 1000).toFixed(1)} s` : 'failed';
    console.log(`${pad(row.id, 4)}${pad(row.label || row.model || '?', 26)}${pad(row.platform, 13)}${pad(browser, 24)}${pad(loaded, 9)}${ANSWERS[row.ar_answer] ?? row.ar_answer}`);
  }

  const s = summarise(rows);
  const share = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : 'n/a');
  console.log(`\n${s.phones} phone${s.phones === 1 ? '' : 's'} tested (from ${source.where})`);
  console.log(`  3D loaded            ${s.loaded3d} of ${s.phones} (${share(s.loaded3d, s.phones)})${s.medianLoadMs != null ? `, median ${(s.medianLoadMs / 1000).toFixed(1)} s` : ''}`);
  console.log(`  AR really worked     ${s.arWorked} of ${s.answered} with an answer (${share(s.arWorked, s.answered)})`);
  console.log(`  3D viewer only       ${s.viewerOnly}`);
  console.log(`  Nothing happened     ${s.nothing}`);
  console.log(`  No AR button         ${s.noButton}`);
  if (s.telegramPhones > 0) console.log(`  Inside Telegram      AR worked on ${s.telegramWorked} of ${s.telegramAnswered} with an answer`);
  else console.log('  Inside Telegram      not tested yet: open the link from a Telegram chat too');
  if (s.phones < 15) console.log(`\nThe plan asks for at least 15 phones before deciding; ${15 - s.phones} to go.`);
  else if (s.answered > 0 && s.arWorked / s.answered < 0.2) console.log('\nFew phones launch AR. Per the plan, the showroom-tablet version becomes the main product.');

  await mkdir(DIRS.reports, { recursive: true });
  await writeFile(path.join(DIRS.reports, 'census.csv'), censusCsv(rows), 'utf8');
  console.log('Wrote reports/census.csv');
  return 0;
}
