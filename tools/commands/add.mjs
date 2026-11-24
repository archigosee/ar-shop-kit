import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { addisDay } from '../../api/core.mjs';
import { dimensions, number, parseArgs, text, UsageError } from '../lib/args.mjs';
import { allCodes, CATEGORIES, loadShops, loadSite, METHODS, newCode, PLACEMENTS, saveShop } from '../lib/data.mjs';
import { findProblems, inspectDoc, prepareGlb, readGlbBytes, writeGlbBytes } from '../lib/glb.mjs';
import { SHAPE_NAMES, SHAPES } from '../lib/shapes.mjs';
import { makeModel, MAKE_FLAGS } from './make.mjs';
import { DIRS } from '../lib/paths.mjs';
import { findBrowser, renderPosters } from '../lib/posters.mjs';
import { printProblems, printReport } from '../lib/print.mjs';
import { modelFileName, PREPARE_FLAGS, prepareOptions, printPrepared } from './prepare.mjs';

export const usage = `Add a product to a shop. One command from "draft model + measurements" to "ready to build":
it scales and shrinks the model, gives the product a code, and renders its picture.

  node tools/cli.mjs add --shop <shop-id> --model <draft.glb> --name "Sofa, 3 seats" --name-am "ሶፋ፣ 3 መቀመጫ"
                         --width cm --depth cm --height cm [options]

  Or build the model instead of preparing a draft, straight from a seller's photo:
  node tools/cli.mjs add --shop <shop-id> --make <${SHAPE_NAMES.join('|')}> --photo front.jpg --name "..." --width --depth --height
  (or --make with a furniture type, no photo). Generator options as in "make --help".
  --method defaults to the generator's name.

  --price <birr>         shown on the page and the price tag
  --category <name>      ${CATEGORIES.join(', ')}
  --placement floor|wall where AR puts it (default floor)
  --text / --text-am     a sentence or two about the product
  --credit "<text>"      who made the 3D model, when its licence asks for credit
  --method <how>         ${METHODS.join(', ')}: how the model was made
  --minutes <n>          how long YOU spent on this model, start to finish (drives your pricing; see "stats")
  --out <name>           file name for the model in models/ (default: shop id + product name)
  --no-prepare           the model is already true to size and small; publish it as it is
  --no-poster            skip rendering the picture
  ...plus every option of "prepare" (--fit, --rx --ry --rz, --max-texture, --draco, --force)`;

