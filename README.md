# Tierdrop

Tier lists you play. Someone makes a list, players answer quick mini-games, and the app works out their S to D ranking, crowns a winner and gives them something to share.

- `web/`: website and API (Next.js, Postgres). The Android app uses the same API.
- `android/`: native app (Kotlin, Jetpack Compose).
- `shared/`: sound effects, and test data that keeps the two copies of the ranking engine identical.
- [DESIGN.md](DESIGN.md): how it should look, sound and talk.

## Run it

```sh
cd web
npm install
npm run dev          # http://localhost:3000, with an embedded database in web/.data
npm run seed         # starter lists (server must be running)
                     # with ADMIN_TOKEN set for both, they also become the daily lists
npm run bots         # optional, local only: simulated players, to see crowd features
```

Open `android/` in Android Studio and run it. Debug builds talk to `http://10.0.2.2:3000`, which is your computer as seen from the emulator. Change that with `tierdrop.debugBaseUrl` in `android/gradle.properties`.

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

Item art is Microsoft's Fluent 3D emoji (MIT, from `@lobehub/fluent-emoji-3d`), cut out as stickers by `web/lib/sticker.ts` and served from `/e/<emoji>`. New items get a matching one from `web/lib/suggest.ts`.

## Playing together

Up to 12 people join a party with a four-letter code, a link or a QR code, from the website or the app. Everyone gets the same 10 cards and a final at the same time, sees who picked what after each one, and ends with the group's ranking at `/g/<id>`. Whoever plays the final also gets a ranking of their own.

The server decides everything (`web/lib/party.ts`). Clients ask for the state about once a second. There is no background job and no socket: whoever asks first after a card is over moves the party on. That works on any host. People who stop asking for 12 seconds aren't waited for, and if the host leaves, the next person takes over. Rooms are deleted after 6 quiet hours.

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

`npm install` downloads the model that cuts subjects out of photos (43 MB, [silueta](https://github.com/danielgatis/rembg)) into `web/models` and checks it. If that failed, run `npm run model`. Without it the site works, but photos keep their background. It runs on your own server: about a second and up to 400 MB of memory per photo, one photo at a time.

When the names in a list are clearly brands, items get logos by themselves (`web/lib/logos.ts`). They come from [gilbarbara/logos](https://github.com/gilbarbara/logos) and [Simple Icons](https://simpleicons.org).
