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

CC BY 4.0 allows commercial use as long as the credit is shown. Replace these with your shops' real products
before pitching; they are Western designs and only prove the technology.

To download the originals again (for example for `node tools/cli.mjs lab`):

```
https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/<Name>/glTF-Binary/<Name>.glb
```

Save them in `models/src/khronos/`.

The other six demo models (`demo-wardrobe`, `demo-bed`, `demo-dining-table`, `demo-dining-chair`,
`demo-bookshelf`, `demo-tv-stand`) were made by `node tools/cli.mjs make` and belong to you.
