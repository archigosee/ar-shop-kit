/**
 * Where the numbers come from: the SQLite file on this computer, or the live site's API.
 * Both give the same answers, because both run the queries in api/core.mjs.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { text, UsageError } from './args.mjs';
import { DIRS } from './paths.mjs';

export const SOURCE_HELP = `  --api <address>    read from the live site (for example https://your-site.pages.dev) instead of this computer
  --token <token>    the site's ADMIN_TOKEN (or set the ADMIN_TOKEN environment variable)
  --db <file>        a different local database file (default var/data.sqlite)`;

export async function openSource(options) {
  const api = text(options, 'api')?.replace(/\/+$/, '');
  if (api) {
    const token = text(options, 'token') ?? process.env.ADMIN_TOKEN;
    if (!token) throw new UsageError('Reading from the live site needs its admin token: pass --token or set ADMIN_TOKEN.');
    const get = async (pathname) => {
      let response;
      try {
        response = await fetch(`${api}${pathname}`, { headers: { authorization: `Bearer ${token}` } });
      } catch (error) {
        throw new Error(`Could not reach ${api} (${error.cause?.code ?? error.message}).`);
      }
      if (response.status === 401) throw new Error('The site rejected the admin token.');
      if (!response.ok) throw new Error(`The site answered ${response.status} for ${pathname}.`);
      return response.json();
    };
    return {
      where: api,
      report: ({ shop, from, to }) => get(`/api/report?shop=${encodeURIComponent(shop)}&from=${from}&to=${to}`),
      census: async () => (await get('/api/census')).rows,
      close() {},
    };
  }

  const file = path.resolve(text(options, 'db') ?? path.join(DIRS.var, 'data.sqlite'));
  if (!existsSync(file)) {
    throw new UsageError(`No visits have been recorded on this computer yet (${file} does not exist). Run "dev" and open some pages, or read the live site with --api.`);
  }
  const { openSqlite } = await import('../../api/sqlite.mjs');
  const { censusRows, shopReport } = await import('../../api/core.mjs');
  const db = openSqlite(file);
  return {
    where: path.relative(process.cwd(), file) || file,
    report: (range) => shopReport(db, range),
    census: () => censusRows(db),
    close: () => db.close(),
  };
}
