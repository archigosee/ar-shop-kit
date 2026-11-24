import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, text, UsageError } from '../lib/args.mjs';
import { DEFAULT_VERTICAL, ID_PATTERN, LANGS, saveShop, VERTICALS } from '../lib/data.mjs';
import { DIRS } from '../lib/paths.mjs';

export const usage = `Create a new shop file, data/shops/<id>.json.

  node tools/cli.mjs shop --id bole-furniture --name "Bole Furniture" --name-am "ቦሌ ፈርኒቸር" [options]

  --id <id>            short name used in links: lowercase letters, digits and dashes
  --vertical <kind>    what the shop sells: ${VERTICALS.join(', ')} (default ${DEFAULT_VERTICAL})
  --area / --area-am   where the shop is, for example "Bole, Addis Ababa"
  --telegram <user>    the Telegram account customers should message (without @)
  --phone <number>     in international form, for example +251911234567
  --lang am|en         language a first-time visitor sees (default am)

Afterwards, add products with the "add" command.`;

export async function run(argv) {
  const { options } = parseArgs(argv);
  const id = text(options, 'id', { required: true });
  if (!ID_PATTERN.test(id)) throw new UsageError('--id must be lowercase letters, digits and dashes, for example "bole-furniture".');
  const en = text(options, 'name');
  const am = text(options, 'nameAm');
  if (!en && !am) throw new UsageError('Give the shop a name with --name (English) and/or --name-am (Amharic).');
  const vertical = text(options, 'vertical') ?? DEFAULT_VERTICAL;
  if (!VERTICALS.includes(vertical)) throw new UsageError(`--vertical must be one of: ${VERTICALS.join(', ')}.`);
  const lang = text(options, 'lang') ?? 'am';
  if (!LANGS.includes(lang)) throw new UsageError('--lang must be am or en.');
  const telegram = text(options, 'telegram')?.replace(/^@/, '');
  if (telegram && !/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(telegram)) throw new UsageError('--telegram must be a Telegram username.');
  const phone = text(options, 'phone');
  if (phone && !/^\+[0-9]{9,15}$/.test(phone)) throw new UsageError('--phone must be in international form, for example +251911234567.');

  const file = path.join(DIRS.shops, `${id}.json`);
  if (existsSync(file)) throw new UsageError(`data/shops/${id}.json already exists.`);
  await mkdir(DIRS.shops, { recursive: true });
  const area = { ...(text(options, 'area') ? { en: text(options, 'area') } : {}), ...(text(options, 'areaAm') ? { am: text(options, 'areaAm') } : {}) };
  await saveShop({
    id,
    name: { ...(en ? { en } : {}), ...(am ? { am } : {}) },
    vertical,
    ...(Object.keys(area).length ? { area } : {}),
    ...(telegram ? { telegram } : {}),
    ...(phone ? { phone } : {}),
    defaultLang: lang,
    active: true,
    products: [],
  });
  console.log(`Created data/shops/${id}.json. Add its first product with: node tools/cli.mjs add --shop ${id} --model <file.glb> ...`);
  return 0;
}
