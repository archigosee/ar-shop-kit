import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { addisDay, handleApi, shopReport } from '../api/core.mjs';
import { openSqlite } from '../api/sqlite.mjs';

const file = path.join(os.tmpdir(), `ar-kit-api-test-${process.pid}.sqlite`);
let db;
let clock = Date.UTC(2026, 10, 16, 9, 0, 0); // 16 Nov 2026, 12:00 in Addis
const env = () => ({ db, adminToken: 'secret-token', now: () => clock });
const sid = (n) => n.toString(16).padStart(16, '0');

before(() => {
  db = openSqlite(file);
});
after(async () => {
  db.close();
  for (const suffix of ['', '-wal', '-shm']) await rm(file + suffix, { force: true });
});

function post(pathname, body, headers = {}) {
  return handleApi(
    new Request(`https://shop.test${pathname}`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain', 'user-agent': 'Mozilla/5.0 (Linux; Android 13) Chrome/141 Mobile', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    env(),
  );
}
const event = (overrides) => ({ t: 'open', shop: 'bole', p: 'abcde', sid: sid(1), src: 'qr', lang: 'am', inapp: '', ...overrides });
const count = async (sql = 'SELECT COUNT(*) AS n FROM events') => (await db.all(sql, []))[0].n;

test('a valid event is stored; the day is the Addis Ababa day, not the UTC day', async () => {
  clock = Date.UTC(2026, 10, 16, 22, 30, 0); // 22:30 UTC is already 01:30 on the 17th in Addis
  assert.equal((await post('/api/e', event({ sid: sid(900) }))).status, 204);
  const rows = await db.all('SELECT day, source, product FROM events WHERE session = ?', [sid(900)]);
  assert.deepEqual({ ...rows[0] }, { day: '2026-11-17', source: 'qr', product: 'abcde' });
  assert.equal(addisDay(Date.UTC(2026, 10, 30, 21, 0, 0)), '2026-12-01');
  await db.run('DELETE FROM events', []);
  clock = Date.UTC(2026, 10, 16, 9, 0, 0);
});

test('junk is rejected and nothing is stored', async () => {
  const bad = [
    '',
    'not json',
    '[1,2,3]',
    JSON.stringify(event({ t: 'purchase' })),
    JSON.stringify(event({ sid: 'short' })),
    JSON.stringify(event({ shop: 'Bole Furniture!' })),
    JSON.stringify(event({ p: '<script>' })),
    JSON.stringify(event({ shop: '', p: '' })),
    JSON.stringify(event({ note: 'x'.repeat(5000) })),
  ];
  for (const body of bad) assert.equal((await post('/api/e', body)).status, 400, body.slice(0, 40));
  assert.equal(await count(), 0);
});

test('another website cannot write events through a visitor\'s browser', async () => {
  assert.equal((await post('/api/e', event(), { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/e', event(), { origin: 'https://shop.test' })).status, 204);
  assert.equal(await count(), 1);
  await db.run('DELETE FROM events', []);
});

test('crawlers and link-preview bots are accepted but not counted', async () => {
  for (const agent of ['TelegramBot (like TwitterBot)', 'Mozilla/5.0 HeadlessChrome/141', 'Googlebot/2.1']) {
    assert.equal((await post('/api/e', event(), { 'user-agent': agent })).status, 204);
  }
  assert.equal(await count(), 0);
});

test('unknown sources are filed under "direct"; odd extras are dropped, not stored raw', async () => {
  await post('/api/e', event({ src: 'carrier-pigeon', lang: 'fr', d: 'DROP TABLE', ms: -5, inapp: 'Tele gram' }));
  const row = { ...(await db.all('SELECT source, lang, detail, ms, inapp FROM events', []))[0] };
  assert.deepEqual(row, { source: 'direct', lang: null, detail: null, ms: null, inapp: null });
  await db.run('DELETE FROM events', []);
});

test('the report counts people (visits), not hits, and splits them by product and source', async () => {
  const send = (body) => post('/api/e', event(body));
  // Visitor 1: scans a QR code, opens the sofa twice, views 3D, opens AR, contacts the shop.
  for (const t of ['open', 'open', 'cap', 'load', 'ar_tap', 'ar_open', 'contact']) {
    await send({ t, sid: sid(1), src: 'qr', p: 'sofa2', ms: t === 'load' ? 1200 : undefined, ar: 1, xr: 'yes' });
  }
  // Visitor 2: from Telegram, sofa then chair, 3D on the sofa only, phone cannot do AR.
  for (const [t, p] of [['open', 'sofa2'], ['cap', 'sofa2'], ['load', 'sofa2'], ['open', 'chair']]) {
    await send({ t, sid: sid(2), src: 'tg', p, ms: t === 'load' ? 3400 : undefined, ar: 0, xr: 'no' });
  }
  // Visitor 3: the catalogue page only.
  await send({ t: 'open', sid: sid(3), src: 'tg', p: '' });
  // Another shop, and another month: must not leak in.
  await send({ t: 'open', sid: sid(4), shop: 'other-shop', p: 'zzzzz' });
  clock = Date.UTC(2026, 9, 5, 9, 0, 0);
  await send({ t: 'open', sid: sid(5), p: 'sofa2' });
  clock = Date.UTC(2026, 10, 16, 9, 0, 0);

  const report = await shopReport(db, { shop: 'bole', from: '2026-11-01', to: '2026-11-30' });
  assert.deepEqual(report.totals, { visitors: 3, views3d: 2, arTaps: 1, arOpens: 1, arPlaced: 0, contacts: 1 });
  assert.deepEqual(report.products.map((p) => [p.code, p.visitors, p.views3d, p.arOpens, p.contacts]), [['sofa2', 2, 2, 1, 1], ['chair', 1, 0, 0, 0]]);
  assert.deepEqual(report.products[0].bySource, { qr: 1, tg: 1 });
  assert.equal(report.catalogueVisitors, 1);
  assert.deepEqual(report.sources, { qr: 1, tg: 2 });
  assert.deepEqual(report.days, [{ day: '2026-11-16', visitors: 3, arOpens: 1 }]);
  assert.deepEqual(report.phones, { checked: 2, arButton: 1, arCertain: 1 });
  assert.deepEqual(report.load, { count: 2, medianMs: 3400, p90Ms: 3400 });
});

test('reports need the admin token', async () => {
  const get = (headers) => handleApi(new Request('https://shop.test/api/report?shop=bole&from=2026-11-01&to=2026-11-30', { headers }), env());
  assert.equal((await get({})).status, 401);
  assert.equal((await get({ authorization: 'Bearer wrong-token!' })).status, 401);
  const ok = await get({ authorization: 'Bearer secret-token' });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).totals.visitors, 3);
  const noToken = await handleApi(new Request('https://shop.test/api/census', { headers: { authorization: 'Bearer ' } }), { db });
  assert.equal(noToken.status, 401, 'with no token configured, nobody gets in');
});

test('a census result is stored and can be read back with the token', async () => {
  const saved = await post('/api/census', {
    label: 'Tecno Spark 10', note: "Abel's phone, 4G", model: 'TECNO KI5q', platform: 'Android 13', browser: 'Chrome 141', inapp: 'telegram',
    screen: '360x800@2', memory: 4, network: '4g', webgl: 'yes', gpu: 'Mali-G52', xr: 'no', canAr: 1, loaded: 1, loadMs: 2300,
    modelBytes: 761000, arTapped: 1, arSignal: 'hidden', arAnswer: '3d-only', src: 'tg', ua: 'Mozilla/5.0 test',
  });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).ok, true);
  const list = await handleApi(new Request('https://shop.test/api/census', { headers: { authorization: 'Bearer secret-token' } }), env());
  const { rows } = await list.json();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].label, 'Tecno Spark 10');
  assert.equal(rows[0].ar_answer, '3d-only');
  assert.equal(rows[0].load_ms, 2300);
});

test('unknown routes answer 404, and health answers ok', async () => {
  assert.equal((await handleApi(new Request('https://shop.test/api/nope'), env())).status, 404);
  assert.deepEqual(await (await handleApi(new Request('https://shop.test/api/health'), env())).json(), { ok: true });
});
