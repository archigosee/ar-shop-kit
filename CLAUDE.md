# CLAUDE.md

Guidance for Claude Code in this repository. Read the **Status and plan** section first:
it says exactly where the last session stopped.

## What this project is

An **AR service kit for furniture shops in Addis Ababa**. A shop sends photos and measurements;
the owner of this repo (a solo developer) sends back a link and a QR code; the shop's customer taps
it in Telegram or scans it on a price tag and sees the product in their own room at true size.
No app, and **not a marketplace**.

- Research and execution plan (the spec): https://claude.ai/artifact/LShFiDp6o3cjnCpxmXXDJe
- Build report for the user (a Claude Doc, filled as work completes): https://claude.ai/artifact/DLarKzLc5JsXgwkRvvWsX9

This repo covers **Phase 0 to Phase 2** of that plan: learn the tech, run the phone census,
serve the first paid pilots by hand. Phase 3 (seller dashboard, Go API, Telegram bot) and any
marketplace are deliberately **not built**: the research gates them behind paying shops.
Do not build them unless the user says the gates were passed.

## Commands

Everything goes through one CLI. Use this exact form (it works in PowerShell and bash):

```
node tools/cli.mjs <command> [options]     # add --help to any command
```

| Command | What it does |
| --- | --- |
| `inspect <file.glb> [--width --depth --height]` | Measure a model, list what blocks publishing |
| `prepare <draft.glb> --out <name> --width --depth --height` | Scale to real size, ground, shrink for phones, write `models/<name>.glb` |
| `make <type> --width --depth --height` | Parametric true-size furniture (table, bookshelf, wardrobe, bed, sofa, tv-stand, chair) |
| `posters [--all]` | Render `models/posters/<name>.webp` + `.jpg` with headless Chrome/Edge |
| `lab [--from draft.glb]` | Make `models/lab/{plain,draco,uv2}.glb` for the `/lab/` page |
| `shop --id --name --name-am` | Create `data/shops/<id>.json` |
| `add --shop --model --name --name-am --width --depth --height ...` | Prepare model, assign code, append product, render poster |
| `code` | Print an unused product code |
| `check` | Validate all data and models without building |
| `build [--url https://...]` | Data + models to static site in `dist/`; also writes `var/links.csv` (links to post) |
| `dev [--port 8787] [--url ...] [--lan]` | Build, serve `dist/`, run the collector into `var/data.sqlite`, rebuild on change |
| `shots [--only name]` | Phone-sized screenshots of every page into `var/shots/` (look at them with Read) |
| `report --shop <id> [--month YYYY-MM] [--lang am\|en]` | Monthly report: `reports/<shop>-<month>-<lang>.html` + `.csv` |
| `census` | Phone-census table and summary, `reports/census.csv` |
| `stats` | Minutes per model and lowest setup fee (from `made.minutes` and `site.json` `pricing`) |

`report` and `census` read `var/data.sqlite` by default, `--db <file>` for another file, or the live site with
`--api https://... --token <ADMIN_TOKEN>`. `ar.cmd` lets Windows users type `.\ar <command>`.

`npm test` runs `node --test tests/*.test.mjs`. `npm run build` / `npm run dev` / `npm run check` are aliases.

## Architecture

```
data/site.json, data/shops/<id>.json   hand-edited JSON: brand, shops, products (no database on purpose)
models/<name>.glb                      published models (true size, < 5 MB)
models/src/                            raw drafts and downloads, never published
models/posters/<name>.webp|.jpg        stills rendered by `posters`
site/i18n.mjs                          EVERY customer-facing sentence, English + Amharic
site/templates/*.mjs                   page templates: functions returning html`` (auto-escaped)
site/assets/*.js, app.css              browser code: plain JS modules, no framework, no build step
tools/cli.mjs, tools/commands/*.mjs    the CLI
tools/lib/glb.mjs                      inspect + prepare (gltf-transform, sharp, meshoptimizer)
tools/lib/furniture.mjs                parametric furniture generator
tools/lib/build.mjs                    validates, then writes dist/ (pages, QR codes, hashed assets, _headers)
tools/lib/posters.mjs                  headless-browser renderer (puppeteer-core + installed Chrome/Edge)
tools/lib/server.mjs                   local web server: static dist/ + /api
api/core.mjs                           the collector (events + census), web-standard Request/Response only
api/sqlite.mjs, api/d1.mjs             database adapters: Node built-in SQLite, Cloudflare D1
functions/api/[[path]].js              Cloudflare Pages Function wrapper around api/core.mjs
dist/                                  build output (wiped on every build)
var/                                   local database, screenshots (not committed)
```

