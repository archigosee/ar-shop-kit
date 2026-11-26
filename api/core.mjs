/**
 * The collector: the only server-side code in the kit.
 *
 * It does two jobs: store anonymous page events (so the monthly report has numbers)
 * and store phone-census results. It is written against web standards only
 * (Request, Response, URL) plus a two-method database interface, so the same file
 * runs on this computer (Node + SQLite) and on Cloudflare (Pages Functions + D1),
 * and could be ported to Go in an afternoon. See docs/api.md for the contract.
 *
 * What is stored: event type, shop, product code, a random per-tab id, where the visit
 * came from (QR, Telegram...), language, and timings. No IP address, no cookies, no names.
 */

export const EVENT_TYPES = Object.freeze(['open', 'cap', 'load', 'load_fail', 'ar_tap', 'ar_open', 'ar_placed', 'ar_fail', 'contact']);
export const SOURCES = Object.freeze(['qr', 'tg', 'ig', 'tt', 'fb', 'showroom', 'web', 'direct']);
const MAX_BODY = 4096;
/** Addis Ababa is UTC+3 all year. Days and months in reports follow the shop's clock, not the server's. */
const ADDIS_OFFSET_MS = 3 * 60 * 60 * 1000;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    day TEXT NOT NULL,
    type TEXT NOT NULL,
    shop TEXT NOT NULL,
    product TEXT NOT NULL,
    session TEXT NOT NULL,
    source TEXT NOT NULL,
    lang TEXT,
    inapp TEXT,
    ms INTEGER,
    detail TEXT,
    ar INTEGER,
    xr TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS events_shop_day ON events (shop, day)',
  `CREATE TABLE IF NOT EXISTS census (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    day TEXT NOT NULL,
    label TEXT, note TEXT,
    model TEXT, platform TEXT, browser TEXT, inapp TEXT,
    screen TEXT, memory REAL, network TEXT,
    webgl TEXT, gpu TEXT, xr TEXT,
    can_ar INTEGER, loaded INTEGER, load_ms INTEGER, model_bytes INTEGER,
    ar_tapped INTEGER, ar_signal TEXT, ar_answer TEXT,
    source TEXT, ua TEXT
  )`,
];

const ready = new WeakSet();

async function ensureSchema(db) {
  if (ready.has(db)) return;
  for (const statement of SCHEMA) await db.run(statement, []);
  ready.add(db);
}

export const addisDay = (ts) => new Date(ts + ADDIS_OFFSET_MS).toISOString().slice(0, 10);

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const empty = (status = 204) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });

const clean = (value, pattern, max) => (typeof value === 'string' && value.length <= max && pattern.test(value) ? value : null);
const textField = (value, max) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const intField = (value, min, max) => (Number.isFinite(value) && value >= min && value <= max ? Math.round(value) : null);
const flag = (value) => (value === 1 || value === true ? 1 : 0);

async function readBody(request) {
  const text = await request.text();
  if (text.length === 0 || text.length > MAX_BODY) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/** A browser on another website must not be able to write here; our own pages always match. */
function foreignOrigin(request, url) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== url.host;
  } catch {
    return true;
  }
}

const isBot = (request) => /bot|crawl|spider|preview|headless|lighthouse|pagespeed|monitor/i.test(request.headers.get('user-agent') || '');

