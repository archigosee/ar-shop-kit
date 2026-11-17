import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { openSqlite } from '../../api/sqlite.mjs';
import { parseArgs, text } from '../lib/args.mjs';
import { loadShops } from '../lib/data.mjs';
import { DIRS } from '../lib/paths.mjs';
import { launchBrowser } from '../lib/posters.mjs';
import { startServer } from '../lib/server.mjs';

export const usage = `Take screenshots of the built site as a phone would show it, into var/shots/.
A quick way to look at every page after a change, without picking up a phone.

  node tools/cli.mjs shots [--only product]

Build first. Uses Chrome or Edge on this computer. It cannot test AR itself: only a real phone can.`;

export const PHONE = {
  viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
};

export async function run(argv) {
  const { options } = parseArgs(argv);
  const only = text(options, 'only');
  if (!existsSync(path.join(DIRS.dist, 'index.html'))) {
    console.error('There is no built site yet. Run: node tools/cli.mjs build');
    return 1;
  }
  const shops = await loadShops();
  const shop = shops.find((candidate) => candidate.active !== false && candidate.products?.length);
  const product = shop?.products.find((candidate) => candidate.active !== false);

  const dbFile = path.join(os.tmpdir(), `ar-shots-${process.pid}.sqlite`);
  const db = openSqlite(dbFile);
  const { port, close } = await startServer({ root: DIRS.dist, db, port: 0 });
  const base = `http://127.0.0.1:${port}`;
  const outDir = path.join(DIRS.var, 'shots');
  await mkdir(outDir, { recursive: true });

  const loaded = "document.querySelector('#viewer.is-loaded') !== null";
  const pages = [
    { name: 'home', path: '/' },
    ...(shop ? [{ name: 'catalogue', path: `/s/${shop.id}/` }, { name: 'tags', path: `/s/${shop.id}/tags/`, desktop: true }] : []),
    ...(product
      ? [
          { name: 'product', path: `/p/${product.code}/`, wait: loaded },
          { name: 'product-en', path: `/p/${product.code}/?lang=en`, wait: loaded },
          { name: 'product-sizes', path: `/p/${product.code}/?lang=en`, wait: loaded, click: '#size-toggle' },
          { name: 'product-desktop', path: `/p/${product.code}/?lang=en`, wait: loaded, desktop: true },
        ]
      : []),
    { name: 'census', path: '/census/', wait: "document.querySelector('#load-ok:not([hidden]), #load-bad:not([hidden])') !== null" },
    { name: 'lab', path: '/lab/' },
    { name: 'not-found', path: '/no-such-page/' },
  ].filter((entry) => !only || entry.name.startsWith(only));

  const browser = await launchBrowser();
  let failed = 0;
  try {
    for (const entry of pages) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      try {
        if (entry.desktop) await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
        else {
          await page.setViewport(PHONE.viewport);
          await page.setUserAgent(PHONE.userAgent);
        }
        await page.goto(base + entry.path, { waitUntil: 'load', timeout: 60000 });
        if (entry.wait) await page.waitForFunction(entry.wait, { timeout: 60000 });
        if (entry.click) {
          await page.click(entry.click);
          await new Promise((done) => setTimeout(done, 600));
        }
        // Scroll to the bottom and back so pictures that load lazily are in the screenshot.
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 600) {
            window.scrollTo(0, y);
            await new Promise((done) => setTimeout(done, 80));
          }
          window.scrollTo(0, 0);
        });
        await new Promise((done) => setTimeout(done, 1200));
        const file = path.join(outDir, `${entry.name}.png`);
        await page.screenshot({ path: file, fullPage: true });
        const real = errors.filter((message) => !/favicon|404 \(Not Found\)/.test(message) || entry.name !== 'not-found');
        console.log(`  ${real.length ? 'WARN' : 'ok  '} ${entry.name.padEnd(16)} var/shots/${entry.name}.png${real.length ? `   page errors: ${real.join(' | ')}` : ''}`);
        if (real.length) failed++;
      } catch (error) {
        failed++;
        console.log(`  FAIL ${entry.name.padEnd(16)} ${error.message}${errors.length ? `   page errors: ${errors.join(' | ')}` : ''}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
    await close();
    db.close();
    for (const suffix of ['', '-wal', '-shm']) await rm(dbFile + suffix, { force: true });
  }
  return failed === 0 ? 0 : 1;
}