URLs: `/` home (pitch for shop owners) · `/s/<shop>/` catalogue · `/s/<shop>/tags/` printable QR price tags ·
`/p/<code>/` product · `/census/` phone census · `/lab/` format test bench · `/api/e`, `/api/census`, `/api/report`.

The 3D/AR viewer is Google's open-source `<model-viewer>` 4.4.0, copied from `node_modules` into
`dist/assets/vendor/` (self-hosted, no CDN). AR modes in order: WebXR, Android Scene Viewer, iOS Quick Look.

## Rules that must hold

1. **True size is the product.** A model's outer box must equal `dimensionsCm` within the tolerance in
   `tools/lib/rules.mjs` (0.5 cm or 0.5 %). `build` and `check` fail otherwise. Pages use `ar-scale="fixed"`.
   Axis convention: metres, +Y up, width = X, height = Y, depth = Z, front faces +Z, base on y = 0, centred.
2. **5 MB per model**, enforced by the same checks. Phones are mid-range and data is expensive.
3. **AR-safe GLB profile by default**: no Draco, meshopt, KTX2, WebP textures or quantization; one UV set;
   JPEG/PNG textures up to 2048 px. Reason: Android's Scene Viewer documents only these. `--draco` and
   `--keep-uv2` exist but are unverified on real phones; the `/lab/` page is how to verify them.
4. **Product codes are permanent.** They are printed in QR codes. Never reuse or change one; retire a product
   with `"active": false` (its page then says "no longer available").
5. **No paid services or API keys.** Everything must run free: local tools, free hosting tiers.
   The user is in Ethiopia; dollar payments are hard. Do not add paid dependencies.
6. **Static first.** Customer pages are plain HTML + small JS; no React or bundler there. Browser JS stays
   conservative (ES modules, `var`, no syntax newer than ~2019) because it must run on old Android phones.
7. **All wording lives in `site/i18n.mjs`**, in English and Amharic. Never put sentences in browser JS:
   pages carry both languages and CSS shows one. The Amharic was written by Claude and still needs a native review.
8. **Use the `html` tagged template** (`tools/lib/html.mjs`) for markup; it escapes every value.
9. **Privacy:** the collector stores no IP address, cookie or name. Keep it that way.
10. **Honesty in pages and reports:** never quote Western AR conversion statistics; the page cannot see inside
    Scene Viewer or Quick Look, so "AR opened" means "the phone left the page for its AR viewer".
11. `dist/` is wiped on every build; never hand-edit it. The build refuses any output folder not named `dist`.
12. Do not commit or push unless asked. Git repo on branch `main`, no remote.

## How to verify changes

- `npm test`, then `node tools/cli.mjs check`, then `node tools/cli.mjs build`.
- `node tools/cli.mjs shots`, then open the PNGs in `var/shots/` and actually look at them.
- **AR cannot be tested on this computer.** Only a real phone over https can confirm it. Say so plainly
  instead of claiming AR works. The phone census (`/census/`) is the tool for that.
- After changing wording, check both languages on the page.

## Environment notes

- Windows 11, PowerShell primary. Node 22.17, Python 3.14, Go 1.27, Chrome and Edge installed.
- Disk is nearly full (about 24 GB free): keep installs small.
- GPU is an NVIDIA MX330 with 2 GB VRAM: local AI image-to-3D models (TRELLIS, Hunyuan3D) will not run here.
  The free route for drafts is the hosted demos (Hugging Face Spaces) or free tiers, by hand, then `prepare`.
