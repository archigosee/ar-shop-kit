/**
 * The shop and product data: plain JSON files, edited by hand or by the `add` command.
 *   data/site.json            - your own brand, contact and site address
 *   data/shops/<shop-id>.json - one file per shop, with its products inside
 *
 * There is no database on purpose. During the pilots you deliver by hand, and a
 * folder of JSON files is easy to read, fix, back up and put under version control.
 */
import { randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DIRS, at } from './paths.mjs';

/** Product codes avoid 0/o, 1/i/l so they can be read off a price tag and typed. */
export const CODE_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const CODE_LENGTH = 5;
export const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);
export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const LANGS = Object.freeze(['am', 'en']);
/** The kind of shop. It picks the wording on the shop's pages and which categories fit. */
export const VERTICALS = Object.freeze(['furniture', 'appliances', 'decor', 'crafts', 'clothing', 'eyewear', 'other']);
export const DEFAULT_VERTICAL = 'furniture';
/** Categories that fit any kind of shop. */
export const SHARED_CATEGORIES = Object.freeze(['decor', 'other']);
export const CATEGORIES_BY_VERTICAL = Object.freeze({
  furniture: ['sofa', 'chair', 'table', 'bed', 'wardrobe', 'shelf', 'tv-stand', 'cabinet'],
  appliances: ['fridge', 'washing-machine', 'tv', 'stove', 'oven', 'microwave', 'speaker', 'water-dispenser'],
  decor: ['lamp', 'mirror', 'wall-art', 'clock', 'rug', 'curtain', 'vase', 'plant'],
  crafts: ['mesob', 'jebena', 'basket', 'pottery', 'mitad', 'woven-art'],
  clothing: ['dress', 'habesha-kemis', 'netela', 'shirt', 'trousers', 'jacket', 'scarf'],
  eyewear: ['sunglasses', 'glasses', 'hat', 'earrings'],
  other: [],
});
export const CATEGORIES = Object.freeze([...new Set([...Object.values(CATEGORIES_BY_VERTICAL).flat(), ...SHARED_CATEGORIES])]);

/** A shop's vertical; shops written before verticals existed are furniture shops. */
export const shopVertical = (shop) => shop?.vertical ?? DEFAULT_VERTICAL;
export const PLACEMENTS = Object.freeze(['floor', 'wall']);
/** How a model was made. "generator" = furniture from measurements; panel/rug/box/cylinder = the photo shapes. */
export const METHODS = Object.freeze(['ai', 'scan', 'blender', 'generator', 'panel', 'rug', 'box', 'cylinder', 'sample']);

/** A new product code that is not in `taken`. */
export function newCode(taken = new Set()) {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    if (!taken.has(code)) return code;
  }
  throw new Error('Could not find a free product code.');
}

/** Pick the text for a language, falling back to the other one. */
export function localized(value, lang) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value[lang] || value.en || value.am || '';
}

async function readJson(file) {
  let textContent;
  try {
    textContent = await readFile(file, 'utf8');
  } catch {
    throw new Error(`Cannot read ${path.relative(at(), file)}.`);
  }
  try {
    return JSON.parse(textContent.replace(/^﻿/, ''));
  } catch (error) {
    throw new Error(`${path.relative(at(), file)} is not valid JSON: ${error.message}`);
  }
}

export async function loadSite(dirs = DIRS) {
  const site = await readJson(path.join(dirs.data, 'site.json'));
  const fromEnv = process.env.SITE_URL?.trim();
  if (fromEnv) site.baseUrl = fromEnv;
  site.baseUrl = String(site.baseUrl || '').replace(/\/+$/, '');
  return site;
}

export async function loadShops(dirs = DIRS) {
  if (!existsSync(dirs.shops)) return [];
  const files = (await readdir(dirs.shops)).filter((name) => name.endsWith('.json')).sort();
  const shops = [];
  for (const name of files) {
    const shop = await readJson(path.join(dirs.shops, name));
    Object.defineProperty(shop, 'file', { value: path.join(dirs.shops, name), enumerable: false });
    shops.push(shop);
  }
  return shops;
}

export async function saveShop(shop, dirs = DIRS) {
  const file = shop.file ?? path.join(dirs.shops, `${shop.id}.json`);
  await writeFile(file, `${JSON.stringify(shop, null, 2)}\n`, 'utf8');
}

export function allCodes(shops) {
  return new Set(shops.flatMap((shop) => (shop.products ?? []).map((product) => product.code)));
}

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const hasName = (value) => value && typeof value === 'object' && (isText(value.en) || isText(value.am));
const isUrl = (value) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

/**
 * Check site and shop data. Returns { errors, warnings } as readable sentences.
 * Errors stop the build; warnings are printed and the build goes on.
 */
