# Phone census

**Question:** what share of the phones your customers carry can place a product in a room?
The research could not confirm whether entry phones (Tecno Spark and Pop, Infinix Hot and Smart, itel) are
ARCore-certified. This answers it with real phones. Aim for **at least 15**.

## Setup (once)

1. Put the site on https: a tunnel or Cloudflare (`docs/deploy.md`).
2. Turn the address into a QR code: the site's own `/census/` page link works in any free QR maker, or simply
   send it in a Telegram chat.

## With each phone (one minute)

1. Open the `/census/` link in the phone's normal browser (Chrome on Android, Safari on iPhone).
2. Wait for "3D works". Tap **Try the room view now**.
3. Answer what happened: the sofa stood on the floor / a 3D viewer without camera / nothing.
4. Check the phone name the page guessed (fix it to what people call it, for example "Tecno Spark 10").
5. In the note: whose phone, Wi-Fi or mobile data.
6. Tap **Save**.

**Then repeat steps 1 to 6 with the same link opened from inside a Telegram chat.** This answers the second open
question: does AR work from Telegram's built-in browser, or must customers open Chrome?

## Read the results

```
node tools/cli.mjs census                      # results collected on this computer
node tools/cli.mjs census --api https://... --token ...   # results collected on Cloudflare
```

It prints each phone, the share where AR really worked, the Telegram result, and writes `reports/census.csv`.

| Result | What it means for the product |
| --- | --- |
| Most phones launch AR | Lead with "View in your room" in Telegram posts |
| AR works in Chrome but not inside Telegram | Posts say "open in Chrome"; the product page already tells Telegram users how |
| Few phones launch AR | The plan says: the shop's own tablet or phone in the showroom becomes the main product; customers' phones get the 3D view and measurements |

## Paper backup (if the phone cannot save)

| # | Phone name | Whose | Browser / Telegram | 3D loaded? seconds | AR: worked / 3D only / nothing / no button | Note |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
