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
  // Client hints as Chrome itself sends them; the page uses the "Google Chrome" brand to know it is not in an app.
  userAgentMetadata: phoneHints('Google Chrome'),
};

/** The same phone inside an app's WebView that hides "; wv)" from its user agent (seen with Telegram). */
export const PHONE_IN_APP = { ...PHONE, userAgentMetadata: phoneHints('Android WebView') };

function phoneHints(brand) {
  const brands = [{ brand: 'Chromium', version: '141' }, { brand, version: '141' }, { brand: 'Not=A?Brand', version: '24' }];
  return { brands, platform: 'Android', platformVersion: '13', architecture: '', model: 'Pixel 7', mobile: true };
}

export async function phoneUserAgent(page, phone = PHONE) {
  await page.setUserAgent(phone.userAgent, phone.userAgentMetadata);
}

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

  // "Will it fit?" on three kinds of product: the first one (all three sides), a wall item, a flat one.
  const all = shops.filter((candidate) => candidate.active !== false).flatMap((candidate) => candidate.products ?? []).filter((candidate) => candidate.active !== false);
  const wall = all.find((candidate) => candidate.placement === 'wall');
  const flat = all.find((candidate) => candidate.placement !== 'wall' && candidate.dimensionsCm.height < 5);
  const fill = (values) => async (page) => {
    await page.click('#fit summary');
    for (const [axis, value] of Object.entries(values)) await page.type(`#fit-${axis}`, String(value));
    await page.click('#fit-form button[type=submit]');
    await page.$eval('#fit', (el) => el.scrollIntoView());
  };

  // Keep the page from following the AR link (there is no AR app on a computer); the page then reports a failure.
  const catchTaps = (page) =>
    page.evaluateOnNewDocument(() => {
      HTMLAnchorElement.prototype.click = function () {};
    });
  const tapArAndWait = (name) => async (page) => {
    await page.waitForSelector('#ar-button:not([hidden])', { timeout: 10000 });
    await page.click('#ar-button');
    await page.waitForSelector(`[data-notice="${name}"]:not([hidden])`, { timeout: 10000 });
    await page.$eval('.actions', (el) => el.scrollIntoView());
  };

  const fakeWebXr = async (page) => {
    await page.$eval('model-viewer', (el) => {
      el.style.position = 'fixed'; // WebXR's DOM overlay fills the screen
      el.style.zIndex = '10';
      el.style.background = '#8a8178'; // stands in for the camera picture
      el.dispatchEvent(new CustomEvent('ar-status', { detail: { status: 'session-started' } }));
      el.dispatchEvent(new CustomEvent('camera-change', { detail: { source: 'none' } }));
    });
    await new Promise((done) => setTimeout(done, 800));
  };
  const sofa = all.find((candidate) => candidate.category === 'sofa');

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
          // Inside an app that hides itself (Telegram, seen on a real phone): after a failed AR tap, the Chrome button.
          { name: 'product-in-app', path: `/p/${product.code}/?lang=en`, wait: loaded, phone: PHONE_IN_APP, setup: catchTaps, act: tapArAndWait('inAppAndroid') },
          { name: 'product-in-app-am', path: `/p/${product.code}/`, wait: loaded, phone: PHONE_IN_APP, setup: catchTaps, act: tapArAndWait('inAppAndroid') },
          // The WebXR overlay, faked by sending model-viewer's "session-started" (no AR on a computer):
          // it checks the layout of banner, lines, footprint and hints, not how they look over a camera.
          { name: 'product-ar-overlay', path: `/p/${product.code}/?lang=en`, wait: loaded, act: fakeWebXr, view: true },
          { name: 'product-ar-overlay-am', path: `/p/${product.code}/`, wait: loaded, act: fakeWebXr, view: true },
          { name: 'product-fit', path: `/p/${product.code}/`, act: fill({ width: product.dimensionsCm.width - 10, depth: product.dimensionsCm.depth + 1 }), view: true },
        ]
      : []),
    ...(sofa ? [{ name: 'product-sizes-sofa', path: `/p/${sofa.code}/?lang=en`, wait: loaded, click: '#size-toggle' }] : []),
    ...(wall ? [{ name: 'product-ar-overlay-wall', path: `/p/${wall.code}/?lang=en`, wait: loaded, act: fakeWebXr, view: true }] : []),
    ...(wall ? [{ name: 'product-fit-wall', path: `/p/${wall.code}/?lang=en`, act: fill({ width: wall.dimensionsCm.width + 40, height: wall.dimensionsCm.height + 30 }), view: true }] : []),
    ...(flat ? [{ name: 'product-fit-flat', path: `/p/${flat.code}/?lang=en`, act: fill({ width: flat.dimensionsCm.depth + 10, depth: flat.dimensionsCm.width + 20 }), view: true }] : []),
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
          await phoneUserAgent(page, entry.phone);
        }
        if (entry.setup) await entry.setup(page);
        await page.goto(base + entry.path, { waitUntil: 'load', timeout: 60000 });
        if (entry.wait) await page.waitForFunction(entry.wait, { timeout: 60000 });
        if (entry.click) {
          await page.click(entry.click);
          await new Promise((done) => setTimeout(done, 600));
        }
        if (entry.act) await entry.act(page);
        // Scroll to the bottom and back so pictures that load lazily are in the screenshot.
        if (!entry.view) await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 600) {
            window.scrollTo(0, y);
            await new Promise((done) => setTimeout(done, 80));
          }
          window.scrollTo(0, 0);
        });
        await new Promise((done) => setTimeout(done, 1200));
        const file = path.join(outDir, `${entry.name}.png`);
        // view: just what is on screen after the action (the answer), not the whole page.
        await page.screenshot({ path: file, fullPage: !entry.view });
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
