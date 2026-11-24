# AR shop kit

Let shop customers in Addis Ababa see a product **in their own room, at its real size**, from a link
in Telegram or a QR code on a price tag. No app to install. Furniture came first; the same service fits
appliances, home decor and handicrafts, and each shop says which kind it is (`--vertical`).

You sell this to shops as a service: they send photos and measurements, you send back a link, a QR price tag
and a catalogue page, and every month a report of how many people looked. The research and plan behind it:
https://claude.ai/artifact/LShFiDp6o3cjnCpxmXXDJe

Everything here is free to run: no paid API, no subscription.

## Start in five minutes

You need Node.js 22 or newer, and Chrome or Edge for the product pictures.

```
npm install
node tools/cli.mjs build
node tools/cli.mjs dev
```

Open http://localhost:8787. There are two demo shops: furniture (ten products) and home decor. On Windows, `.\ar dev` does the same as
`node tools/cli.mjs dev`.

To try AR on a phone, the page must be on **https**. See [docs/deploy.md](docs/deploy.md): a free tunnel
for testing, and free Cloudflare hosting for real use.

## Add a shop and a product

```
node tools/cli.mjs shop --id bole-furniture --vertical furniture --name "Bole Furniture" --name-am "ቦሌ ፈርኒቸር" --telegram bole_furniture
node tools/cli.mjs add --shop bole-furniture --model draft.glb --name "Sofa, 3 seats" --name-am "ሶፋ፣ 3 መቀመጫ" ^
    --width 220 --depth 95 --height 85 --price 85000 --category sofa --method ai --minutes 75
node tools/cli.mjs build --url https://your-site.pages.dev
```

`add` scales the draft to the measurements, stands it on the floor, shrinks it under 5 MB, gives the product a
permanent code and renders its picture. The build refuses any model that is the wrong size.

No draft yet? For boxy pieces, build one from measurements:
`node tools/cli.mjs make wardrobe --width 180 --depth 60 --height 210 --finish wanza`.
Where drafts come from: [docs/models.md](docs/models.md).

## What a shop gets

| Address | What it is |
| --- | --- |
| `/p/<code>/` | Product page: picture, 3D view, "View in your room", measurements, "Will it fit?" (the customer types their space; nothing is sent), contact buttons |
| `/s/<shop>/` | The shop's catalogue, in Amharic and English |
| `/s/<shop>/tags/` | Printable A4 price tags with QR codes |
| `node tools/cli.mjs report --shop <shop>` | The monthly report (an HTML file to send, plus a CSV) |

For you: `/census/` (does this phone run AR?) and `/lab/` (which file formats open on this phone?).

## All commands

Run `node tools/cli.mjs` for the list and `node tools/cli.mjs <command> --help` for options.
Models: `inspect`, `prepare`, `make`, `posters`, `lab`. Shops: `shop`, `add`, `code`.
Site: `check`, `build`, `dev`, `shots`. Numbers: `report`, `census`, `stats`.

## More

- [docs/deploy.md](docs/deploy.md): putting it online for free
- [docs/models.md](docs/models.md): getting from photos to a true-size model
- [docs/data.md](docs/data.md): the shop and product files
- [docs/api.md](docs/api.md): what the visit counter stores, and its addresses
- [docs/field-kit/](docs/field-kit/): phone census, shop interviews, pilot checklist, seller list
- `npm test` runs the checks (48 tests, about 30 seconds; 6 of them drive Chrome or Edge)
