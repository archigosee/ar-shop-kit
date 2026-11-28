# CLAUDE.md

Guidance for Claude Code in this repository. Read the **Status and plan** section first:
it says exactly where the last session stopped.

## What this project is

An **AR service kit for shops in Addis Ababa**: furniture first, then appliances, home decor and handicrafts,
with clothing and eyewear planned in later stages. A shop sends photos and measurements;
the owner of this repo (a solo developer) sends back a link and a QR code; the shop's customer taps
it in Telegram or scans it on a price tag and sees the product in their own room at true size.
No app, and **not a marketplace**. Each shop has a `vertical` (`tools/lib/data.mjs` `VERTICALS`, default
`furniture`) that picks its catalogue wording and the categories that fit it.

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
| `make <type> --width --depth --height` | Parametric true-size furniture (table, bookshelf, wardrobe, bed, sofa, tv-stand, chair), or a photo shape (`panel`, `rug`, `box`, `cylinder` + `--photo`) |
| `posters [--all]` | Render `models/posters/<name>.webp` + `.jpg` with headless Chrome/Edge |
| `lab [--from draft.glb]` | Make `models/lab/{plain,draco,uv2}.glb` for the `/lab/` page |
| `shop --id --name --name-am [--vertical decor]` | Create `data/shops/<id>.json` (vertical defaults to furniture) |
| `add --shop --model --name --name-am --width --depth --height ...` | Prepare model, assign code, append product, render poster. `--make <type> [--photo f.jpg]` generates instead; method = generator name |
| `code` | Print an unused product code |
| `check` | Validate all data and models without building |
| `build [--url https://...]` | Data + models to static site in `dist/`; also writes `var/links.csv` (links to post) |
| `dev [--port 8787] [--url ...] [--lan]` | Build, serve `dist/`, run the collector into `var/data.sqlite`, rebuild on change |
| `shots [--only name]` | Phone-sized screenshots of every page into `var/shots/` (look at them with Read). Build first: it does not rebuild |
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
tools/lib/shapes.mjs                   photo shapes: panel, rug, box, cylinder (lathe) + preparePhoto (crop, pow2, JPEG)
models/src/photos/                     pictures drawn for the demo (SVG -> JPEG); models/src/ is git-ignored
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
12. Do not commit or push unless asked. Git repo on branch `main`, remote `origin` =
    https://github.com/archigosee/ar-shop-kit (private, created 2026-11-26).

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

## Beyond furniture: the four stages (user's prompt, 2026-11-17)

The user is widening the product types the same hand-run service delivers (still no marketplace, no Phase 3).
Work goes stage by stage; each stage is planned in plan mode, approved, then verified (`npm test`, `check`,
`build`, `shots` + looking at them), recorded here, and then **stop and report**. Never start the next stage
unasked; never commit unasked.

1. **Product-neutral codebase.** DONE 2026-11-17 (see below).
2. **Generators that reuse room AR.** DONE 2026-11-17 (see below). As specified: `panel` (wall art, mirror, TV, clock; `placement: wall`), `rug`, `box`
   (fridge, washing machine, stove), `cylinder` (lathe: basket, mesob, pot, lamp, jebena). Photo texture via
   sharp (power of two, ≤ `RULES.defaultTextureSize`, JPEG, warn if aspect differs from dims > 5 %).
   `add --make <gen> --photo`, `made.method` = generator name, `docs/models.md` method table, tests per generator.
   Check model-viewer's documented `ar-placement` values before inventing anything (table-top items use floor).
3. **Clothing without try-on**: `"view": "spin"` (24–36 frames, `spin` command, ffmpeg only if installed,
   ≤ 2.5 MB, tap-to-load), `sizesCm` + "compare with a garment you own" helper (pure, unit-tested function,
   nothing stored or sent), made-to-order note, demo clothing shop with generated placeholder images (no real people).
4. **Face try-on** (`/t/<code>/`, `"view": "face"`): MediaPipe Face Landmarker + three.js, self-hosted; check
   licences and total download (tell the user if > ~6 MB before the camera starts); camera never leaves the phone;
   one new event "try-on started"; modern JS allowed on that page only, with feature detection and fallback;
   census records whether it runs, fps and time to first face; demo glasses from a generator (~14 cm wide).

### Decided not to build

- **Full-body clothing AR** (a 3D garment following the body): needs cloth simulation and body tracking far
  beyond this project.