- `node:sqlite` is used for the local database (built into Node 22; its "experimental" warning is silenced in `api/sqlite.mjs`).
- In bash tool calls, always `cd "C:/Users/Dz/Downloads/AR"` first; a stray `cd` changes the session's working directory.

## Status and plan (updated 2026-11-17, third session)

### Done and verified

- Dependencies (`package.json`): model-viewer 4.4.0, gltf-transform 4.5.1, draco3dgltf, meshoptimizer, sharp, qrcode,
  puppeteer-core. Only the copied model-viewer file ships to customers.
- Model tools `inspect`, `prepare`, `make` (7 types), `posters`, `lab` (variants made: `models/lab/`).
- Shop tools `shop`, `add`, `code`, `check`. Site: home, catalogue, product (AR / 3D + measurements / picture),
  QR price tags, `/census/`, `/lab/`, 404; Amharic + English. `build` also writes `var/links.csv`.
- Collector `api/core.mjs` (SQLite locally, D1 on Cloudflare); `dev` server. Phone count is per visit (fixed).
- Numbers: `report` (HTML + CSV, checked in both languages, light and dark, phone and desktop; line stops at today),
  `census`, `stats`. Verified against a throw-away seeded database, then the seeded outputs were deleted.
- Demo shop: 10 products (4 Khronos samples, credited in `models/CREDITS.md`; 6 generated with dark door reveals).
- **48 tests pass** (`npm test`): models 14, api 9, build 8, report 11, e2e 6 (headless Chrome).
- Docs: `README.md`, `docs/deploy.md`, `docs/models.md`, `docs/data.md`, `docs/api.md`, `docs/field-kit/`
  (phases and gates, phone census, shop interview, `sellers.csv`, pilot checklist). `.gitignore`, `ar.cmd`, `wrangler.toml`.

### Not verified

- **Cloudflare deploy, online part.** Locally verified on 2026-11-17: `npx wrangler@4 pages dev` (4.164.0) served
  pages, models and headers, and the function wrote and read a local D1 database; `report`/`census --api` worked.
  Still unrun, because they need the user's Cloudflare login: `wrangler login`, `d1 create` (then paste the real
  `database_id` into `wrangler.toml`), `pages project create`, `secret put ADMIN_TOKEN`, `pages deploy`.
  On Windows, stopping a background `pages dev` leaves `workerd`/node children running: kill them before deleting `.wrangler/`.
- AR on a real phone, AR inside Telegram's browser, the `/lab/` format question: only phones can answer these.

### Build report

The build report Claude Doc is complete (all 8 sections, with an architecture diagram):
https://claude.ai/artifact/DLarKzLc5JsXgwkRvvWsX9 (doc id `63e9a819-dc17-4cec-935c-a58038e87a54`, body node
`ad3a49ba-b4c6`, last written at rev 11). If the code changes, update the matching section there too; read it with
`sinceRev` first, because the user may have edited it.

### To do next (only when the user asks)

1. Finish the first Cloudflare deploy (`docs/deploy.md`): the user runs `! npx wrangler@4 login`, then Claude runs the rest.
2. Help with the phone census results and the `/lab/` results once the site is live.
   (Git: repo initialised on branch `main`, first commit 29a21a5 on 2026-11-17. Commit only when asked.)
3. Phase 3 items (seller upload, Telegram bot, Go API) wait for the plan's gates.

### Known limits to tell the user

- AR has not been tested on a real phone. Nothing here can do that.
- Whether AR launches from Telegram's in-app browser is unknown; the census records it.
- Amharic wording needs a native speaker's review. The brand "Bete 3D" is a placeholder in `data/site.json`.
- Demo prices are invented. QR codes built for `localhost` must be rebuilt with `--url` before printing.
