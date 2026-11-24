import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { catalogueIntroKey, STRINGS } from '../site/i18n.mjs';
import { BuildError, buildSite } from '../tools/lib/build.mjs';
import { CATEGORIES, CODE_PATTERN, newCode, shopVertical, validateData, VERTICALS } from '../tools/lib/data.mjs';
import { product, shop, tableGlb, tempProject, texturedCube } from './helpers.mjs';
import { writeGlbBytes } from '../tools/lib/glb.mjs';

const read = (project, ...parts) => readFile(path.join(project.dirs.dist, ...parts), 'utf8');

test('product codes avoid look-alike characters and never collide', () => {
  const taken = new Set();
  for (let i = 0; i < 500; i++) {
    const code = newCode(taken);
    assert.match(code, CODE_PATTERN);
    assert.doesNotMatch(code, /[01ilo]/);
    assert.ok(!taken.has(code));
    taken.add(code);
  }
});

test('every customer-facing sentence exists in both languages', () => {
  for (const [key, entry] of Object.entries(STRINGS)) {
    for (const lang of ['en', 'am']) {
      assert.ok(typeof entry[lang] === 'string' && entry[lang].trim().length > 0, `"${key}" has no ${lang} text`);
    }
    if (key !== 'langOther') assert.match(entry.am, /[ሀ-፿]|3D|QR/, `"${key}" Amharic text has no Ethiopic letters`);
  }
});

test('data mistakes are caught with a message that says where and what', async () => {
  const project = await tempProject();
  try {
    await project.writeModel('table.glb', await tableGlb());
    const site = { brand: { en: 'X' }, baseUrl: 'https://example.test' };
    const check = (shops) => validateData(site, shops, project.dirs).errors.join('\n');

    assert.equal(check([shop()]), '');
    assert.match(check([shop({ products: [product(), product()] })]), /code "abcde" is already used/);
    assert.match(check([shop({ products: [product({ code: 'ab0de' })] })]), /"code" must be 5 characters/);
    assert.match(check([shop({ products: [product({ model: 'missing.glb' })] })]), /models\/missing\.glb does not exist/);
    assert.match(check([shop({ products: [product({ dimensionsCm: { width: 120, depth: 80 } })] })]), /dimensionsCm\.height/);
    assert.match(check([shop({ id: 'Bole Shop' })]), /"id" must be lowercase/);
    assert.match(check([shop({ phone: '0911234567' })]), /international form/);
    assert.match(check([shop({ telegram: '@bole' })]), /without the @/);
    assert.match(validateData({ brand: { en: 'X' }, baseUrl: 'example' }, [], project.dirs).errors.join('\n'), /"baseUrl" must be a full address/);
    const warnings = validateData(site, [shop({ products: [product({ name: { en: 'Only English' } })] })], project.dirs).warnings.join('\n');
    assert.match(warnings, /no "am" version/);
  } finally {
    await project.cleanup();
  }
});

test('a shop says what kind of shop it is; old shop files count as furniture shops', async () => {
  const project = await tempProject();
  try {
    await project.writeModel('table.glb', await tableGlb());
    const site = { brand: { en: 'X' }, baseUrl: 'https://example.test' };
    const result = (shops) => validateData(site, shops, project.dirs);

    assert.deepEqual(result([shop()]), { errors: [], warnings: [] }, 'no vertical = furniture, and still valid');
    assert.equal(shopVertical(shop()), 'furniture');
    for (const vertical of VERTICALS) assert.deepEqual(result([shop({ vertical, products: [product({ category: 'other' })] })]).errors, []);

    assert.deepEqual(result([shop({ demo: true })]).errors, []);
    assert.match(result([shop({ demo: 'yes' })]).errors.join('\n'), /"demo" must be true or false \(got "yes"\)/);

    const wrong = result([shop({ vertical: 'cars' })]).errors.join('\n');
    assert.match(wrong, /data\/shops\/test-shop\.json: "vertical" must be one of furniture, appliances, decor/);
    assert.match(wrong, /got "cars"/);
  } finally {
    await project.cleanup();
  }
});

test('categories: unknown ones and ones from another kind of shop are warnings, never errors', async () => {
  const project = await tempProject();
  try {
    await project.writeModel('table.glb', await tableGlb());
    const site = { brand: { en: 'X' }, baseUrl: 'https://example.test' };
    const result = (vertical, category) => validateData(site, [shop({ vertical, products: [product({ category })] })], project.dirs);

    const unknown = result('decor', 'spaceship');
    assert.deepEqual(unknown.errors, []);
    assert.match(unknown.warnings.join('\n'), /unknown category "spaceship"/);

    const sofaInDecor = result('decor', 'sofa');
    assert.deepEqual(sofaInDecor.errors, []);
    assert.match(sofaInDecor.warnings.join('\n'), /category "sofa" is not one a decor shop sells/);

    for (const [vertical, category] of [['decor', 'lamp'], ['crafts', 'mesob'], ['appliances', 'fridge'], ['clothing', 'other'], ['furniture', 'decor'], ['other', 'sofa']]) {
      assert.deepEqual(result(vertical, category).warnings, [], `${category} fits a ${vertical} shop`);
    }
    assert.ok(CATEGORIES.includes('jebena') && CATEGORIES.includes('washing-machine'), 'the new verticals have their categories');
    assert.equal(new Set(CATEGORIES).size, CATEGORIES.length, 'no category listed twice');
  } finally {
    await project.cleanup();
  }
});

