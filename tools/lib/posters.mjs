/**
 * Render a still picture of each model, by loading it in the real viewer inside a
 * headless browser. Two files per model, kept next to the models (models/posters/):
 *   <name>.webp  720 x 720, transparent - shown before the 3D model loads, and in the catalogue
 *   <name>.jpg   1200 x 630             - the preview Telegram shows when the link is posted
 *
 * This needs Chrome or Edge on the computer that prepares the models. The website
 * itself never needs it: the build just copies the pictures.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { viewerAttributes } from '../../site/templates/viewer.mjs';
import { escape } from './html.mjs';
import { DIRS, ROOT } from './paths.mjs';

const SIZE = 720;
const STAGE = { r: 0xf6, g: 0xf2, b: 0xec, alpha: 1 }; // the page background, --bg in app.css

/** Chrome or Edge on this computer. Set CHROME_PATH to choose one yourself. */
export function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  return candidates.find((candidate) => candidate && existsSync(candidate)) ?? null;
}

/** Flags that give a headless browser working 3D graphics on machines with or without a GPU. */
export const BROWSER_ARGS = ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--mute-audio'];

export async function launchBrowser() {
  const executablePath = findBrowser();
  if (!executablePath) {
    throw new Error('Chrome or Edge was not found on this computer. Install one, or set CHROME_PATH to its location.');
  }
  return puppeteer.launch({ executablePath, headless: true, args: BROWSER_ARGS });
}

function posterHtml() {
  const attrs = { ...viewerAttributes({}), reveal: 'auto', loading: 'eager', 'interaction-prompt': 'none' };
  delete attrs.ar;
  const attributeText = Object.entries(attrs)
    .map(([key, value]) => `${key}="${escape(value)}"`)
    .join(' ');
  return `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:transparent}model-viewer{display:block;width:${SIZE}px;height:${SIZE}px;background:transparent}</style>
<script type="module" src="/viewer.js"></script>
<model-viewer id="v" ${attributeText}></model-viewer>
<script type="module">
  await customElements.whenDefined('model-viewer');
  customElements.get('model-viewer').dracoDecoderLocation = '/draco/';
  const viewer = document.getElementById('v');
  window.render = (src) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out after 60 s')), 60000);
    viewer.addEventListener('error', (event) => { clearTimeout(timer); reject(new Error('the viewer could not load it (' + (event.detail?.type ?? 'error') + ')')); }, { once: true });
    viewer.addEventListener('load', async () => {
      clearTimeout(timer);
      await new Promise((r) => setTimeout(r, 400)); // let the shadow settle
      const blob = await viewer.toBlob({ mimeType: 'image/png' });
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = () => reject(new Error('could not read the picture'));
      reader.readAsDataURL(blob);
    }, { once: true });
    viewer.src = src;
  });
  window.ready = true;
</script>`;
}

function startPosterServer(modelsDir) {
  const files = {
    '/viewer.js': [path.join(ROOT, 'node_modules', '@google', 'model-viewer', 'dist', 'model-viewer.min.js'), 'text/javascript'],
  };
  const dracoDir = path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/poster.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(posterHtml());
        return;
      }
      let file = files[url.pathname]?.[0];
      let type = files[url.pathname]?.[1];
      if (url.pathname.startsWith('/draco/')) {
        file = path.join(dracoDir, path.basename(url.pathname));
        type = file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript';
      } else if (url.pathname.startsWith('/model/')) {
        const relative = decodeURIComponent(url.pathname.slice('/model/'.length));
        file = path.join(modelsDir, relative);
        if (!file.startsWith(modelsDir + path.sep)) file = null;
        type = 'model/gltf-binary';
      }
      if (!file || !existsSync(file)) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, { 'content-type': type }).end(await readFile(file));
    } catch {
      res.writeHead(500).end();
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/**
 * Render pictures for the given model files (names inside models/).
 * @returns {Promise<Array<{ model: string, ok: boolean, error?: string, posterBytes?: number }>>}
 */
export async function renderPosters(models, { dirs = DIRS, onProgress = () => {} } = {}) {
  if (models.length === 0) return [];
  const modelsDir = path.resolve(dirs.models);
  await mkdir(dirs.posters, { recursive: true });
  const server = await startPosterServer(modelsDir);
  const browser = await launchBrowser();
  const results = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: SIZE, height: SIZE, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${server.address().port}/poster.html`, { waitUntil: 'load' });
    await page.waitForFunction('window.ready === true', { timeout: 30000 });
    for (const model of models) {
      const base = model.replace(/\.glb$/, '');
      try {
        const png = Buffer.from(await page.evaluate((src) => window.render(src), `/model/${encodeURI(model)}?t=${Date.now()}`), 'base64');
        const stats = await sharp(png).stats();
        if (stats.channels.length === 4 && stats.channels[3].max === 0) throw new Error('the picture came out empty (3D graphics are not working in the headless browser)');
        const poster = await sharp(png).resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 82, alphaQuality: 90, effort: 5 }).toBuffer();
        await writeFile(path.join(dirs.posters, `${base}.webp`), poster);
        // Link preview: the product centred on the page colour, in the 1.91:1 shape chat apps expect.
        const product = await sharp(png).resize(600, 600, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
        const preview = await sharp({ create: { width: 1200, height: 630, channels: 4, background: STAGE } })
          .composite([{ input: product, gravity: 'centre' }])
          .jpeg({ quality: 84, mozjpeg: true })
          .toBuffer();
        await writeFile(path.join(dirs.posters, `${base}.jpg`), preview);
        results.push({ model, ok: true, posterBytes: poster.byteLength });
      } catch (error) {
        results.push({ model, ok: false, error: error.message });
      }
      onProgress(results.at(-1));
    }
  } finally {
    await browser.close();
    await new Promise((done) => server.close(done));
  }
  return results;
}

/** Models that have no picture yet, or whose picture is older than the model. */
export async function stalePosters(models, dirs = DIRS) {
  const { stat } = await import('node:fs/promises');
  const stale = [];
  for (const model of models) {
    const poster = path.join(dirs.posters, model.replace(/\.glb$/, '.webp'));
    const preview = path.join(dirs.posters, model.replace(/\.glb$/, '.jpg'));
    const source = path.join(dirs.models, model);
    if (!existsSync(source)) continue;
    if (!existsSync(poster) || !existsSync(preview) || (await stat(poster)).mtimeMs < (await stat(source)).mtimeMs) stale.push(model);
  }
  return stale;
}
