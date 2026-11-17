# The visit counter

The only server code is `api/core.mjs`. It stores anonymous page events (for the monthly report) and
phone-census results. It is written with web standards only, so the same file runs in `node tools/cli.mjs dev`
(SQLite file `var/data.sqlite`) and on Cloudflare (`functions/api/[[path]].js`, D1 database).
It could be rewritten in Go later without changing the pages.

## What is stored, and what is not

Stored per event: time, the Addis Ababa date, event type, shop id, product code, a random id that lives only
while the browser tab is open, where the visit came from, language, in-app browser name, and for some events
a load time or an AR mode. **No IP address, no cookie, no name, no phone number, no location.**

Link-preview robots (Telegram's, Google's) are answered but not counted. Open any page once with
`?notrack=1` to stop counting your own phone (`?notrack=0` undoes it). A shop's showroom tablet should be
counted: open its catalogue with `?s=showroom` instead.

## Events

| Event | Sent when |
| --- | --- |
| `open` | A product or catalogue page is opened |
| `cap` | The page knows whether the phone offers AR (`ar` 1/0; `xr` yes/no/na for in-browser AR) |
| `load` | The 3D model finished loading (`ms` = how long it took) |
| `load_fail` | The model failed to load |
| `ar_tap` | "View in your room" was tapped (`d` = webxr, scene-viewer or quick-look) |
| `ar_open` | The phone left the page for its AR viewer, or in-browser AR started |
| `ar_placed` | In-browser AR placed the product (Scene Viewer and Quick Look cannot report this) |
| `ar_fail` | AR did not start |
| `contact` | Telegram or call button tapped |

Sources (`src`): `qr` (price tag; QR codes carry `?s=qr`), `tg`, `ig`, `tt`, `fb`, `showroom`, `web`, `direct`.
Add `?s=tg` to links you post on Telegram, and `?s=showroom` on a shop's own tablet.

## Addresses

| Method and path | Who | What |
| --- | --- | --- |
| `POST /api/e` | Pages | One event, JSON in the body, at most 4 KB. Answers 204. |
| `POST /api/census` | `/census/` page | One census result. |
| `GET /api/report?shop=&from=&to=` | You, with `Authorization: Bearer <ADMIN_TOKEN>` | The report numbers for a shop and a date range (YYYY-MM-DD). |
| `GET /api/census` | You, with the token | Every census result. |
| `GET /api/health` | Anyone | `{"ok":true}` |

A browser on another website cannot write events (requests with a foreign `Origin` are refused).
Without an `ADMIN_TOKEN` configured, the two read addresses refuse everyone.

## Reading the numbers

- A "person" is one visit from one browser tab: one customer on two days counts twice.
- "Room view opened" on Android and iPhone means the page went into the background within 8 seconds of the tap,
  which is what happens when the AR app opens. The page cannot see inside that app.
