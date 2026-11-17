/**
 * Database adapter for Cloudflare D1 (the free SQLite database that comes with Pages).
 * Same two methods as api/sqlite.mjs, so api/core.mjs does not know the difference.
 */
const adapters = new WeakMap();

export function d1(binding) {
  if (!binding) throw new Error('No D1 database is bound as "DB". See docs/deploy.md.');
  if (!adapters.has(binding)) {
    adapters.set(binding, {
      async run(sql, params) {
        await binding.prepare(sql).bind(...params).run();
      },
      async all(sql, params) {
        const { results } = await binding.prepare(sql).bind(...params).all();
        return results;
      },
    });
  }
  return adapters.get(binding);
}
