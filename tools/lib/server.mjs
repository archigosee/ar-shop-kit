/**
 * A small web server for this computer: serves dist/ and runs the collector.
 * It behaves like the real host (same URLs, same cache rules, same /api), so what
 * works here works after deploying. It can also run on any rented server as-is.
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { handleApi } from '../../api/core.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};
const IMMUTABLE = /^\/(assets|m|posters|og)\//;

function resolveFile(root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const file = path.join(root, decoded);
  if (file !== root && !file.startsWith(root + path.sep)) return null; // never serve outside dist/
  if (existsSync(file) && statSync(file).isFile()) return file;
  const index = path.join(file, 'index.html');
  if (existsSync(index) && statSync(index).isFile()) return index;
  return null;
}

async function readRequestBody(req, limit = 16 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/**
 * @param {object} options
 * @param {string} options.root        folder to serve (dist/)
 * @param {object} options.db          database adapter (api/sqlite.mjs)
 * @param {string} [options.adminToken]
 * @param {number} [options.port]
 * @param {string} [options.host]      "127.0.0.1" keeps it private to this computer; "0.0.0.0" opens it to the network
 * @returns {Promise<{ server: import('node:http').Server, port: number, close(): Promise<void> }>}
 */
export function startServer({ root, db, adminToken, port = 8787, host = '127.0.0.1' }) {
  const rootDir = path.resolve(root);
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

      if (url.pathname.startsWith('/api/')) {
        const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
        const body = hasBody ? await readRequestBody(req) : undefined;
        if (hasBody && body === null) {
          res.writeHead(413).end();
          return;
        }
        const response = await handleApi(new Request(url, { method: req.method, headers: req.headers, body }), { db, adminToken });
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD' }).end();
        return;
      }
      const file = resolveFile(rootDir, url.pathname);
      // Like static hosts: a folder URL without the final slash redirects to the one with it.
      if (file && file.endsWith(`${path.sep}index.html`) && !url.pathname.endsWith('/') && !url.pathname.endsWith('index.html')) {
        res.writeHead(308, { location: `${url.pathname}/${url.search}` }).end();
        return;
      }
      const target = file ?? resolveFile(rootDir, '/404.html');
      if (!target) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found. Run the build first.');
        return;
      }
      const headers = {
        'content-type': TYPES[path.extname(target).toLowerCase()] ?? 'application/octet-stream',
        'content-length': statSync(target).size,
        'cache-control': file && IMMUTABLE.test(url.pathname) ? 'public, max-age=31536000, immutable' : 'no-cache',
        'x-content-type-options': 'nosniff',
      };
      if (url.pathname.startsWith('/m/')) headers['access-control-allow-origin'] = '*';
      res.writeHead(file ? 200 : 404, headers);
      if (req.method === 'HEAD') res.end();
      else createReadStream(target).pipe(res);
    } catch (error) {
      console.error('server error:', error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      resolve({
        server,
        port: server.address().port,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}