function authorised(request, adminToken) {
  if (!adminToken) return false;
  const header = request.headers.get('authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (given.length !== adminToken.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ adminToken.charCodeAt(i);
  return diff === 0;
}

/* ------------------------------------------------------------------ writes */

async function postEvent(request, url, { db, now }) {
  if (foreignOrigin(request, url)) return empty(403);
  const body = await readBody(request);
  if (!body) return empty(400);
  const type = EVENT_TYPES.includes(body.t) ? body.t : null;
  const shop = clean(body.shop, /^[a-z0-9-]*$/, 40);
  const product = clean(body.p, /^[a-z0-9]*$/, 8);
  const session = clean(body.sid, /^[a-f0-9]{16}$/, 16);
  if (!type || shop === null || product === null || !session || (!shop && !product)) return empty(400);
  if (isBot(request)) return empty(204); // accepted, not counted

  const ts = now();
  await ensureSchema(db);
  await db.run(
    'INSERT INTO events (ts, day, type, shop, product, session, source, lang, inapp, ms, detail, ar, xr) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      ts,
      addisDay(ts),
      type,
      shop,
      product,
      session,
      SOURCES.includes(body.src) ? body.src : 'direct',
      body.lang === 'en' || body.lang === 'am' ? body.lang : null,
      clean(body.inapp, /^[a-z]*$/, 12) || null,
      intField(body.ms, 0, 600000),
      clean(body.d, /^[a-z0-9-]*$/, 20) || null,
      type === 'cap' ? flag(body.ar) : null,
      type === 'cap' && ['yes', 'no', 'na'].includes(body.xr) ? body.xr : null,
    ],
  );
  return empty(204);
}