const slug = (value) =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export async function run(argv) {
  const { options } = parseArgs(argv, { flags: [...PREPARE_FLAGS, ...MAKE_FLAGS, 'noPrepare', 'noPoster'] });
  const shopId = text(options, 'shop', { required: true });
  const makeType = text(options, 'make');
  const source = makeType ? null : text(options, 'model', { required: true });
  if (makeType && text(options, 'model')) throw new UsageError('Give either --model (a draft to prepare) or --make (a generator), not both.');
  const nameEn = text(options, 'name');
  const nameAm = text(options, 'nameAm');
  if (!nameEn && !nameAm) throw new UsageError('Give the product a name with --name (English) and/or --name-am (Amharic).');
  const madeModel = makeType ? await makeModel(makeType, options) : null;
  const dimensionsCm = madeModel ? madeModel.dimensionsCm : dimensions(options, { required: true });
  const category = text(options, 'category');
  if (category && !CATEGORIES.includes(category)) throw new UsageError(`--category must be one of: ${CATEGORIES.join(', ')}.`);
  const placement = text(options, 'placement') ?? madeModel?.placement ?? 'floor';
  if (!PLACEMENTS.includes(placement)) throw new UsageError('--placement must be floor or wall.');
  // A generated model records the generator's name, so "stats" can compare minutes per method.
  const method = text(options, 'method') ?? (makeType ? (SHAPES[makeType] ? makeType : 'generator') : undefined);
  if (method && !METHODS.includes(method)) throw new UsageError(`--method must be one of: ${METHODS.join(', ')}.`);
  const minutes = number(options, 'minutes', { min: 0, max: 100000 });
  const price = number(options, 'price', { min: 0 });

  const shops = await loadShops();
  const shop = shops.find((candidate) => candidate.id === shopId);
  if (!shop) throw new UsageError(`There is no shop "${shopId}". Create it first: node tools/cli.mjs shop --id ${shopId} --name "..."`);
  if (source && !existsSync(source)) throw new UsageError(`Cannot find the model file "${source}".`);

  const outName = modelFileName(text(options, 'out') ?? `${shop.id}-${slug(nameEn ?? '') || 'product'}`);
  const outFile = path.join(DIRS.models, outName);
  const sourceIsTarget = source !== null && path.resolve(source) === outFile;
  if (existsSync(outFile) && !sourceIsTarget) {
    throw new UsageError(`models/${outName} already exists. Pick another file name with --out, or delete the old file first.`);
  }

  // 1. The model.
  let bytes;
  let errors;
  console.log(`${makeType ? `make ${makeType}` : source} -> models/${outName}`);
  if (madeModel) {
    // Generated at the exact size with phone-sized textures: nothing to prepare, only to check.
    bytes = await writeGlbBytes(madeModel.doc);
    for (const warning of madeModel.warnings) console.log(`  warning  ${warning}`);
    const report = inspectDoc(await readGlbBytes(bytes), bytes.byteLength);
    printReport(report, { dimensionsCm });
    errors = printProblems(findProblems(report, { dimensionsCm }));
  } else if (options.noPrepare) {
    const draft = new Uint8Array(await readFile(source));
    const report = inspectDoc(await readGlbBytes(draft), draft.byteLength);
    printReport(report, { dimensionsCm });
    errors = printProblems(findProblems(report, { dimensionsCm }));
    bytes = draft;
  } else {
    const draft = new Uint8Array(await readFile(source));
    const settings = { ...prepareOptions(options), dimensionsCm };
    const result = await prepareGlb({ bytes: draft, ...settings });
    errors = printPrepared(result, settings);
    bytes = result.bytes;
  }
  if (errors > 0) {
    console.log('\nNothing was added. Fix the problems above and run the command again.');
    return 1;
  }
  await mkdir(DIRS.models, { recursive: true });
  if (!sourceIsTarget || !options.noPrepare || madeModel) await writeFile(outFile, bytes);

  // 2. The product record.
  const code = newCode(allCodes(shops));
  const product = {
    code,
    name: { ...(nameEn ? { en: nameEn } : {}), ...(nameAm ? { am: nameAm } : {}) },
    ...(category ? { category } : {}),
    ...(price !== undefined ? { priceEtb: price } : {}),
    dimensionsCm,
    model: outName,
    ...(placement !== 'floor' ? { placement } : {}),
    ...(text(options, 'text') || text(options, 'textAm')
      ? { description: { ...(text(options, 'text') ? { en: text(options, 'text') } : {}), ...(text(options, 'textAm') ? { am: text(options, 'textAm') } : {}) } }
      : {}),
    ...(text(options, 'credit') ? { credit: text(options, 'credit') } : {}),
    active: true,
    made: { ...(method ? { method } : {}), ...(minutes !== undefined ? { minutes } : {}), date: addisDay(Date.now()) },
  };
  shop.products.push(product);
  await saveShop(shop);
  console.log(`\nAdded to data/shops/${shop.id}.json with code ${code}.`);

  // 3. Its picture.
  if (options.noPoster) {
    console.log('Skipped the picture (--no-poster). Run "posters" later.');
  } else if (!findBrowser()) {
    console.log('No Chrome or Edge found, so no picture was rendered. Install one and run "posters".');
  } else {
    const [poster] = await renderPosters([outName]);
    console.log(poster.ok ? 'Rendered its picture.' : `Could not render its picture: ${poster.error}`);
  }

  const site = await loadSite();
  console.log(`\nNext: node tools/cli.mjs build   (then the page is at ${site.baseUrl}/p/${code}/)`);
  if (minutes === undefined) console.log('Tip: pass --minutes next time. Minutes per model is the number your pricing depends on.');
  return 0;
}
