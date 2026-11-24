# The data files

There is no database for shops and products: they are JSON files you can open in any editor.
`node tools/cli.mjs check` tells you, in plain words, about any mistake.

## data/site.json: your business

```json
{
  "brand": { "en": "Bete 3D", "am": "ቤቴ 3D" },
  "baseUrl": "https://bete-3d.pages.dev",
  "defaultLang": "am",
  "contact": { "telegram": "your_username" },
  "demoShops": ["demo-furniture", "demo-decor"],
  "featuredProduct": "jq7yv",
  "autoLoadMaxBytes": 2000000,
  "pricing": { "hourlyRateEtb": 0, "toolCostPerModelEtb": 0, "multiplier": 3 }
}
```

- `brand`: a placeholder name. Change it.
- `baseUrl`: the public address. QR codes and link previews use it. `--url` on `build` overrides it.
- `demoShops`: the demo catalogues linked from the home page, one button each, named by the shop's kind.
  The first one also supplies the home page's product when `featuredProduct` is empty. The older single
  `"demoShop": "<id>"` still works.
- `featuredProduct`: the product shown on the home page (empty = the first product of the first demo shop).
- `autoLoadMaxBytes`: models larger than this wait for a tap before downloading, to save customers' data.
- `pricing`: used by `stats` to suggest the lowest setup fee.

## data/shops/&lt;id&gt;.json: one file per shop

```json
{
  "id": "bole-furniture",
  "name": { "en": "Bole Furniture", "am": "ቦሌ ፈርኒቸር" },
  "vertical": "furniture",
  "demo": false,
  "area": { "en": "Bole, Addis Ababa", "am": "ቦሌ፣ አዲስ አበባ" },
  "telegram": "bole_furniture",
  "phone": "+251911234567",
  "defaultLang": "am",
  "active": true,
  "products": [
    {
      "code": "jq7yv",
      "name": { "en": "Velvet sofa, 3 seats", "am": "ቬልቬት ሶፋ፣ 3 መቀመጫ" },
      "category": "sofa",
      "priceEtb": 185000,
      "dimensionsCm": { "width": 219, "depth": 102, "height": 79 },
      "model": "demo-velvet-sofa.glb",
      "placement": "floor",
      "description": { "en": "...", "am": "..." },
      "credit": "Who made the model, if its licence asks for credit",
      "active": true,
      "made": { "method": "ai", "minutes": 75, "date": "2026-11-16" }
    }
  ]
}
```

| Field | Rules |
| --- | --- |
| `id` | Lowercase letters, digits, dashes. Must match the file name. Appears in links: do not change it later. |
| `vertical` | What the shop sells: `furniture` (the default when left out), `appliances`, `decor`, `crafts`, `clothing`, `eyewear` or `other`. It picks the wording on the catalogue page. Anything else stops the build. |
| `demo` | `true` for a demo shop: its catalogue and product pages show one line, "Demo shop: prices are invented." (in both languages), so product names and descriptions stay clean. Leave it out, or `false`, for a real shop. Anything other than true/false stops the build. |
| `category` | Optional, per product. Each kind of shop has its own list (below); `decor` and `other` fit any shop. An unknown category, or one from another kind of shop, is only a warning. |
| `code` | Five characters, given by `add` or `code`. **Printed on price tags: never change or reuse one.** |
| `dimensionsCm` | The real size. The build checks the model against it. |
| `model` | A file in `models/`. |
| `placement` | `floor` (default) or `wall` (mirrors, shelves, pictures). |
| `priceEtb` | Optional. Shown on the page and the tag. |
| `active` | `false` hides a product from the catalogue and tags; its link then says "no longer available". |
| `made` | How the model was made and how many minutes it took; `stats` adds them up. |

Only English or only Amharic is allowed; the page then shows that text in both languages, and `check`
reminds you that a translation is missing.

### Categories by kind of shop

The lists live in `CATEGORIES_BY_VERTICAL` in `tools/lib/data.mjs`; each has an English and Amharic label in
`site/i18n.mjs` (`cat_<name>`).

| `vertical` | Categories |
| --- | --- |
| `furniture` | sofa, chair, table, bed, wardrobe, shelf, tv-stand, cabinet |
| `appliances` | fridge, washing-machine, tv, stove, oven, microwave, speaker, water-dispenser |
| `decor` | lamp, mirror, wall-art, clock, rug, curtain, vase, plant |
| `crafts` | mesob, jebena, basket, pottery, mitad, woven-art |
| `clothing` | dress, habesha-kemis, netela, shirt, trousers, jacket, scarf |
| `eyewear` | sunglasses, glasses, hat, earrings |
| any | decor, other |

Clothing and eyewear shops can be created now, but their own views (spin photos, size chart, face try-on)
come in later stages. Until then their catalogue page promises only "see it and check the size", not the room view.

## Wording on the pages

Every sentence customers read is in `site/i18n.mjs`, in English and Amharic, including the monthly report.
The Amharic was written by Claude: have a native speaker who sells in Addis read it before customers do.
