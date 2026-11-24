# From photos to a true-size model

Every product needs a 3D model that is **the right size, looks right, and is under 5 MB**. This is where your
time goes, and minutes per model decides your price (`node tools/cli.mjs stats`).

## The routine for one product

1. **Collect** from the seller: 4 to 8 photos (front, sides, back, a corner from above, close-ups of the fabric)
   and the real width, depth and height in cm. Width is left to right as you face it; depth is front to back,
   including handles; height is floor to the highest point. Measure twice: a sofa 10% too small in AR is a sofa
   that does not fit the room.
2. **Draft** a model by one of the routes below.
3. **Add** it: `node tools/cli.mjs add --shop <id> --model draft.glb --name ... --width ... --depth ... --height ... --method ai --minutes 75`
   This scales it to the measurements, stands it on the floor, converts textures, shrinks it under 5 MB and
   renders its picture. It stops and explains if something is wrong.
4. **Look** at it: `node tools/cli.mjs build`, then `dev`, and open the product page. Compare it with the photos.
5. **Test** on a phone (see `deploy.md`), then send the shop its link and print the tag.

Write down the minutes for every model with `--minutes`. The plan's first gate: a true-size model under 5 MB in
under two hours.

## Which method for which product

Start at the top: the photo shapes take one straight-on photo and a few minutes, so they are the cheapest.

| Product | Method | One command | Notes |
| --- | --- | --- | --- |
| Wall art, poster, mirror, TV screen, clock, door | `panel` | `add --make panel --photo front.jpg --width 70 --height 50 [--depth 3] [--frame 4 --frame-finish walnut] [--mirror]` | Hangs on a wall (`placement: wall` is set for you). Back at −Z, against the wall. Depth defaults to 2 cm. |
| Rug, mat, carpet | `rug` | `add --make rug --photo top.jpg --width 200 --depth 140 [--shape round\|oval]` | Photo taken from above. Height defaults to 1 cm. |
| Fridge, washing machine, stove, speaker, cabinet | `box` | `add --make box --photo front.jpg --width 60 --depth 68 --height 180 [--corner 2] [--handle] [--finish "#c9ced3"]` | Front photo only; sides take the finish. Depth includes the handle. |
| Basket, mesob, pot, vase, lamp base | `cylinder` | `add --make cylinder --photo side.jpg --width 50 --depth 50 --height 75 --profile mesob` | Profiles: basket, mesob, pot, vase, or your own "radius,height" pairs. The photo wraps round twice (`--repeat`). Jebena and lamps sit on a table: floor placement lands on any flat surface. |
| Table, shelf, wardrobe, bed, simple sofa, TV stand, chair | `make <type>` (method `generator`) | `add --make wardrobe --width 180 --depth 60 --height 210` | Exact boxes in plain finishes. No photo. |
| Anything shaped (sofas, armchairs, carved pieces) | AI draft, scan or Blender | `add --model draft.glb ...` | See below. Slowest, best looking. |

Photos are cropped (centred) to the real shape of the face and resized to power-of-two sides up to 1024 px,
as JPEG. If the photo's shape differs from the measurements by more than 5 %, you get a warning: the seller
probably measured wrong, or the photo was taken at an angle. `add` records the method name in `made.method`, so
`stats` shows minutes per method. Give `--minutes` your real time, start to finish.

## Where drafts come from (free routes first)

| Route | Good for | Cost | Notes |
| --- | --- | --- | --- |
| `node tools/cli.mjs make` | Boxy, made-to-order pieces: tables, shelves, wardrobes, beds, simple sofas, TV stands, chairs; and the four photo shapes above | Free | Exact by construction, about 25 KB (photo shapes 20–250 KB). Furniture is in plain colours; see `make --help`. |
| Blender (blender.org) | Anything; fixing AI drafts; adding wood and fabric textures | Free | Export as glTF Binary (.glb), +Y up, apply transforms. Slow until you are practised. |
| AI image-to-3D | Fast first drafts from seller photos | Free tiers exist (Meshy, Tripo); open models (TRELLIS, Hunyuan3D) have public demos on Hugging Face | Guesses the sides it cannot see, and the proportions. `add` fixes the size; you check the shape. Read each tool's licence before selling its output. Paid plans need dollars and are left out. |
| Phone scanning (photogrammetry) | Accurate copies of stock in a showroom | Several scanning apps have free tiers | Needs the real item and good light; shiny and dark surfaces scan badly. |

Local AI models will not run on this laptop (2 GB of graphics memory); use their web demos instead.

## When `add` or `prepare` complains

| Message | What to do |
| --- | --- |
| "probably turned the wrong way" | The draft faces sideways. Add `--ry 90` (or `--ry -90`). Lying down: `--rx 90`. |
| "proportions were off by 12%" | It stretched the draft to fit. Check that it still looks like the product; if not, fix the draft. |
| "wrong-size" | Only with `--fit uniform` or `--no-prepare`: the model is not the measured size. |
| "too-big" (over 5 MB) | Lower `--max-texture` to 512, or simplify the draft in Blender. |
| "uses vertex colours" | AR viewers ignore them: the product may look white in AR. Bake the colours to a texture in Blender. |
| KTX2/Basis textures | Export again from the tool with PNG or JPEG textures. |

## What `prepare` does, exactly

1. Removes what phones cannot open in AR: Draco/meshopt compression, WebP/AVIF textures, extra scenes, cameras, lights.
2. Turns the draft if you asked (`--rx/--ry/--rz`).
3. Scales it: `--fit exact` (default) stretches each side to its measurement; `uniform` keeps proportions;
   `none` keeps the draft's size.
4. Centres it and puts its base on the floor.
5. Simplifies meshes over 60,000 triangles.
6. Converts textures to JPEG (PNG where the material is see-through), at most 1024 px, and steps down to 512 and 256 px
   until the file is under 5 MB.
7. Measures the result again and refuses to write it if it is still wrong.

The rules (5 MB, 100,000 triangles, 2048 px textures, the size tolerance of 0.5 cm or 0.5%) live in
`tools/lib/rules.mjs`.

## Unanswered: smaller files

Android opens AR in Google's Scene Viewer app, and its documentation lists neither Draco compression nor a
second UV set. So `prepare` avoids both. They would make files smaller or prettier. To find out on real phones:
`node tools/cli.mjs lab`, build, open `/lab/` on three Android phones. If all versions open, use `--draco`
or `--keep-uv2`.
