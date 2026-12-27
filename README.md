# Tierdrop

Tier lists you play. Someone makes a list, players answer quick mini-games, and the app works out their S to D ranking, crowns a winner and gives them something to share.

- `web/`: website and API: one Cloudflare Worker, with React in the browser and no framework. The Android app uses the same API.
- `android/`: native app (Kotlin, Jetpack Compose).
- `shared/`: sound effects, and test data that keeps the two copies of the ranking engine identical.
- [DESIGN.md](DESIGN.md): how it should look, sound and talk.

## Run it

```sh
cd web
npm install
cp .dev.vars.example .dev.vars   # and fill in ADMIN_TOKEN
npm run dev          # http://localhost:3000. The first start draws all stickers, which takes a few minutes
npm run seed         # starter lists (server must be running)
                     # with ADMIN_TOKEN=... in front, they also become the daily lists
npm run bots         # optional, local only: simulated players, to see crowd features
```

Open `android/` in Android Studio and run it. Debug builds talk to `http://10.0.2.2:3000`, which is your computer as seen from the emulator. Change that with `tierdrop.debugBaseUrl` in `android/gradle.properties`.

Nothing here needs a Cloudflare account. `wrangler` runs the database, bucket and party rooms on your computer and keeps them in `web/.wrangler`.

## What's in the Worker

| Part | Cloudflare product | Where |
| --- | --- | --- |
| Pages, API, share pictures | Workers | `web/worker/index.tsx`, `api.ts`, `card.tsx` |
| Lists, plays, people | D1 | `web/worker/store.ts`, tables in `web/migrations` |
| Uploaded pictures | R2 | `web/worker/store.ts` |
| Live parties, limits per visitor | Durable Objects | `web/worker/room.ts` |
| Stickers, logos, sounds, fonts, scripts | Static assets | `web/dist`, made by `npm run build` |

Pages are drawn once by the Worker, so they show up fast and link previews work. Then React takes over in the browser (`web/app/main.tsx`). Moving to another page fetches `/_page/<path>` as JSON (`web/lib/router.tsx`).

## Test it

```sh
cd web && npm run typecheck && npm test
cd android && ./gradlew testDebugUnitTest          # engine matches the website exactly
cd android && ./gradlew connectedDebugAndroidTest  # every game and a party; needs the site running
```

Without an emulator, use Google's experimental `apksim` (Android CLI, Linux or Apple Silicon):

```sh
export ANDROID_CLI_APKSIM=1
./gradlew assembleDebug -Ptierdrop.debugBaseUrl=http://127.0.0.1:3000
android apksim -- app/build/outputs/apk/debug/app-debug.apk
```

## Daily list and stickers

Everyone gets the same list each UTC day, picked from featured lists. Feature one with `POST /api/admin/moderate` and `{"action": "feature", "id": "<list>"}`, using `ADMIN_TOKEN` as the bearer token. Without featured lists the home page shows a plain welcome instead.

Item art is Microsoft's Fluent 3D emoji (MIT, from `@lobehub/fluent-emoji-3d`). `web/scripts/stickers.ts` turns every emoji and logo into a die-cut sticker once, at build time, so serving them is free. The app carries copies of the few that its introduction shows (`android/app/src/main/res/drawable-nodpi`). New items get a matching one from `web/lib/suggest.ts`.

## Playing together

Up to 12 people join a party with a four-letter code, a link or a QR code, from the website or the app. Everyone gets the same 10 cards and a final at the same time, sees who picked what after each one, and ends with the group's ranking at `/g/<id>`. Whoever plays the final also gets a ranking of their own.

Each party is one Durable Object that decides everything (`web/worker/room.ts`, with the thinking in `party.ts`). Clients ask for the state about once a second. There is no background job and no socket: whoever asks first after a card is over moves the party on. People who stop asking for 12 seconds aren't waited for, and if the host leaves, the next person takes over. Rooms are deleted after 6 quiet hours.

To put the app and a browser in one party on purpose, open a party in the browser and run `joinsAPartyByCode` with `-e room CODE`.

## How ranking works

Every game becomes weighted "A beat B" evidence for one Bayesian Bradley-Terry model (`web/lib/engine.ts`).

| Game | What it tells the model |
| --- | --- |
| This or That | One comparison |
| Tug of War | One comparison plus how strong it is |
| Love & Lose | Best and worst of 4, which settles 5 of the 6 pairs |
| Squeeze In | One item against three others |
| Tier Drop | A direct rating. Counts for less, because ratings are less reliable than choices |
| King of the Hill | Three comparisons, winner stays on |
| Blitz | One comparison. A faster tap counts as a stronger preference |
| Blind Rank | A noisy order of 5 |

The next card is the one expected to teach the model most, leaning towards the top of the list. A session is 7 to 24 cards plus a final between the top two, and the final's winner is always number one. `npm run simulate` measures accuracy against simulated players.

If you change the engine, change `Engine.kt` too, then run `npm run fixtures` and both test suites.

See [LAUNCH.md](LAUNCH.md) for going live.

## Pictures and logos

Pictures become stickers on the player's own device, on the website in `web/lib/picture.ts` and in the app in `StickerMaker.kt`. A picture with a transparent background gets a die-cut border around its shape. Anything else becomes a print with rounded corners. Nothing removes backgrounds. The server only accepts finished 480 by 480 stickers.

When the names in a list are clearly brands, items get logos by themselves (`web/worker/logos.ts`). They come from [gilbarbara/logos](https://github.com/gilbarbara/logos) and [Simple Icons](https://simpleicons.org).