test('every kind of shop and every category has a name, and a catalogue intro, in both languages', () => {
  for (const vertical of VERTICALS) {
    assert.ok(STRINGS[`v_${vertical}`], `v_${vertical} is missing from site/i18n.mjs`);
    assert.ok(STRINGS[catalogueIntroKey(vertical)], `no catalogue intro for ${vertical}`);
  }
  for (const category of CATEGORIES) assert.ok(STRINGS[`cat_${category}`], `cat_${category} is missing from site/i18n.mjs`);
  assert.equal(catalogueIntroKey('furniture'), 'catalogueIntro');
  assert.doesNotMatch(STRINGS[catalogueIntroKey('clothing')].en, /room/, 'clothing pages must not promise a room view');
});

test('the home page links every demo shop by its kind, and a decor catalogue never talks about sofas', async () => {
  const project = await tempProject({ site: { demoShops: ['decor-shop', 'test-shop', 'no-such-shop'] } });
  try {
    await project.writeModel('table.glb', await tableGlb());
    await project.writeShop(shop());
    await project.writeShop(shop({ id: 'decor-shop', vertical: 'decor', demo: true, name: { en: 'Decor', am: 'ማስጌጫ' }, products: [product({ code: 'ddddd', category: 'lamp' })] }));
    const result = await buildSite({ dirs: project.dirs });
    assert.ok(result.warnings.some((warning) => /demo shop "no-such-shop"/.test(warning)), 'a missing demo shop is reported');

    const home = await read(project, 'index.html');
    const demoLinks = [...home.matchAll(/<a class="btn" href="\/s\/([a-z-]+)\/">/g)].map((match) => match[1]);
    assert.deepEqual(demoLinks, ['decor-shop', 'test-shop'], 'one button per existing demo shop, in site.json order');
    assert.match(home, /Home decor/);
    assert.match(home, /የቤት ዕቃ/);
    assert.match(home, /\/p\/ddddd\//, 'the featured product comes from the first demo shop');
    assert.doesNotMatch(home, /your furniture/i);

    const decor = await read(project, 's', 'decor-shop', 'index.html');
    assert.doesNotMatch(decor, /sofa|ሶፋ/i);

    // "demo": true puts one banner on the shop's catalogue and product pages, and nowhere else.
    const banner = /class="demo-banner"/g;
    assert.equal(decor.match(banner)?.length, 1, 'demo catalogue has the banner once');
    assert.match(decor, /Demo shop: prices are invented\./);
    assert.match(decor, /የናሙና ሱቅ፦ ዋጋዎቹ እውነተኛ አይደሉም።/);
    assert.equal((await read(project, 'p', 'ddddd', 'index.html')).match(banner)?.length, 1, 'demo product page has the banner once');
    assert.doesNotMatch(await read(project, 's', 'test-shop', 'index.html'), banner, 'a real shop has no banner');
    assert.doesNotMatch(await read(project, 'p', 'abcde', 'index.html'), banner);
    assert.doesNotMatch(home, banner, 'the home page is not a shop page');
  } finally {
    await project.cleanup();
  }
});

test('the build writes every page, QR codes that point at the product, and long-lived asset URLs', async () => {
  const project = await tempProject();
  try {
    await project.writeModel('table.glb', await tableGlb());
    await project.copyPoster('demo-dining-table.glb', 'table.glb');
    await project.writeShop(
      shop({
        telegram: 'test_shop_account',
        phone: '+251911234567',
        products: [
          product({ priceEtb: 54000, description: { en: 'Seats <six> & more', am: 'ለ6 ሰው' }, credit: 'Model by "Someone" <CC BY>' }),
          product({ code: 'zzzzz', name: { en: 'Old table', am: 'አሮጌ ጠረጴዛ' }, active: false }),
        ],
      }),
    );
    const result = await buildSite({ dirs: project.dirs });
    assert.equal(result.pages, 8); // 2 products + catalogue + tags + census + lab + home + 404
    assert.deepEqual(result.links.map((link) => link.code), ['abcde']);

    const page = await read(project, 'p', 'abcde', 'index.html');
    assert.match(page, /<html lang="am" data-lang="am">/);
    assert.match(page, /የሙከራ ጠረጴዛ/);
    assert.match(page, /Test table/);
    assert.match(page, /<b class="num">54,000<\/b>/);
    assert.match(page, /Seats &lt;six&gt; &amp; more/, 'shop text must be escaped');
    assert.match(page, /Model by &quot;Someone&quot; &lt;CC BY&gt;/);
    assert.match(page, /property="og:image" content="https:\/\/example\.test\/og\/table\.[0-9a-f]{8}\.jpg"/);
    assert.match(page, /href="https:\/\/t\.me\/test_shop_account\?text=/);
    assert.match(page, /href="tel:\+251911234567"/);
    const data = JSON.parse(/<script type="application\/json" id="product-data">(.*?)<\/script>/s.exec(page)[1]);
    assert.equal(data.viewerAttrs['ar-scale'], 'fixed', 'AR must not let the customer resize the product');
    assert.equal(data.viewerAttrs['ar-modes'], 'webxr scene-viewer quick-look');
    assert.deepEqual(data.dims, { width: 120, depth: 80, height: 75 });
    assert.match(data.model, /^\/m\/table\.[0-9a-f]{8}\.glb$/);
    assert.ok(existsSync(path.join(project.dirs.dist, data.model)));
    assert.ok(existsSync(path.join(project.dirs.dist, data.viewerScript)));
    assert.equal(data.url, 'https://example.test/p/abcde/');

    const retired = await read(project, 'p', 'zzzzz', 'index.html');
    assert.match(retired, /This product is no longer available/);
    assert.doesNotMatch(retired, /product-data/);

    const catalogue = await read(project, 's', 'test-shop', 'index.html');
    assert.match(catalogue, /href="\/p\/abcde\/"/);
    assert.doesNotMatch(catalogue, /zzzzz/, 'a retired product must leave the catalogue');

    const tags = await read(project, 's', 'test-shop', 'tags', 'index.html');
    assert.equal((tags.match(/<li class="tag">/g) ?? []).length, 1);
    assert.match(tags, /example\.test\/p\/abcde\//);
    const qr = await read(project, 'qr', 'abcde.svg');
    assert.match(qr, /^<svg/);
    assert.ok(existsSync(path.join(project.dirs.dist, 'qr', 'abcde.png')));

    const headers = await read(project, '_headers');
    assert.match(headers, /\/m\/\*\n {2}Cache-Control: public, max-age=31536000, immutable/);
    for (const name of ['index.html', '404.html', 'robots.txt', path.join('census', 'index.html'), path.join('lab', 'index.html')]) {
      assert.ok(existsSync(path.join(project.dirs.dist, name)), `${name} is missing`);
    }
    const assetFolders = (await readdir(path.join(project.dirs.dist, 'assets'))).filter((name) => name !== 'vendor');
    assert.equal(assetFolders.length, 1);
    assert.match(page, new RegExp(`/assets/${assetFolders[0]}/product\\.js`));
  } finally {
    await project.cleanup();
  }
});

test('the QR code really encodes the product link, tagged as a QR visit', async () => {
  const { productUrl } = await import('../tools/lib/build.mjs');
  assert.equal(productUrl('https://example.test', 'abcde', 'qr'), 'https://example.test/p/abcde/?s=qr');
  assert.equal(productUrl('https://example.test', 'abcde'), 'https://example.test/p/abcde/');
});

test('the build refuses to publish a model that is the wrong size', async () => {
  const project = await tempProject();
  try {
    await project.writeModel('table.glb', await tableGlb({ width: 120, depth: 80, height: 75 }));
    await project.writeShop(shop({ products: [product({ dimensionsCm: { width: 132, depth: 80, height: 75 } })] })); // 10 % off
    await assert.rejects(buildSite({ dirs: project.dirs }), (error) => {
      assert.ok(error instanceof BuildError);
      assert.match(error.problems.join('\n'), /width is 120 cm in the model but 132 cm in the measurements/);
      return true;
    });
    assert.ok(!existsSync(path.join(project.dirs.dist, 'index.html')), 'nothing may be published after a failed check');
  } finally {
    await project.cleanup();
  }
});

test('the build refuses a model over the 5 MB budget', async () => {
  const project = await tempProject();
  try {
    const heavy = await writeGlbBytes(await texturedCube({ size: 2048, textures: 1 }));
    assert.ok(heavy.byteLength > 5 * 1024 * 1024);
    await project.writeModel('table.glb', heavy);
    await project.writeShop(shop({ products: [product({ dimensionsCm: { width: 100, depth: 100, height: 100 } })] }));
    await assert.rejects(buildSite({ dirs: project.dirs }), (error) => {
      assert.match(error.problems.join('\n'), /the limit is 5\.0 MB/);
      return true;
    });
  } finally {
    await project.cleanup();
  }
});

test('--url overrides the address written into links and QR pages', async () => {
  const project = await tempProject();
  try {
    await project.writeModel('table.glb', await tableGlb());
    await project.writeShop(shop());
    const result = await buildSite({ dirs: project.dirs, baseUrl: 'https://bete.example/' });
    assert.equal(result.baseUrl, 'https://bete.example');
    assert.match(await read(project, 'p', 'abcde', 'index.html'), /"url":"https:\/\/bete\.example\/p\/abcde\/"/);
    assert.ok(result.warnings.some((warning) => /no picture yet/.test(warning)), 'a model without a poster is reported');
  } finally {
    await project.cleanup();
  }
});
