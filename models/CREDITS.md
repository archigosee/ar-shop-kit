# Model credits

The demo shop uses four free sample models from the Khronos glTF Sample Assets
(https://github.com/KhronosGroup/glTF-Sample-Assets). Each product page shows its credit line.
They were scaled, re-textured to JPEG/PNG and shrunk by `prepare`; the originals are not in this folder.

| File | Original | Licence | Credit |
| --- | --- | --- | --- |
| demo-velvet-sofa.glb | GlamVelvetSofa | CC BY 4.0 | Wayfair LLC, Eric Chadwick |
| demo-leather-sofa.glb | SheenWoodLeatherSofa | CC0 (original) + CC BY 4.0 (improvements) | Fran Calvente; Darmstadt Graphics Group GmbH, Eric Chadwick |
| demo-velvet-chair.glb | SheenChair | CC0 | Wayfair LLC, Eric Chadwick |
| demo-damask-chair.glb | ChairDamaskPurplegold | CC BY 4.0 | Wayfair, Eric Chadwick |

The decor demo shop (`demo-decor`) uses these samples from the same collection. Each one's `metadata.json`
was read before use: only CC0 and CC BY were accepted. PotOfCoals was skipped because it also carries the
Khronos trademark logo. The shop is marked `"demo": true`, so its pages say the prices are invented.

| File | Original | Licence | Credit |
| --- | --- | --- | --- |
| demo-table-lamp.glb | IridescenceLamp | CC BY 4.0 | Wayfair LLC, Eric Chadwick |
| demo-barn-lamp.glb | AnisotropyBarnLamp | CC BY 4.0 | Wayfair LLC, Eric Chadwick |
| demo-glass-vase.glb | GlassVaseFlowers | CC0 | Eric Chadwick (vase); Rico Cilliers (flowers) |
| demo-potted-plant.glb | DiffuseTransmissionPlant | CC0 (original) + CC BY 4.0 (materials) | Rico Cilliers; Darmstadt Graphics Group GmbH, Eric Chadwick |

Licences: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode),
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode).
The originals and their `metadata.json` files are kept in `models/src/khronos/` (not published).

CC BY 4.0 allows commercial use as long as the credit is shown. Replace these with your shops' real products
before pitching; they are Western designs and only prove the technology.

To download the originals again (for example for `node tools/cli.mjs lab`):

```
https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/<Name>/glTF-Binary/<Name>.glb
```

Save them in `models/src/khronos/`.

The other six demo models (`demo-wardrobe`, `demo-bed`, `demo-dining-table`, `demo-dining-chair`,
`demo-bookshelf`, `demo-tv-stand`) were made by `node tools/cli.mjs make` and belong to you.

The photo-shape demo models (`demo-wall-picture`, `demo-rug`, `demo-mesob` in `demo-decor`; `demo-fridge`,
`demo-washing-machine` in `demo-appliances`) were made by `add --make` from pictures drawn for this project
(SVG in `models/src/photos/`, rendered to JPEG). No downloaded photos; they belong to you.
