# Pilot checklist (Phase 2, per shop)

## Start

- [ ] Deposit received. Written agreement signed (who owns each 3D model; what happens to the links if the shop stops paying; have a lawyer review the template once).
- [ ] `node tools/cli.mjs shop --id ... --name ... --name-am ... --telegram ... --phone ...`
- [ ] For each of the 10 products: photos + measured width, depth, height; `add` with `--method` and `--minutes`.
- [ ] `node tools/cli.mjs check` passes. Build with the real `--url`. Deploy.
- [ ] Every product page opened on a cheap Android phone and an iPhone. AR tried on at least two.
- [ ] Price tags printed from `/s/<shop>/tags/`; one scanned with two phones before cutting the rest.
- [ ] Tags placed in the showroom. Links sent to the shop for Telegram (`var/links.csv`, the `telegram_link` column).
- [ ] The shop's own tablet or phone: open `/s/<shop>/?s=showroom` and keep that tab, so its visits count as showroom visits.
- [ ] Your own phone: open any page once with `?notrack=1`, so your testing is not counted.

## Every two weeks

- [ ] Visit. Ask: what did customers say? Did any sale involve the 3D or room view? Any size complaints?
- [ ] Note your real minutes per model (`stats`); try one model with a freelance Blender artist.

## End of month

- [ ] `node tools/cli.mjs report --shop <id> --lang am` and send the HTML file in Telegram (it works offline and prints).
- [ ] Ask for the renewal, or more models.

## Gate (week 10)

- [ ] At least 2 of 3 shops renew or order more.
- [ ] Your cost per model is well under your price.

If both hold: Phase 3 (turn the repeated work into a product). If not: change segment or stop, as the plan says.