export function validateData(site, shops, dirs = DIRS) {
  const errors = [];
  const warnings = [];

  if (!hasName(site.brand)) errors.push('data/site.json: "brand" needs an "en" or "am" name.');
  if (!isUrl(site.baseUrl)) errors.push(`data/site.json: "baseUrl" must be a full address such as https://example.pages.dev (got "${site.baseUrl}").`);
  else if (new URL(site.baseUrl).protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(new URL(site.baseUrl).hostname)) {
    warnings.push(`data/site.json: "baseUrl" is not https. AR only works on https pages.`);
  }
  if (site.contact?.telegram && !/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(site.contact.telegram)) {
    errors.push('data/site.json: "contact.telegram" must be a Telegram username without the @.');
  }

  const seenCodes = new Map();
  const seenIds = new Set();
  for (const shop of shops) {
    const where = `data/shops/${shop.id ?? '?'}.json`;
    const fileId = shop.file ? path.basename(shop.file, '.json') : shop.id;
    if (!isText(shop.id) || !ID_PATTERN.test(shop.id)) {
      errors.push(`${where}: "id" must be lowercase letters, digits and dashes (for example "bole-furniture").`);
      continue;
    }
    if (shop.id !== fileId) errors.push(`${where}: "id" is "${shop.id}" but the file is named "${fileId}.json". They must match.`);
    if (seenIds.has(shop.id)) errors.push(`${where}: another shop already uses the id "${shop.id}".`);
    seenIds.add(shop.id);
    if (!hasName(shop.name)) errors.push(`${where}: "name" needs an "en" or "am" value.`);
    for (const lang of LANGS) {
      if (hasName(shop.name) && !isText(shop.name[lang])) warnings.push(`${where}: shop name has no "${lang}" version.`);
    }
    if (shop.defaultLang && !LANGS.includes(shop.defaultLang)) errors.push(`${where}: "defaultLang" must be "am" or "en".`);
    if (shop.vertical !== undefined && !VERTICALS.includes(shop.vertical)) {
      errors.push(`${where}: "vertical" must be one of ${VERTICALS.join(', ')} (got "${shop.vertical}"). Leave it out for a furniture shop.`);
    }
    const vertical = VERTICALS.includes(shopVertical(shop)) ? shopVertical(shop) : null;
    if (shop.demo !== undefined && typeof shop.demo !== 'boolean') {
      errors.push(`${where}: "demo" must be true or false (got ${JSON.stringify(shop.demo)}). Leave it out for a real shop.`);
    }
    if (shop.telegram && !/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(shop.telegram)) {
      errors.push(`${where}: "telegram" must be a Telegram username without the @ (the account customers should message).`);
    }
    if (shop.phone && !/^\+[0-9]{9,15}$/.test(shop.phone)) {
      errors.push(`${where}: "phone" must be in international form, for example +251911234567.`);
    }
    if (!Array.isArray(shop.products)) {
      errors.push(`${where}: "products" must be a list.`);
      continue;
    }

    for (const product of shop.products) {
      const here = `${where} / ${product?.code ?? '?'}`;
      if (!product || typeof product !== 'object') {
        errors.push(`${where}: every product must be an object.`);
        continue;
      }
      if (!isText(product.code) || !CODE_PATTERN.test(product.code)) {
        errors.push(`${here}: "code" must be ${CODE_LENGTH} characters from "${CODE_ALPHABET}". Run "code" to get one.`);
      } else if (seenCodes.has(product.code)) {
        errors.push(`${here}: code "${product.code}" is already used by ${seenCodes.get(product.code)}. Codes are printed on price tags and must never repeat.`);
      } else {
        seenCodes.set(product.code, where);
      }
      if (!hasName(product.name)) errors.push(`${here}: "name" needs an "en" or "am" value.`);
      for (const lang of LANGS) {
        if (hasName(product.name) && !isText(product.name[lang])) warnings.push(`${here}: product name has no "${lang}" version.`);
      }
      const dims = product.dimensionsCm;
      for (const key of ['width', 'depth', 'height']) {
        if (!dims || typeof dims[key] !== 'number' || !(dims[key] > 0) || dims[key] > 1000) {
          errors.push(`${here}: "dimensionsCm.${key}" must be the real ${key} in cm.`);
        }
      }
      if (!isText(product.model) || !/^[a-z0-9][a-z0-9._-]*\.glb$/.test(product.model)) {
        errors.push(`${here}: "model" must be a .glb file name in models/ (lowercase, no spaces).`);
      } else if (!existsSync(path.join(dirs.models, product.model))) {
        errors.push(`${here}: models/${product.model} does not exist.`);
      }
      if (product.placement !== undefined && !PLACEMENTS.includes(product.placement)) {
        errors.push(`${here}: "placement" must be "floor" or "wall".`);
      }
      if (product.priceEtb !== undefined && product.priceEtb !== null && !(typeof product.priceEtb === 'number' && product.priceEtb >= 0)) {
        errors.push(`${here}: "priceEtb" must be a number (or leave it out).`);
      }
      if (product.category !== undefined && !CATEGORIES.includes(product.category)) {
        warnings.push(`${here}: unknown category "${product.category}". Known: ${CATEGORIES.join(', ')}.`);
      } else if (
        product.category !== undefined && vertical && vertical !== 'other' &&
        !SHARED_CATEGORIES.includes(product.category) && !CATEGORIES_BY_VERTICAL[vertical].includes(product.category)
      ) {
        warnings.push(`${here}: category "${product.category}" is not one a ${vertical} shop sells. For this shop: ${[...CATEGORIES_BY_VERTICAL[vertical], ...SHARED_CATEGORIES].join(', ')}.`);
      }
      if (product.made?.method !== undefined && !METHODS.includes(product.made.method)) {
        warnings.push(`${here}: unknown "made.method" "${product.made.method}". Known: ${METHODS.join(', ')}.`);
      }
    }
  }
  if (site.demoShops !== undefined && !Array.isArray(site.demoShops)) {
    errors.push('data/site.json: "demoShops" must be a list of shop ids, for example ["demo-furniture"].');
  }
  const demoIds = Array.isArray(site.demoShops) ? site.demoShops : site.demoShop ? [site.demoShop] : [];
  for (const id of demoIds) {
    if (!seenIds.has(id)) warnings.push(`data/site.json: demo shop "${id}" has no file in data/shops/, so the home page leaves it out.`);
  }
  return { errors, warnings };
}

/** Every product of every shop, with its shop attached: [{ shop, product }]. */
export function allProducts(shops) {
  return shops.flatMap((shop) => (shop.products ?? []).map((product) => ({ shop, product })));
}
