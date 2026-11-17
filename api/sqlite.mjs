/**
 * Database adapter for this computer (or any server you rent): one SQLite file,
 * using the SQLite that ships inside Node.js 22 - nothing to install.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';

// Node still labels its built-in SQLite "experimental" and prints a warning on first use.
// It works; silence that one line so command output stays readable.
const emitWarning = process.emitWarning;
process.emitWarning = function (warning, ...rest) {
  const kind = typeof rest[0] === 'string' ? rest[0] : rest[0]?.type;
  if (kind === 'ExperimentalWarning' && String(warning).includes('SQLite')) return;
  return emitWarning.call(process, warning, ...rest);
};
const { DatabaseSync } = await import('node:sqlite');

/** @returns {{ run: Function, all: Function, close: Function, file: string }} */
export function openSqlite(file) {
  mkdirSync(path.dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec('PRAGMA journal_mode = WAL');
  return {
    file,
    async run(sql, params) {
      database.prepare(sql).run(...params);
    },
    async all(sql, params) {
      return database.prepare(sql).all(...params);
    },
    close() {
      database.close();
    },
  };
}
