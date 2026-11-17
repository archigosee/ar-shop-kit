import { watch } from 'node:fs';
import path from 'node:path';
import { openSqlite } from '../../api/sqlite.mjs';
import { number, parseArgs, text } from '../lib/args.mjs';
import { DIRS } from '../lib/paths.mjs';
import { startServer } from '../lib/server.mjs';
import { buildAndPrint } from './build.mjs';

export const usage = `Build the site, then serve it on this computer and collect visits into var/data.sqlite.

  node tools/cli.mjs dev [--port 8787] [--url https://...] [--lan] [--no-watch]

  --port      port to listen on (default 8787)
  --url       public address to write into QR codes (use this with a tunnel; see docs/deploy.md)
  --lan       also accept connections from other devices on your Wi-Fi (3D works; AR needs https)
  --no-watch  do not rebuild when files in data/, models/ or site/ change

Phones need https for AR. To test on real phones, use a tunnel or deploy: docs/deploy.md.`;

export async function run(argv) {
  const { options } = parseArgs(argv, { flags: ['lan', 'noWatch'] });
  const port = number(options, 'port', { min: 1, max: 65535 }) ?? 8787;
  const publicUrl = text(options, 'url');
  const baseUrl = publicUrl ?? `http://localhost:${port}`;

  const first = await buildAndPrint({ baseUrl });
  if (!first) return 1;

  const adminToken = process.env.ADMIN_TOKEN || 'dev-token';
  const db = openSqlite(path.join(DIRS.var, 'data.sqlite'));
  const { port: actual } = await startServer({ root: DIRS.dist, db, adminToken, port, host: options.lan ? '0.0.0.0' : '127.0.0.1' });

  console.log(`\nServing http://localhost:${actual}/   (stop with Ctrl+C)`);
  console.log(`  phone census   http://localhost:${actual}/census/`);
  console.log(`  format lab     http://localhost:${actual}/lab/`);
  console.log(`  visits go to   var/data.sqlite   (see them with: node tools/cli.mjs report --shop <id>)`);
  if (publicUrl) console.log(`  public address ${publicUrl}`);

  if (!options.noWatch) {
    let timer = null;
    let building = false;
    const rebuild = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (building) return rebuild();
        building = true;
        console.log('\nChange seen, rebuilding…');
        try {
          await buildAndPrint({ baseUrl, quiet: true });
          console.log('Rebuilt.');
        } catch (error) {
          console.error(`Rebuild failed: ${error.message}`);
        }
        building = false;
      }, 300);
    };
    for (const dir of [DIRS.data, DIRS.site, DIRS.models]) {
      try {
        watch(dir, { recursive: true }, (_, file) => {
          if (file && !String(file).startsWith(`src${path.sep}`)) rebuild();
        });
      } catch {
        /* folder missing: nothing to watch */
      }
    }
  }
  // Keep running until Ctrl+C.
  await new Promise(() => {});
}
