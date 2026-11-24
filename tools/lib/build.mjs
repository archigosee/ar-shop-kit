/**
 * Build the website: data + models in, a folder of plain files out (dist/).
 *
 * The output is static on purpose. Any free static host can serve it, there is no
 * server to keep alive, and nothing to break while a customer is in a showroom.
 * The build refuses to publish a model that is the wrong size or too heavy.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { censusPage } from '../../site/templates/census.mjs';
import { homePage, notFoundPage } from '../../site/templates/home.mjs';
import { labPage } from '../../site/templates/lab.mjs';
import { productPage } from '../../site/templates/product.mjs';
import { shopPage } from '../../site/templates/shop.mjs';
import { tagsPage } from '../../site/templates/tags.mjs';
import { loadShops, loadSite, validateData } from './data.mjs';
import { findProblems, inspectDoc, readGlbBytes } from './glb.mjs';
import { DIRS, ROOT } from './paths.mjs';

const hash8 = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 8);

/** Thrown when the data or a model is not fit to publish. `problems` are readable sentences. */
export class BuildError extends Error {
  constructor(problems) {
    super(`The site was not built: ${problems.length} problem${problems.length > 1 ? 's' : ''}.`);
    this.problems = problems;
  }
}

async function writeText(file, text) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, String(text), 'utf8');
}

async function listFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(full)));
    else out.push(full);
  }
  return out.sort();
}

/** QR codes point at the product page and say "this visit came from a printed code". */
export const productUrl = (baseUrl, code, source) => `${baseUrl}/p/${code}/${source ? `?s=${source}` : ''}`;

/**
 * Check every model against the rules and against its product's measurements.
 * Returns { errors, warnings, models: Map<file, { bytes, hash, report }> }.
 */
export async function checkModels(shops, dirs = DIRS) {
  const errors = [];
  const warnings = [];
  const models = new Map();
  for (const shop of shops) {
    for (const product of shop.products ?? []) {
      const file = path.join(dirs.models, product.model ?? '');
      if (!product.model || !existsSync(file)) continue; // already reported by validateData
      if (!models.has(product.model)) {
        const bytes = await readFile(file);
        try {
          const report = inspectDoc(await readGlbBytes(new Uint8Array(bytes)), bytes.byteLength);
          models.set(product.model, { bytes: bytes.byteLength, hash: hash8(bytes), report, file });
        } catch (error) {
          errors.push(`models/${product.model}: cannot be read as a GLB (${error.message}).`);
          models.set(product.model, null);
        }
      }
      const model = models.get(product.model);
      if (!model) continue;
      const where = `${shop.id} / ${product.code} (models/${product.model})`;
      for (const problem of findProblems(model.report, { dimensionsCm: product.dimensionsCm })) {
        (problem.level === 'error' ? errors : warnings).push(`${where}: ${problem.message}`);
      }
    }
  }
  return { errors, warnings, models };
}

/**
 * @param {object} [options]
 * @param {string} [options.baseUrl]  overrides data/site.json (and the SITE_URL environment variable)
 * @param {object} [options.dirs]     folder set; tests pass their own
 * @returns {Promise<{ pages: number, warnings: string[], site: object, shops: object[], baseUrl: string, links: object[] }>}
 */
