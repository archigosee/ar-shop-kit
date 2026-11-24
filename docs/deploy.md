# Putting it online (free)

AR only starts on an **https** page, so a phone cannot use `http://localhost`. There are two free routes.

## 1. Testing on phones today: a free tunnel

A tunnel gives your computer a temporary https address. Cloudflare's quick tunnel needs no account.

1. Download `cloudflared` for Windows from Cloudflare's website (free).
2. Start the site: `node tools/cli.mjs dev`
3. In a second window: `cloudflared tunnel --url http://localhost:8787`
   It prints an address like `https://random-words.trycloudflare.com`.
4. Stop `dev` and start it again with that address, so links and QR codes use it:
   `node tools/cli.mjs dev --url https://random-words.trycloudflare.com`
5. Open `https://random-words.trycloudflare.com/census/` on each phone you can borrow.

Visits and census results go into `var/data.sqlite` on your computer. The address changes every time,
so never print price tags with it.

## 2. Real use: Cloudflare Pages and D1

Cloudflare's free plan hosts the pages and models, and runs the visit counter (`functions/`) with a free
D1 database. You need a free Cloudflare account.

Tested on this computer on 2026-11-17 with `npx wrangler@4 pages dev` (wrangler 4.164.0): pages, models
(`model/gltf-binary`), headers, events, census, the token-protected report, and `report`/`census --api` all
worked against a local D1 database. The same day the steps below were run for real and the live site at
`https://bete-3d.pages.dev` was checked: `/api/health`, the 3D product page, `census --api` with the token,
and AR on a Samsung S22 Ultra (Android 16, Chrome) all worked. The first `pages deploy` asks to install wrangler
and lists `--commit-dirty=true` to skip the warning about uncommitted files.

One time:

```
npx wrangler@4 login
npx wrangler@4 d1 create bete-3d
```

Copy the `database_id` it prints into `wrangler.toml`. Then create the project and set the admin token
(a long random password; reports are read with it):

```
npx wrangler@4 pages project create bete-3d --production-branch main
npx wrangler@4 pages secret put ADMIN_TOKEN --project-name bete-3d
```

Every time you publish:

```
node tools/cli.mjs build --url https://bete-3d.pages.dev
npx wrangler@4 pages deploy dist --project-name bete-3d
```

Run `deploy` from the project folder, so Cloudflare also picks up `functions/`. Check it worked:
open `https://bete-3d.pages.dev/api/health`; it should say `{"ok":true}`.

Read the numbers from your computer:

```
node tools/cli.mjs report --shop bole-furniture --api https://bete-3d.pages.dev --token <ADMIN_TOKEN>
node tools/cli.mjs census --api https://bete-3d.pages.dev --token <ADMIN_TOKEN>
```

To test the Cloudflare version on this computer first: `npx wrangler@4 pages dev`
(put `ADMIN_TOKEN=something` in a file named `.dev.vars` beside `wrangler.toml`).

### Your own address

`bete-3d.pages.dev` is free and works. A domain of your own (for example a `.et` or `.com` name) costs money
every year, so it is left out. If you buy one later: add it in the Cloudflare dashboard, rebuild with
`--url https://your-domain`, and reprint the price tags, because the QR codes contain the address.

## Other hosts

`dist/` is plain files, so any static host works (GitHub Pages, Netlify). Only the visit counter needs
Cloudflare, or any server that can run `node tools/cli.mjs dev --lan` behind https. Without a counter, pages
and AR still work, but the monthly report will be empty.

## Before printing price tags

1. The address in `--url` is the final one.
2. `node tools/cli.mjs check` passes.
3. You scanned one printed tag with two different phones.
