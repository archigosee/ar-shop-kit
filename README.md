# Bete 3D

[![ci](https://github.com/archigosee/ar-shop-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/archigosee/ar-shop-kit/actions/workflows/ci.yml)

Web AR for shops in Addis Ababa. A customer taps a link in Telegram, or scans the QR code on a price
tag, and sees the sofa (or fridge, or rug, or mesob) standing in their own room at its real size.
There's no app to install. *Bete* (ቤቴ) means "my home".

**Live:** [bete-3d.pages.dev](https://bete-3d.pages.dev) (three demo shops, prices are made up)

<p>
  <img src="docs/screenshots/product.png" width="260" alt="Product page: a sofa in 3D with its measurements drawn on it">
  &nbsp;
  <img src="docs/screenshots/catalogue.png" width="260" alt="A shop catalogue in Amharic">
</p>
<img src="docs/screenshots/price-tags.png" width="540" alt="Printable price tags with QR codes">

## Why

Furniture here is sold off Telegram channels and showroom floors, and the question every seller
gets is "will it fit?". People measure, guess, buy, and sometimes send it back. Most of them are on
mid-range Android phones with expensive data, so this had to work in the phone's browser, load
fast, and never ask anyone to install anything.

It's run as a service, not a marketplace: a shop sends photos and measurements, and gets back
product links, printable QR price tags, a catalogue page in Amharic and English, and a monthly
report of how many people looked.

## What it does

- **Product pages** with a 3D view, measurements drawn on the model, and a "View in your room"
  button. AR goes through `<model-viewer>`: WebXR on Android Chrome, Scene Viewer as the fallback,
  Quick Look on iPhone.
- **In WebXR**, the page overlays the real size, a 60 cm clearance band in front of sofas, beds,
  wardrobes and appliances, and a small joystick plus turn buttons to slide the product across the
  floor. model-viewer has no
  public API for that, so the page nudges its AR renderer directly, and a test fails if an upgrade
  renames what it relies on.
- **"Will it fit?"** The customer types the space they have; the page answers fits, only just,
  fits turned sideways, or doesn't fit, with the centimetres. It's a set of pure functions and
  nothing typed is stored or sent.
- **Telegram's in-app browser** can't launch AR on many Android phones. Pages detect it and offer a
  one-tap "Open in Chrome" button instead of a dead AR button.
- **A CLI that refuses wrong sizes.** `prepare` scales a draft model to the real measurements,
  stands it on the floor and shrinks it under 5 MB. `build` fails if any model's bounding box is off
  by more than 0.5 cm (or 0.5%). For boxy pieces there's no draft needed: `make wardrobe --width 180
  --depth 60 --height 210` generates one, and photo shapes (wall panels, rugs, boxes, lathed
  baskets and pots) turn a picture into a true-size model.
- **A privacy-first counter.** Opens, 3D loads and AR launches go to Cloudflare D1 with no IP,
  cookie or name. `report --shop <id>` turns them into the monthly HTML + CSV for the shop.
- **A phone census** page (`/census/`) to find out which phones in the real market can run AR,
  because that's the thing I can't test from my laptop.

## How it's built

- **Static first.** Customer pages are plain HTML and a few small ES modules, written to run on
  old Android browsers: no framework, no bundler, no syntax newer than about 2019.
- **Every sentence in one file.** `site/i18n.mjs` holds all customer-facing text in English and
  Amharic. Pages carry both, and CSS shows the one the visitor picked.
- **Escaped by default.** Templates use an `html` tagged template that escapes every value.
- **Data is JSON on purpose.** Shops and products are files in `data/`, edited by the CLI. A
  database for a dozen shops would be more to run than it's worth.
- **Free to run.** Cloudflare Pages for the site and models, a Pages Function plus D1 for the
  counter. No paid API anywhere, because paying in dollars from Ethiopia is its own project.

```
tools/cli.mjs          the CLI (inspect, prepare, make, add, build, dev, report, census, ...)
tools/lib/             glb processing, generators, site build, local server
site/templates/        page templates
site/assets/           browser code and CSS
site/i18n.mjs          all customer-facing text, English + Amharic
api/                   the counter: core logic, SQLite and D1 adapters
functions/             Cloudflare Pages Function wrapper
data/                  shops and products (JSON)
models/                published true-size .glb files and their posters
docs/                  deploy, models, data, api, and the field kit for running pilots
```

## Run it

Node.js 22.13 or newer, plus Chrome or Edge for rendering product pictures.

```bash
npm install
node tools/cli.mjs build
node tools/cli.mjs dev      # http://localhost:8787
```

AR needs https, so a phone can't use localhost. [docs/deploy.md](docs/deploy.md) covers a free
tunnel for testing and Cloudflare Pages for real use.

Adding a shop and a product:

```bash
node tools/cli.mjs shop --id bole-furniture --vertical furniture --name "Bole Furniture" --name-am "ቦሌ ፈርኒቸር"
node tools/cli.mjs add --shop bole-furniture --model draft.glb --name "Sofa, 3 seats" --name-am "ሶፋ፣ 3 መቀመጫ" \
  --width 220 --depth 95 --height 85 --price 85000 --category sofa
node tools/cli.mjs build --url https://your-site.pages.dev
```

Run `node tools/cli.mjs` for every command and `--help` on any of them. More in
[docs/models.md](docs/models.md), [docs/data.md](docs/data.md) and [docs/api.md](docs/api.md).

## Tests

```bash
npm test
```

79 tests with Node's built-in runner, about 40 seconds. They cover model sizing and the GLB
rules, the site build, the counter API, reports, the fit check, the AR overlay maths, and a set of
end-to-end runs in headless Chrome (product page, catalogue, census, the Telegram fallback).

## What I don't know yet

- AR has been confirmed on one phone so far, a Samsung S22 Ultra. iPhones and the wider Android
  market are what the census is for.
- Whether AR opens from inside Telegram depends on the phone; the census records it.
- The WebXR controls lean on model-viewer internals (4.4.0). The tests will catch a rename, but an
  upgrade still means checking them by hand.