export async function buildSite({ baseUrl, dirs = DIRS } = {}) {
  const site = await loadSite(dirs);
  if (baseUrl) site.baseUrl = baseUrl.replace(/\/+$/, '');
  const shops = await loadShops(dirs);

  const data = validateData(site, shops, dirs);
  if (data.errors.length) throw new BuildError(data.errors);
  const checked = await checkModels(shops, dirs);
  if (checked.errors.length) throw new BuildError(checked.errors);
  const warnings = [...data.warnings, ...checked.warnings];

  // dist/ is ours alone: wipe it so files of deleted products never linger.
  if (path.basename(dirs.dist) !== 'dist') throw new Error(`Refusing to clear "${dirs.dist}": the output folder must be named dist.`);
  await rm(dirs.dist, { recursive: true, force: true });
  await mkdir(dirs.dist, { recursive: true });
  const out = (...parts) => path.join(dirs.dist, ...parts);

  /* ---- assets: our CSS and JS go in a folder named after their content, so phones can cache them forever */
  const assetDir = path.join(dirs.site, 'assets');
  const assetFiles = await listFiles(assetDir);
  const assetHash = createHash('sha256');
  for (const file of assetFiles) assetHash.update(path.relative(assetDir, file)).update(await readFile(file));
  const assetVersion = assetHash.digest('hex').slice(0, 10);
  for (const file of assetFiles) {
    const target = out('assets', assetVersion, path.relative(assetDir, file));
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(file, target);
  }

  // The 3D viewer itself: Google's open-source <model-viewer>, served from our own site.
  const viewerPackage = JSON.parse(await readFile(path.join(ROOT, 'node_modules', '@google', 'model-viewer', 'package.json'), 'utf8'));
  const viewerName = `model-viewer-${viewerPackage.version}.min.js`;
  await mkdir(out('assets', 'vendor'), { recursive: true });
  await copyFile(path.join(ROOT, 'node_modules', '@google', 'model-viewer', 'dist', 'model-viewer.min.js'), out('assets', 'vendor', viewerName));
  // Draco decoder, for models prepared with --draco (and the /lab/ page).
  const dracoSource = path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
  for (const name of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
    await mkdir(out('assets', 'vendor', 'draco'), { recursive: true });
    await copyFile(path.join(dracoSource, name), out('assets', 'vendor', 'draco', name));
  }

  const ctx = {
    site,
    asset: (name) => (name === 'vendor/model-viewer.min.js' ? `/assets/vendor/${viewerName}` : name.startsWith('vendor/') ? `/assets/${name}` : `/assets/${assetVersion}/${name}`),
    abs: (sitePath) => `${site.baseUrl}${sitePath}`,
  };

  /* ---- models, posters, preview images */
  const published = new Map(); // model file -> { modelUrl, bytes, posterUrl, ogUrl }
  for (const [name, model] of checked.models) {
    if (!model) continue;
    const base = name.replace(/\.glb$/, '');
    const modelUrl = `/m/${base}.${model.hash}.glb`;
    await mkdir(out('m'), { recursive: true });
    await copyFile(model.file, out('m', `${base}.${model.hash}.glb`));

    const entry = { modelUrl, bytes: model.bytes, posterUrl: null, ogUrl: null };
    for (const [key, ext, folder] of [['posterUrl', 'webp', 'posters'], ['ogUrl', 'jpg', 'og']]) {
      const source = path.join(dirs.posters, `${base}.${ext}`);
      if (!existsSync(source)) continue;
      const bytes = await readFile(source);
      const target = `${base}.${hash8(bytes)}.${ext}`;
      await mkdir(out(folder), { recursive: true });
      await writeFile(out(folder, target), bytes);
      entry[key] = `/${folder}/${target}`;
      if ((await stat(source)).mtimeMs < (await stat(model.file)).mtimeMs && key === 'posterUrl') {
        warnings.push(`models/${name}: its picture is older than the model. Run "posters" to refresh it.`);
      }
    }
    if (!entry.posterUrl) warnings.push(`models/${name}: no picture yet. Run "posters" so the page and Telegram previews show the product.`);
    published.set(name, entry);
  }

  /* ---- pages */
  let pages = 0;
  const links = [];
  const page = async (sitePath, rendered) => {
    await writeText(out(...sitePath.split('/').filter(Boolean), 'index.html'), rendered);
    pages++;
  };

  for (const shop of shops) {
    const items = [];
    for (const product of shop.products) {
      const url = productUrl(site.baseUrl, product.code);
      const qrTarget = productUrl(site.baseUrl, product.code, 'qr');
      const qrOptions = { errorCorrectionLevel: 'Q', margin: 0 };
      const qrSvg = await QRCode.toString(qrTarget, { ...qrOptions, type: 'svg' });
      await writeText(out('qr', `${product.code}.svg`), qrSvg);
      await writeFile(out('qr', `${product.code}.png`), await QRCode.toBuffer(qrTarget, { ...qrOptions, margin: 2, width: 720 }));

      const files = { ...published.get(product.model), qrUrl: `/qr/${product.code}.svg` };
      items.push({ product, files, qrSvg, shortUrl: url.replace(/^https?:\/\//, '') });
      await page(`/p/${product.code}/`, productPage({ ctx, shop, product, files }));
      if (product.active !== false && shop.active !== false) {
        links.push({ shop: shop.id, code: product.code, name: product.name?.en || product.name?.am, url, telegramUrl: productUrl(site.baseUrl, product.code, 'tg') });
      }
    }
    await page(`/s/${shop.id}/`, shopPage({ ctx, shop, items }));
    await page(`/s/${shop.id}/tags/`, tagsPage({ ctx, shop, items }));
    shop.items = items;
  }

  const everything = shops.flatMap((shop) => shop.items.map((item) => ({ shop, ...item })));
  const isLive = (entry) => entry.product.active !== false && entry.shop.active !== false;
  // Demo catalogues on the home page, in the order site.json lists them ("demoShop" is the older single form).
  const demoIds = Array.isArray(site.demoShops) ? site.demoShops : site.demoShop ? [site.demoShop] : [];
  const demoShops = demoIds.map((id) => shops.find((shop) => shop.id === id && shop.active !== false)).filter(Boolean);
  const inFirstDemo = (entry) => isLive(entry) && entry.shop === demoShops[0];
  const featured =
    everything.find((entry) => entry.product.code === site.featuredProduct && isLive(entry)) ??
    everything.find(inFirstDemo) ??
    everything.find(isLive);
  if (demoShops.length === 0 && featured) demoShops.push(featured.shop);

  await writeText(out('index.html'), homePage({ ctx, featured, demoShops }));
  await writeText(out('404.html'), notFoundPage({ ctx }));
  await page('/census/', censusPage({ ctx, sample: featured }));
  await page('/lab/', labPage({ ctx, variants: await labVariants({ dirs, out }) }));
  pages += 2;

  /* ---- host configuration (Cloudflare Pages and Netlify both read _headers) */
  const forever = 'public, max-age=31536000, immutable';
  await writeText(
    out('_headers'),
    [
      '/assets/*', `  Cache-Control: ${forever}`,
      '/m/*', `  Cache-Control: ${forever}`, '  Access-Control-Allow-Origin: *',
      '/posters/*', `  Cache-Control: ${forever}`,
      '/og/*', `  Cache-Control: ${forever}`,
      '/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin',
      '',
    ].join('\n'),
  );
  await writeText(out('robots.txt'), 'User-agent: *\nDisallow: /census/\nDisallow: /lab/\nDisallow: /api/\n');

  for (const shop of shops) delete shop.items;
  return { pages, warnings, site, shops, baseUrl: site.baseUrl, links, assetVersion };
}

/**
 * The /lab/ page answers two questions on real phones: does Android's Scene Viewer open
 * Draco-compressed models, and models with a second UV set? The variants are made by the
 * `lab` step of the posters/setup flow and live in models/lab/. No variants, no lab models.
 */
async function labVariants({ dirs, out }) {
  const dir = path.join(dirs.models, 'lab');
  if (!existsSync(dir)) return [];
  const variants = [];
  const order = ['plain.glb', 'draco.glb', 'uv2.glb'];
  const rank = (name) => (order.includes(name) ? order.indexOf(name) : order.length);
  for (const name of (await readdir(dir)).filter((n) => n.endsWith('.glb')).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))) {
    const bytes = await readFile(path.join(dir, name));
    const target = `${name.replace(/\.glb$/, '')}.${hash8(bytes)}.glb`;
    await mkdir(out('m', 'lab'), { recursive: true });
    await writeFile(out('m', 'lab', target), bytes);
    variants.push({ id: name.replace(/\.glb$/, ''), url: `/m/lab/${target}`, bytes: bytes.byteLength });
  }
  return variants;
}
