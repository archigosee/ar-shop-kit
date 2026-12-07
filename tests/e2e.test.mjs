/**
 * Browser smoke test: build the real site, serve it, and drive it like a phone would.
 * It proves the pages work and the numbers are recorded. It cannot prove AR works:
 * a desktop browser has no camera tracking, so the test stops at "the phone was handed
 * the right AR request". Skipped when no Chrome or Edge is installed.
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { openSqlite } from '../api/sqlite.mjs';
import { needsClearance } from '../site/assets/arview.js';
import { PHONE, PHONE_IN_APP, phoneUserAgent } from '../tools/commands/shots.mjs';
import { buildSite } from '../tools/lib/build.mjs';
import { DIRS } from '../tools/lib/paths.mjs';
import { findBrowser, launchBrowser } from '../tools/lib/posters.mjs';
import { startServer } from '../tools/lib/server.mjs';

const skip = findBrowser() ? false : 'no Chrome or Edge on this computer';
let tmp;
let db;
let server;
let browser;
let base;
let shop;
let product;

before(async () => {
  if (skip) return;
  tmp = await mkdtemp(path.join(os.tmpdir(), 'ar-kit-e2e-'));
  const built = await buildSite({ dirs: { ...DIRS, dist: path.join(tmp, 'dist') } });
  const usable = (candidate) => candidate.active !== false && candidate.products.length;
  shop = built.shops.find((candidate) => candidate.id === 'demo-furniture' && usable(candidate)) ?? built.shops.find(usable);
  product = shop.products.find((candidate) => candidate.active !== false);
  db = openSqlite(path.join(tmp, 'data.sqlite'));
  server = await startServer({ root: path.join(tmp, 'dist'), db, adminToken: 'e2e', port: 0 });
  base = `http://127.0.0.1:${server.port}`;
  browser = await launchBrowser();
});

after(async () => {
  if (skip) return;
  await browser?.close();
  await server?.close();
  db?.close();
  await rm(tmp, { recursive: true, force: true });
});

async function phonePage(phone = PHONE) {
  const page = await browser.newPage();
  await page.setViewport(phone.viewport);
  await phoneUserAgent(page, phone);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.errors = errors;
  return page;
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const eventTypes = async (session) => (await db.all('SELECT type FROM events WHERE session = ? ORDER BY id', [session])).map((row) => row.type);
const sessionOf = (page) => page.evaluate(() => sessionStorage.getItem('sid'));

test('product page: 3D loads, AR is offered, and the phone is handed a true-size AR request', { skip, timeout: 120000 }, async () => {
  const page = await phonePage();
  // Catch the link the page "taps" to open Android's Scene Viewer instead of following it.
  await page.evaluateOnNewDocument(() => {
    HTMLAnchorElement.prototype.click = function () {
      window.__tapped = this.getAttribute('href');
    };
  });
  await page.goto(`${base}/p/${product.code}/?s=qr`, { waitUntil: 'load' });
  await page.waitForSelector('#viewer.is-loaded', { timeout: 60000 });
  await page.waitForSelector('#ar-button:not([hidden])', { timeout: 10000 });
  assert.equal(await page.$eval('html', (el) => el.dataset.lang), shop.defaultLang ?? 'am');
  assert.equal(await page.$eval('#load-3d', (el) => el.hidden), true, 'the "Show in 3D" button goes away once loaded');

  await page.click('#ar-button');
  const intent = await page.evaluate(() => window.__tapped);
  assert.match(intent, /^intent:\/\/arvr\.google\.com\/scene-viewer\//);
  const query = new URLSearchParams(intent.slice(intent.indexOf('?') + 1, intent.indexOf('#Intent')));
  assert.equal(query.get('resizable'), 'false', 'the customer must not be able to resize the product in AR');
  assert.equal(query.get('mode'), 'ar_preferred');
  assert.match(query.get('file'), new RegExp(`^${base}/m/.+\\.glb`));
  assert.equal(query.get('link'), `http://localhost:8787/p/${product.code}/`.replace('http://localhost:8787', new URL(query.get('link')).origin));
  assert.ok(query.get('title').includes(String(product.dimensionsCm.width)), 'the AR title carries the measurements');

  // No AR app exists on a desktop, so the page should notice and say so instead of failing silently.
  await page.waitForSelector('[data-notice="arFailed"]:not([hidden])', { timeout: 10000 });
  const types = await eventTypes(await sessionOf(page));
  for (const expected of ['open', 'load', 'cap', 'ar_tap', 'ar_fail']) assert.ok(types.includes(expected), `missing "${expected}" in ${types}`);
  const [row] = await db.all("SELECT source, shop, product FROM events WHERE type = 'open' AND session = ?", [await sessionOf(page)]);
  assert.deepEqual({ ...row }, { source: 'qr', shop: shop.id, product: product.code });
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('room-view overlay: size before Scene Viewer, footprint drawn, banner shown in WebXR', { skip, timeout: 120000 }, async () => {
  const page = await phonePage();
  await page.goto(`${base}/p/${product.code}/?lang=en`, { waitUntil: 'load' });
  await page.waitForSelector('#viewer.is-loaded', { timeout: 60000 });
  await page.waitForSelector('#ar-button:not([hidden])', { timeout: 10000 });
  // No WebXR here, so the phone would use Scene Viewer: the size and hints are on the page before the tap.
  const before = await page.$eval('#ar-before', (el) => (el.hidden ? '' : el.textContent));
  const d = product.dimensionsCm;
  assert.ok(before.includes(`Real size: ${d.width} × ${d.depth} × ${d.height} cm. You cannot resize it.`), before);

  // Measurements, with the footprint for a floor product, drawn on the model.
  await page.click('#size-toggle');
  await page.waitForFunction(() => {
    const shape = document.querySelector('.dim-lines .footprint');
    return !shape || (shape.getAttribute('points') || '').split(' ').length === 4;
  }, { timeout: 10000 });
  const labels = await page.$$eval('.dim:not(.dim--clearance) b', (els) => els.map((el) => el.textContent));
  assert.deepEqual(labels, [String(d.width), String(d.depth), String(d.height)]);
  const band = needsClearance(product.category, product.placement);
  assert.equal(await page.$eval('.dim-lines', (svg) => !!svg.querySelector('.clearance')), band, `free-space band for "${product.category}"`);
  if (band) assert.match(await page.$eval('.dim--clearance', (el) => el.textContent), /60 cm free in front/);

  // What model-viewer says when WebXR starts: the banner and hints show over the camera picture.
  assert.equal(await page.$eval('.ar-overlay__banner', (el) => el.offsetParent === null), true, 'hidden outside AR');
  await page.$eval('model-viewer', (el) => el.dispatchEvent(new CustomEvent('ar-status', { detail: { status: 'session-started' } })));
  assert.equal(await page.$eval('.ar-overlay__banner', (el) => el.offsetParent !== null), true, 'shown in AR');
  assert.equal(await page.$eval('model-viewer #ar-overlay', (el) => !!el), true, 'the overlay lives inside the viewer (the WebXR DOM overlay)');

  // The joystick shows only if the page found model-viewer's AR internals: this proves the lookup works.
  if (product.placement !== 'wall') assert.equal(await page.$eval('#ar-controls', (el) => !el.hidden), true, 'joystick and turn buttons shown');
  // "Hide measurements" clears lines, labels, banner and hints; tapping again brings them back.
  await page.click('#ar-sizes');
  assert.equal(await page.$eval('.ar-overlay__banner', (el) => el.offsetParent === null), true, 'banner hidden');
  assert.equal(await page.$eval('.dim-lines', (el) => getComputedStyle(el).display), 'none');
  assert.equal(await page.$eval('#ar-sizes', (el) => el.getAttribute('aria-pressed')), 'false');
  await page.click('#ar-sizes');
  assert.equal(await page.$eval('.ar-overlay__banner', (el) => el.offsetParent !== null), true, 'banner back');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('inside an app that hides itself (the Telegram bug), a failed AR tap offers the one-tap Chrome button', { skip, timeout: 120000 }, async () => {
  // Same user agent as Chrome (no "; wv)", no TelegramWebview object); only the client hints say WebView.
  const page = await phonePage(PHONE_IN_APP);
  await page.evaluateOnNewDocument(() => {
    HTMLAnchorElement.prototype.click = function () {};
  });
  await page.goto(`${base}/p/${product.code}/`, { waitUntil: 'load' });
  await page.waitForSelector('#ar-button:not([hidden])', { timeout: 60000 });
  await page.click('#ar-button');
  await page.waitForSelector('[data-notice="inAppAndroid"]:not([hidden])', { timeout: 10000 });
  assert.equal(await page.$eval('[data-notice="noAr"]', (el) => el.hidden), true);
  assert.equal(await page.$eval('[data-notice="arFailed"]', (el) => el.hidden), true);
  const href = await page.$eval('#open-in-chrome', (el) => el.getAttribute('href'));
  assert.match(href, new RegExp(`^intent://[^/]+/p/${product.code}/#Intent;scheme=`));
  assert.match(href, /package=com.android.chrome;end$/);
  const box = await page.$eval('#open-in-chrome', (el) => el.getBoundingClientRect().height);
  assert.ok(box >= 48, `the Chrome button is a big button (${box}px tall)`);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('language switch flips the page and is remembered; measurements can be drawn on the model', { skip, timeout: 120000 }, async () => {
  const page = await phonePage();
  await page.goto(`${base}/p/${product.code}/`, { waitUntil: 'load' });
  await page.waitForSelector('#viewer.is-loaded', { timeout: 60000 });
  const visible = () => page.$eval('.product__name', (el) => [...el.querySelectorAll('span')].filter((s) => getComputedStyle(s).display !== 'none').map((s) => s.lang));
  const first = (await visible())[0];
  await page.click('[data-lang-toggle]');
  const second = (await visible())[0];
  assert.notEqual(first, second);
  await page.reload({ waitUntil: 'load' });
  assert.equal((await visible())[0], second, 'the choice survives a reload');

  await page.waitForSelector('#viewer.is-loaded', { timeout: 60000 });
  await page.click('#size-toggle');
  await wait(500);
  const labels = await page.$$eval('#viewer .dim b', (els) => els.map((el) => el.textContent));
  assert.deepEqual(labels.sort(), [product.dimensionsCm.width, product.dimensionsCm.depth, product.dimensionsCm.height].map(String).sort());
  const drawn = await page.$$eval('#viewer .dim-lines line', (els) => els.filter((el) => el.getAttribute('x1') !== null).length);
  assert.equal(drawn, 3);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('"Will it fit?" answers on the phone and sends nothing', { skip, timeout: 120000 }, async () => {
  const page = await phonePage();
  await page.goto(`${base}/p/${product.code}/`, { waitUntil: 'load' });
  const session = await sessionOf(page);
  const d = product.dimensionsCm;
  await page.click('#fit summary');
  await page.waitForSelector('#fit-form:not([hidden])');
  const verdict = () => page.$$eval('#fit-result [data-verdict]:not([hidden])', (els) => els.map((el) => el.dataset.verdict));

  await page.click('#fit-form button[type=submit]');
  assert.deepEqual(await verdict(), ['empty']);

  await page.type('#fit-width', String(d.width - 10));
  await page.click('#fit-form button[type=submit]');
  assert.deepEqual(await verdict(), ['no']);
  const shown = await page.$$eval('[data-axis="width"] [data-n]', (els) => els.filter((b) => b.offsetParent).map((b) => b.textContent));
  assert.deepEqual(shown, ['10'], 'one visible number, in the chosen language, for the "too big" sentence');

  await page.$eval('#fit-width', (el) => { el.value = ''; });
  await page.type('#fit-width', String(d.width + 30));
  await page.click('#fit-form button[type=submit]');
  assert.deepEqual(await verdict(), ['fits']);
  assert.equal(await page.$eval('[data-axis="depth"]', (el) => el.hidden), true, 'an empty field gives no row');

  await wait(1500);
  // The page itself may record opening and loading the 3D model; the fit check adds nothing of its own.
  const types = new Set(await eventTypes(session));
  for (const type of types) assert.ok(['open', 'load', 'cap', 'load_fail'].includes(type), `unexpected event "${type}"`);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a laptop gets the 3D view and a QR code instead of an AR button', { skip, timeout: 120000 }, async (t) => {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36');
  await page.goto(`${base}/p/${product.code}/`, { waitUntil: 'load' });
  await page.waitForSelector('#viewer.is-loaded', { timeout: 60000 });
  await wait(4500);
  assert.equal(await page.$eval('#ar-button', (el) => el.hidden), true);
  // The QR block is shown by a (hover: hover) and (pointer: fine) media query. Headless Chrome on
  // Linux (CI) reports no mouse at all, so only check it where the browser can match that query.
  const laptopMedia = await page.evaluate(() => matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)').matches);
  if (laptopMedia) assert.equal(await page.$eval('.desktop-qr', (el) => getComputedStyle(el).display), 'flex');
  else t.diagnostic('this browser reports no fine pointer, so the desktop QR check was skipped');
  assert.equal(await page.$$eval('[data-notice]:not([hidden])', (els) => els.length), 0, 'a laptop gets no "your phone cannot" message');
  await page.close();
});

test('catalogue lists the active products; ?notrack=1 keeps a device out of the numbers', { skip, timeout: 60000 }, async () => {
  const page = await phonePage();
  await page.goto(`${base}/s/${shop.id}/?notrack=1`, { waitUntil: 'load' });
  const cards = await page.$$eval('.card', (els) => els.map((el) => el.getAttribute('href')));
  assert.deepEqual(cards, shop.products.filter((p) => p.active !== false).map((p) => `/p/${p.code}/`));
  await wait(300);
  assert.deepEqual(await eventTypes(await sessionOf(page)), []);
  await page.goto(`${base}/s/${shop.id}/?notrack=0`, { waitUntil: 'load' });
  await wait(300);
  assert.deepEqual(await eventTypes(await sessionOf(page)), ['open']);
  await page.close();
});

test('phone census: detects the phone, times the 3D load, records the answer, and saves', { skip, timeout: 120000 }, async () => {
  const page = await phonePage();
  await page.evaluateOnNewDocument(() => {
    HTMLAnchorElement.prototype.click = function () {};
  });
  await page.goto(`${base}/census/`, { waitUntil: 'load' });
  await page.waitForSelector('#load-ok:not([hidden])', { timeout: 60000 });
  await page.waitForSelector('#ar-button:not([hidden])', { timeout: 10000 });
  assert.equal(await page.$eval('#label', (el) => el.value), 'Pixel 7');
  await page.click('#ar-button');
  await page.click('[data-answer="3d-only"]');
  await page.type('#note', 'e2e test');
  await page.click('#save');
  await page.waitForSelector('#saved:not([hidden])', { timeout: 10000 });
  const rows = await db.all('SELECT label, platform, loaded, can_ar, ar_tapped, ar_answer, note FROM census', []);
  assert.equal(rows.length, 1);
  assert.deepEqual({ ...rows[0] }, { label: 'Pixel 7', platform: 'Android 13', loaded: 1, can_ar: 1, ar_tapped: 1, ar_answer: '3d-only', note: 'e2e test' });
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('an unknown address gets the bilingual "not found" page with a 404 status', { skip, timeout: 60000 }, async () => {
  const page = await phonePage();
  const response = await page.goto(`${base}/p/nosuch/`, { waitUntil: 'load' });
  assert.equal(response.status(), 404);
  assert.ok((await page.content()).includes('This page does not exist.'));
  await page.close();
});