async function postCensus(request, url, { db, now }) {
  if (foreignOrigin(request, url)) return empty(403);
  const body = await readBody(request);
  if (!body) return empty(400);
  const ts = now();
  await ensureSchema(db);
  await db.run(
    `INSERT INTO census (ts, day, label, note, model, platform, browser, inapp, screen, memory, network, webgl, gpu, xr,
       can_ar, loaded, load_ms, model_bytes, ar_tapped, ar_signal, ar_answer, source, ua)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ts,
      addisDay(ts),
      textField(body.label, 80),
      textField(body.note, 200),
      textField(body.model, 80),
      textField(body.platform, 40),
      textField(body.browser, 120), // name + client-hint brands, e.g. "Chrome 157 [ch: Chromium 157, Google Chrome 157]"
      textField(body.inapp, 20),
      textField(body.screen, 24),
      Number.isFinite(body.memory) ? body.memory : null,
      textField(body.network, 12),
      body.webgl === 'yes' ? 'yes' : 'no',
      textField(body.gpu, 120),
      ['yes', 'no', 'na'].includes(body.xr) ? body.xr : 'na',
      flag(body.canAr),
      flag(body.loaded),
      intField(body.loadMs, 0, 600000),
      intField(body.modelBytes, 0, 100_000_000),
      flag(body.arTapped),
      textField(body.arSignal, 20),
      textField(body.arAnswer, 20),
      SOURCES.includes(body.src) ? body.src : 'direct',
      textField(body.ua, 400),
    ],
  );
  const rows = await db.all('SELECT MAX(id) AS id FROM census', []);
  return json({ ok: true, id: rows[0]?.id ?? null });
}

/* ------------------------------------------------------------------- reads */

const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

/**
 * The numbers behind the monthly report, for one shop and a range of days (inclusive).
 * "People" always means distinct visits (browser tabs), never raw hits.
 */
export async function shopReport(db, { shop, from, to }) {
  await ensureSchema(db);
  const range = [shop, from, to];
  const where = 'shop = ? AND day >= ? AND day <= ?';

  const byProduct = await db.all(`SELECT product, type, source, COUNT(DISTINCT session) AS people FROM events WHERE ${where} GROUP BY product, type, source`, range);
  const totalsRows = await db.all(`SELECT type, COUNT(DISTINCT session) AS people FROM events WHERE ${where} GROUP BY type`, range);
  const sourceRows = await db.all(`SELECT source, COUNT(DISTINCT session) AS people FROM events WHERE ${where} AND type = 'open' GROUP BY source`, range);
  const dayRows = await db.all(`SELECT day, type, COUNT(DISTINCT session) AS people FROM events WHERE ${where} AND type IN ('open', 'ar_open') GROUP BY day, type`, range);
  // One verdict per visit: a visit that opened several products still counts as one phone.
  const capRows = await db.all(
    `SELECT COUNT(*) AS checked, COALESCE(SUM(ar), 0) AS arButton, COALESCE(SUM(certain), 0) AS arCertain
     FROM (SELECT session, MAX(ar) AS ar, MAX(CASE WHEN xr = 'yes' THEN 1 ELSE 0 END) AS certain
           FROM events WHERE ${where} AND type = 'cap' GROUP BY session)`,
    range,
  );
  const loadRows = await db.all(`SELECT ms FROM events WHERE ${where} AND type = 'load' AND ms IS NOT NULL ORDER BY ms LIMIT 20000`, range);

  const count = (rows, type) => rows.find((row) => row.type === type)?.people ?? 0;
  const totals = {
    visitors: count(totalsRows, 'open'),
    views3d: count(totalsRows, 'load'),
    arTaps: count(totalsRows, 'ar_tap'),
    arOpens: count(totalsRows, 'ar_open'),
    arPlaced: count(totalsRows, 'ar_placed'),
    contacts: count(totalsRows, 'contact'),
  };

  const products = new Map();
  for (const row of byProduct) {
    if (!products.has(row.product)) {
      products.set(row.product, { code: row.product, visitors: 0, views3d: 0, arTaps: 0, arOpens: 0, contacts: 0, bySource: {} });
    }
    const entry = products.get(row.product);
    const key = { open: 'visitors', load: 'views3d', ar_tap: 'arTaps', ar_open: 'arOpens', contact: 'contacts' }[row.type];
    if (key) entry[key] += row.people;
    if (row.type === 'open') entry.bySource[row.source] = (entry.bySource[row.source] ?? 0) + row.people;
  }
  const catalogue = products.get('') ?? null;
  products.delete('');

  const days = new Map();
  for (const row of dayRows) {
    if (!days.has(row.day)) days.set(row.day, { day: row.day, visitors: 0, arOpens: 0 });
    days.get(row.day)[row.type === 'open' ? 'visitors' : 'arOpens'] = row.people;
  }

  // "cap" is sent once the page knows what the phone can do.
  const phones = { checked: capRows[0]?.checked ?? 0, arButton: capRows[0]?.arButton ?? 0, arCertain: capRows[0]?.arCertain ?? 0 };

  const loads = loadRows.map((row) => row.ms);
  return {
    shop,
    from,
    to,
    totals,
    products: [...products.values()].sort((a, b) => b.visitors - a.visitors || a.code.localeCompare(b.code)),
    catalogueVisitors: catalogue?.visitors ?? 0,
    sources: Object.fromEntries(sourceRows.map((row) => [row.source, row.people])),
    days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
    phones,
    load: { count: loads.length, medianMs: percentile(loads, 0.5), p90Ms: percentile(loads, 0.9) },
  };
}

export async function censusRows(db) {
  await ensureSchema(db);
  return db.all('SELECT * FROM census ORDER BY id', []);
}

/* ------------------------------------------------------------------ router */

/**
 * @param {Request} request
 * @param {{ db: { run(sql: string, params: unknown[]): Promise<void>, all(sql: string, params: unknown[]): Promise<object[]> },
 *           adminToken?: string, now?: () => number }} env
 * @returns {Promise<Response>}
 */
export async function handleApi(request, { db, adminToken, now = Date.now }) {
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname.replace(/\/+$/, '')}`;
  try {
    switch (route) {
      case 'GET /api/health':
        return json({ ok: true });
      case 'POST /api/e':
        return await postEvent(request, url, { db, now });
      case 'POST /api/census':
        return await postCensus(request, url, { db, now });
      case 'GET /api/report': {
        if (!authorised(request, adminToken)) return json({ error: 'A valid admin token is required.' }, 401);
        const shop = clean(url.searchParams.get('shop'), /^[a-z0-9-]+$/, 40);
        const from = url.searchParams.get('from');
        const to = url.searchParams.get('to');
        if (!shop || !isDay(from) || !isDay(to)) return json({ error: 'Give shop, from and to (YYYY-MM-DD).' }, 400);
        return json(await shopReport(db, { shop, from, to }));
      }
      case 'GET /api/census':
        if (!authorised(request, adminToken)) return json({ error: 'A valid admin token is required.' }, 401);
        return json({ rows: await censusRows(db) });
      default:
        return json({ error: 'Not found.' }, 404);
    }
  } catch (error) {
    console.error('collector error:', error);
    return json({ error: 'The collector failed.' }, 500);
  }
}
