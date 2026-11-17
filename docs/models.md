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

## Where drafts come from (free routes first)

| Route | Good for | Cost | Notes |
| --- | --- | --- | --- |
| `node tools/cli.mjs make` | Boxy, made-to-order pieces: tables, shelves, wardrobes, beds, simple sofas, TV stands, chairs | Free | Exact by construction, about 25 KB. Plain colours, no wood grain. Seven types; see `make --help`. |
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
