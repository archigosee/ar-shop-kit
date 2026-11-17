import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, text } from '../lib/args.mjs';
import { BuildError, buildSite } from '../lib/build.mjs';
import { DIRS } from '../lib/paths.mjs';

export const usage = `Build the website into dist/.

  node tools/cli.mjs build [--url https://your-site.example]

  --url   the public address of the site. It is written into every QR code and link preview,
          so set the real one before printing price tags. Default: "baseUrl" in data/site.json
          (or the SITE_URL environment variable).

The build stops if a model is the wrong size, too heavy, or in a format phones cannot open.`;

/** Shared with `dev`: build and print the outcome. Returns the result, or null if it failed. */
export async function buildAndPrint({ baseUrl, quiet = false } = {}) {
  const started = Date.now();
  try {
    const result = await buildSite({ baseUrl });
    for (const warning of result.warnings) console.log(`  note  ${warning}`);
    // The links to post: one row per live product, with its Telegram-tagged link and its QR picture.
    const cell = (value) => (/[",\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value));
    const rows = result.links.map((l) => [l.shop, l.code, l.name, l.url, l.telegramUrl, `dist/qr/${l.code}.png`].map(cell).join(','));
    await mkdir(DIRS.var, { recursive: true });
    await writeFile(path.join(DIRS.var, 'links.csv'), `﻿shop,code,name,link,telegram_link,qr_picture\r\n${rows.join('\r\n')}\r\n`, 'utf8');
    if (!quiet) {
      console.log(`Built ${result.pages} pages for ${result.baseUrl} in ${((Date.now() - started) / 1000).toFixed(1)} s -> dist/`);
      console.log('  links to post on Telegram, one per product: var/links.csv');
      for (const shop of result.shops) {
        console.log(`  ${shop.id}: catalogue ${result.baseUrl}/s/${shop.id}/   price tags ${result.baseUrl}/s/${shop.id}/tags/`);
      }
    }
    if (/^http:\/\/(localhost|127\.0\.0\.1)/.test(result.baseUrl) && !quiet) {
      console.log('  note  QR codes point at this computer. Build with --url <public address> before printing or sharing them.');
    }
    return result;
  } catch (error) {
    if (!(error instanceof BuildError)) throw error;
    console.error(error.message);
    for (const problem of error.problems) console.error(`  PROBLEM  ${problem}`);
    return null;
  }
}

export async function run(argv) {
  const { options } = parseArgs(argv);
  const result = await buildAndPrint({ baseUrl: text(options, 'url') });
  return result ? 0 : 1;
}
