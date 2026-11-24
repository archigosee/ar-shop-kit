# Phone test: Stage 1 + Stage 2 (one page)

**Before you start:** deploy once from the project folder, then open https://bete-3d.pages.dev/ on the phone.
```
node tools/cli.mjs build --url https://bete-3d.pages.dev
npx wrangler@4 pages deploy dist --project-name bete-3d --branch main --commit-dirty=true
```
**Where to note results:** the census page saves the phone's details. Open https://bete-3d.pages.dev/census/
once per phone and save it, with the AR answer tapped **before** Save. Then fill in the table below (paper or
a copy of this file). Later, `node tools/cli.mjs census --api https://bete-3d.pages.dev --token <password>`.

**For each product:** tap "View in your room" and check that it opens, stands where it should, has the right
size (hold a tape measure up to one side), and looks like the 3D view. Write ✓, ✗ or a short note.

| # | Open | What it is | Where AR should put it | Check especially |
| --- | --- | --- | --- | --- |
| 1 | [/p/m2hnv/](https://bete-3d.pages.dev/p/m2hnv/) | Framed picture 70 × 50 cm (new `panel`) | **Wall**: point at a wall | Flat against the wall, picture facing you, not upside down or mirrored |
| 2 | [/p/rbezc/](https://bete-3d.pages.dev/p/rbezc/) | Copper wall lamp (sample) | **Wall** | Wall plate against the wall, shade hanging down |
| 3 | [/p/7yskv/](https://bete-3d.pages.dev/p/7yskv/) | Rug 200 × 140 cm (new `rug`) | **Floor** | Lies flat, does not float or sink; pattern sharp enough |
| 4 | [/p/9agmh/](https://bete-3d.pages.dev/p/9agmh/) | Mesob 50 × 75 cm (new `cylinder`) | **Floor** | Shape reads as a mesob; weave pattern not stretched |
| 5 | [/p/83pfv/](https://bete-3d.pages.dev/p/83pfv/) | Table lamp 48 cm (sample) | **Surface**: floor placement, try it on a table | Lands on the table top, not on the floor under it |
| 6 | [/p/5zgxg/](https://bete-3d.pages.dev/p/5zgxg/) | Two small vases (sample) | **Surface**: on a table or shelf | Glass may look plainer than in 3D: note it |
| 7 | [/p/hf63h/](https://bete-3d.pages.dev/p/hf63h/) | Potted plant 84 cm, 4 MB (sample) | **Floor** | Waits for a tap before downloading; how long it took |
| 8 | [/p/7b5bp/](https://bete-3d.pages.dev/p/7b5bp/) | Fridge 60 × 68 × 180 cm (new `box`) | **Floor** | Front picture sharp; handle on the right; height against a door frame |
| 9 | [/p/duqtb/](https://bete-3d.pages.dev/p/duqtb/) | Washing machine 60 × 58 × 85 cm (new `box`) | **Floor** | Round door looks round, not oval |
| 10 | [/p/jq7yv/](https://bete-3d.pages.dev/p/jq7yv/) | Velvet sofa (Stage 1 baseline) | **Floor** | Still works as on 17 Nov |

Also check once per phone: the **catalogues** https://bete-3d.pages.dev/s/demo-decor/ and /s/demo-appliances/ show
the yellow "Demo shop: prices are invented." line in Amharic and in English, and the **home page** has three demo buttons.
**Will it fit?** (added 24 Nov): on link 8 (fridge), open "Will it fit?", measure a real gap in your kitchen and type it
in; check the answer against the tape. Then switch language and check the Amharic reads naturally.
Then open link 1 **from a Telegram chat** (send it to yourself) and note whether AR starts there.

| Phone (model, Android/iOS, browser) | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Telegram | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | | | | | |
| | | | | | | | | | | | | |
| | | | | | | | | | | | | |

**On iPhones** AR opens in Quick Look, which makes its own USDZ file from the model; wall placement there is the
thing most worth checking. **What a ✗ means:** "nothing happened" and "opened but wrong size/side" are different
problems; write which one.