- **AI photo try-on** (customer uploads a photo and a model paints the garment on). The popular open models
  (IDM-VTON, CatVTON and others) are non-commercial. The permissive one (FASHN VTON v1.5, Apache-2.0) still
  needs a GPU server, which breaks the no-paid-services rule, and it means storing customers' body photos.
  Revisit only if a paying shop asks and pays for hosting.
- **Shoes and rings** need foot or hand tracking: wait until face try-on is proven on real phones.

## Status and plan (updated 2026-11-24, after "Will it fit?")

### Done and verified

- **Room-view "does it fit" overlay (2026-11-26).** Live D1 showed the user's Samsung opens AR as **WebXR**
  (`ar_open d=webxr`, `xr=yes`) since 2026-11-24. model-viewer 4.4.0 source checked: WebXR's dom-overlay root is the
  shadow `div.default` (default slot + hotspots); hotspots hidden at `present()`, shown again in `placeInitially()`;
  `camera-change` fires every AR frame and the scene never clears its dirty flag in AR, so hotspots move with the model.
  `site/assets/arview.js` (pure, `tests/arview.test.mjs`): `needsClearance` (floor + sofa/chair/bed/wardrobe/fridge/
  washing-machine), `arHintKeys` (wall hint only for floor items ≥ `FLAT_CM` tall), `overlayPoints`, `SHAPES`, `fillSlots`.
  Page draws measured edges + footprint polygon + 60 cm band (SVG from hotspot screen positions) in 3D (with "Show
  measurements") and always in WebXR. `#ar-overlay` (moved into model-viewer): real-size banner (`arRealSize`, `tf()`
  in i18n) + hints at the top (hints fade after 20 s). `#ar-before` shows banner + hints on the page when AR will be
  Scene Viewer / Quick Look. GLBs unchanged. Shots: `product-ar-overlay(-am)`, `-wall`, `product-sizes-sofa` (WebXR
  faked by dispatching `ar-status`). **76 tests pass.** Built for bete-3d.pages.dev, not deployed; untested in real AR.
- **AR controls (2026-11-26, user's request).** In WebXR: "Hide/Show measurements" toggle (`#ar-sizes`, class
  `ar-sizes-off` hides lines, labels, banner, hints); for floor products a joystick (`#ar-stick`, slides the product
  on the floor relative to where the phone points) and hold-to-turn buttons. model-viewer has no public move API: the
  page changes `arRenderer.goalPosition` / `goalYaw`, reached through the element's `Symbol(renderer)` getter
  (internal of the shipped 4.4.0; `tests/arview.test.mjs` fails if an upgrade renames them; the page hides the controls
  if not found). Taps on `<button>` / `.interactive` are ignored by model-viewer's XR select. Clock = `camera-change`
  (fires every AR frame). Pure math `stickVector`, `floorStep` tested. Wall items: toggle only. **79 tests pass.**

- **Telegram "noAr" bug (2026-11-26).** A real phone in Telegram's Android browser showed "noAr" (no TelegramWebview
  object, no "; wv)" in the UA). Now `site/assets/notice.js` (pure, `tests/notice.test.mjs`): `arNotice()` picks the
  message; on Android anything not positively Chrome gets `inAppAndroid` (big "Open in Chrome" intent button + menu hint,
  AR button hidden). `isChromeBrowser()` = client-hint brand "Google Chrome" and not "Android WebView"; no hints = not
  Chrome. `inAppBrowser()` also flags brand "Android WebView". No new UA patterns guessed. Census `browser` now records
  the client-hint brands (`[ch: ...]`, field limit 40 -> 120) as evidence. `shots` emulate client hints
  (`PHONE`, `PHONE_IN_APP`) and add `product-in-app`, `product-in-app-am`. **71 tests pass.** Built for
  https://bete-3d.pages.dev, not deployed; the user retests from Telegram. Build report doc not updated yet.

- **"Will it fit?" (user asked 2026-11-24, options A + C; not one of the four stages).** User reports AR works on
  their phone for the Stage 1 + 2 demo products (deployed by the user). Every active product page has a closed
  `<details id="fit">` under the measurements: the customer types the space they have and gets "fits" / "only just"
  (< `TIGHT_CM` = 3 cm spare) / "fits if you turn it sideways" (floor items, both sides typed) / "does not fit", with
  cm to spare or too big per side. Sides asked: wall items width + height; flat items (height < 5 cm, a rug) width +
  depth; others all three. Pure functions in `site/assets/fit.js` (browser module, also imported by the template and
  by `tests/fit.test.mjs`); wiring in `product.js`; sentences with a number use `tn()` in `site/i18n.mjs` (`{n}` slot).
  Option C = the help text: tape measure, iPhone **Measure**, Samsung **Quick Measure** (AR Zone), and AR itself.
  Nothing typed is stored or sent, and no event is recorded (the e2e test checks this). Without JS the box still opens
  with the measuring help. `shots` now also takes `product-fit`, `product-fit-wall`, `product-fit-flat`.
  Not built (offered, user chose A + C): option B, a WebXR tape-measure page (Android Chrome only).
  **64 tests pass.** `dist/` built for https://bete-3d.pages.dev; not deployed by Claude.

