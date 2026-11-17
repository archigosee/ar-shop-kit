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
  "demoShop": "demo-furniture",
  "featuredProduct": "jq7yv",
  "autoLoadMaxBytes": 2000000,
  "pricing": { "hourlyRateEtb": 0, "toolCostPerModelEtb": 0, "multiplier": 3 }
}
```

- `brand`: a placeholder name. Change it.
- `baseUrl`: the public address. QR codes and link previews use it. `--url` on `build` overrides it.
- `featuredProduct`: the product shown on the home page (empty = the first one).
- `autoLoadMaxBytes`: models larger than this wait for a tap before downloading, to save customers' data.
- `pricing`: used by `stats` to suggest the lowest setup fee.

## data/shops/&lt;id&gt;.json: one file per shop

```json
{
  "id": "bole-furniture",
  "name": { "en": "Bole Furniture", "am": "ቦሌ ፈርኒቸር" },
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
| `code` | Five characters, given by `add` or `code`. **Printed on price tags: never change or reuse one.** |
| `dimensionsCm` | The real size. The build checks the model against it. |
| `model` | A file in `models/`. |
| `placement` | `floor` (default) or `wall` (mirrors, shelves, pictures). |
| `priceEtb` | Optional. Shown on the page and the tag. |
| `active` | `false` hides a product from the catalogue and tags; its link then says "no longer available". |
| `made` | How the model was made and how many minutes it took; `stats` adds them up. |

Only English or only Amharic is allowed; the page then shows that text in both languages, and `check`
reminds you that a translation is missing.

## Wording on the pages

Every sentence customers read is in `site/i18n.mjs`, in English and Amharic, including the monthly report.
The Amharic was written by Claude: have a native speaker who sells furniture read it before customers do.