- **Stage 2 (photo shapes):** `tools/lib/shapes.mjs` (`SHAPES`, `makeShape`, `preparePhoto`, `parseProfile`).
  Each shape self-checks its outer box = the measurements; one UV set, one JPEG texture (power-of-two sides
  ≤ `RULES.defaultTextureSize`), no extensions. The photo is centre-cropped to the face's real aspect; a > 5 % mismatch
  warns. `panel` (wall; back at −Z, verified against model-viewer 4.4.0's source: `ar-placement` has only `floor`/`wall`,
  wall = model's back side on the wall), `rug` (rect/round/oval), `box` (rounded vertical corners, optional bar handle,
  depth includes it), `cylinder` (lathe; presets basket/mesob/pot/vase or custom pairs; elliptical if width ≠ depth;
  open profiles are double-sided). `make` and `add --make` (`tools/commands/make.mjs` `makeModel`) drive them;
  `METHODS` gained panel/rug/box/cylinder; `stats` warns when timed products are in demo shops.
  Demo products (pictures drawn by Claude, `models/src/photos/*.svg` → `.jpg`): decor `m2hnv` framed picture (wall),
  `7yskv` rug, `9agmh` mesob (category `decor`, since mesob is a crafts category); new shop **`demo-appliances`**
  (vertical appliances, `demo: true`): `7b5bp` fridge, `duqtb` washing machine. Their `made.minutes` (12/12/20/15/15)
  are **Claude's estimates of the user's hands-on time**, not measurements: replace with real timings.
  `site.json` `demoShops`: furniture, appliances, decor. Home lead now "Sofas, fridges, wall art, rugs".
  Phone checklist for the user: `docs/field-kit/phone-test-tomorrow.md`. Not deployed (user's choice).

- **Stage 1 (product-neutral):** `VERTICALS`, `CATEGORIES_BY_VERTICAL`, `shopVertical()` in `tools/lib/data.mjs`.
  A bad `vertical` is an error; a missing one = furniture; an unknown category or one from another vertical is a
  warning. `shop --vertical`. `site.json` `demoShops` (list; old `demoShop` still read); the home page shows one
  button per demo shop, named by vertical, and features the first demo shop's product. The catalogue intro is per
  vertical (`catalogueIntroKey`; clothing and eyewear promise no room view). The wall-placed products' AR hint
  says "at a wall" (`arHowWall`). Home pitch and README / package / CLAUDE intro are product-neutral.
  **Demo shop `demo-decor`** (vertical decor): 4 Khronos samples, licences read first (CC0 / CC BY only;
  PotOfCoals skipped for its Khronos trademark logo), kept at their authored real sizes, credited in `models/CREDITS.md`.
  **Demo flag (user's change after Stage 1 review):** shop-level `"demo": true` (validated: boolean only) shows one
  banner, "Demo shop: prices are invented." / "የናሙና ሱቅ፦ ዋጋዎቹ እውነተኛ አይደሉም።", under the top bar of that shop's
  catalogue and product pages (`demoBanner()` in `site/templates/layout.mjs`; not on home or price tags). Both demo
  shops have it; product names and descriptions carry no "Demo" prefix or invented-price sentence. Decor products:
  `83pfv` table lamp, `rbezc` copper wall lamp (`placement: wall`; its wall plate is at −Z), `5zgxg` two small
  vases, `hf63h` potted plant (4.0 MB, so tap-to-load). The e2e tests pin `demo-furniture`.
  `var/shots/catalogue.png` and `product*.png` now show the decor shop (the first shop alphabetically).

- Dependencies (`package.json`): model-viewer 4.4.0, gltf-transform 4.5.1, draco3dgltf, meshoptimizer, sharp, qrcode,
  puppeteer-core. Only the copied model-viewer file ships to customers.
- Model tools `inspect`, `prepare`, `make` (7 types), `posters`, `lab` (variants made: `models/lab/`).
- Shop tools `shop`, `add`, `code`, `check`. Site: home, catalogue, product (AR / 3D + measurements / picture),
  QR price tags, `/census/`, `/lab/`, 404; Amharic + English. `build` also writes `var/links.csv`.
- Collector `api/core.mjs` (SQLite locally, D1 on Cloudflare); `dev` server. Phone count is per visit (fixed).
- Numbers: `report` (HTML + CSV, checked in both languages, light and dark, phone and desktop; line stops at today),
  `census`, `stats`. Verified against a throw-away seeded database, then the seeded outputs were deleted.
- Demo shop: 10 products (4 Khronos samples, credited in `models/CREDITS.md`; 6 generated with dark door reveals).
- **64 tests pass** (`npm test`): models 18, api 9, build 12, report 11, fit 7, e2e 7 (headless Chrome).
- **Live on Cloudflare (2026-11-17): https://bete-3d.pages.dev.** Account email kaleaboffical@gmail.com; D1 `bete-3d`
  (EEUR, real `database_id` in `wrangler.toml`); Pages project `bete-3d`, branch `main`; secret `ADMIN_TOKEN` set by
  the user (Claude does not know it; never ask them to paste it into chat). User checked: `/api/health` ok, 3D page,
  `census --api` with the token. **AR worked on the user's Samsung SM-S908U (Android 16, Chrome 157)**: first real-phone
  AR result. Census row 1 is that phone, saved before an answer was tapped ("tapped, no answer").
  Publish again: `node tools/cli.mjs build --url https://bete-3d.pages.dev`, then from the project folder
  `npx wrangler@4 pages deploy dist --project-name bete-3d --branch main --commit-dirty=true`.
  The auto-mode permission checker sometimes fails on network commands; then ask the user to run the deploy with `!`.
  On Windows, stopping a background `pages dev` leaves `workerd`/node children running: kill them before deleting `.wrangler/`.
- Cloudflare's Claude Code plugin `cloudflare@cloudflare` is installed (user scope). The optional `cf` CLI was skipped.
- Docs: `README.md`, `docs/deploy.md`, `docs/models.md`, `docs/data.md`, `docs/api.md`, `docs/field-kit/`
  (phases and gates, phone census, shop interview, `sellers.csv`, pilot checklist). `.gitignore`, `ar.cmd`, `wrangler.toml`.

### Not verified

- AR inside Telegram's browser, iPhones, other Android phones, the `/lab/` format question: only phones can answer these.

### Build report

The build report Claude Doc is complete (all 8 sections, with an architecture diagram):
https://claude.ai/artifact/DLarKzLc5JsXgwkRvvWsX9 (doc id `63e9a819-dc17-4cec-935c-a58038e87a54`, body node
`ad3a49ba-b4c6`, last written at rev 17: "Will it fit?" paragraph in "What I built"). If the code changes, update the matching section there too; read it with
`sinceRev` first, because the user may have edited it.

### To do next (only when the user asks)

0. Deploy the fit check (`dist/` is ready), then try it on a phone in both languages. Stage 1 + 2 were deployed by the
   user and AR works on their phone. The user runs `docs/field-kit/phone-test-tomorrow.md` (2026-11-18). Help read the
   results (wall placement of the panel and wall lamp, Quick Look on iPhone, Telegram). Fix what fails.
   **Stage 3** (clothing) only when the user says go. `dist/` was last built for https://bete-3d.pages.dev.
1. Phone census on 15+ phones at https://bete-3d.pages.dev/census/ (including from Telegram and an iPhone),
   and the `/lab/` results; then read them with `census --api` (the user runs it, since the token is theirs).
2. Possible small fix: after Save, the census page disables Save, so an AR answer tapped later is lost.
   (Git: branch `main`, commits 29a21a5 and a0f3ba8 on 2026-11-17; `wrangler.toml` database_id not committed yet.
   Commit only when asked.)
3. Phase 3 items (seller upload, Telegram bot, Go API) wait for the plan's gates.

### Known limits to tell the user

- AR has been seen working on one phone only (the user's Samsung S22 Ultra). The decor samples are untested in
  AR; their glass and leaf materials use extensions Scene Viewer ignores, so AR may look plainer than 3D.
- Whether AR launches from Telegram's in-app browser is unknown; the census records it.
- Amharic wording needs a native speaker's review. The brand "Bete 3D" is a placeholder in `data/site.json`.
- Demo prices are invented. QR codes built for `localhost` must be rebuilt with `--url` before printing.
