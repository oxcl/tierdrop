# Tierdrop

Open a list, like dream cars or your ideal type, and hit Play. Every round is another game that takes a few taps: smash or pass, Fuck Marry Kill, save one, who would…, stop the wheel, a $15 team, a mini tier list, knockout and more. Whoever made the list chose which ones, and the last round is between your favourites. Or play tug of war with it, live, everyone on their own phone. Full photos, several per person, or your own. Every finished mix is a link and a picture to send around, and friends can play the very same rounds and compare.

- `web/`: website and API: one Cloudflare Worker, with React in the browser and no framework. The Android app uses the same API.
- `android/`: native app (Kotlin, Jetpack Compose).
- `shared/`: sound effects.
- [DESIGN.md](DESIGN.md): how it should look, sound and talk.

## Run it

```sh
cd web
npm install
cp .dev.vars.example .dev.vars   # and fill in ADMIN_TOKEN
npm run dev                      # http://localhost:3000
```

Open `android/` in Android Studio and run it. Debug builds talk to `http://10.0.2.2:3000`, which is your computer as seen from the emulator. Change that with `tierdrop.debugBaseUrl` in `android/gradle.properties`.

Nothing here needs a Cloudflare account. `wrangler` runs the database and bucket on your computer and keeps them in `web/.wrangler`.

## What's in the Worker

| Part | Cloudflare product | Where |
| --- | --- | --- |
| Pages, API, share pictures | Workers | `web/worker/index.tsx`, `api.ts`, `card.tsx` |
| Sets, results, people | D1 | `web/worker/store.ts`, tables in `web/migrations` |
| Uploaded photos | R2 | `web/worker/store.ts` |
| Tug of war, limits per visitor | Durable Objects | `web/worker/tug.ts`, `limit.ts` |
| Our photos, sounds, fonts, scripts | Static assets | `web/dist`, made by `npm run build` |

Pages are drawn once by the Worker, so they show up fast and link previews work. Then React takes over in the browser (`web/app/main.tsx`). Moving to another page fetches `/_page/<path>` as JSON (`web/lib/router.tsx`).

## Games

| What | Where |
| --- | --- |
| The games themselves | `web/components/games.tsx` |
| Names, and what a result looks like for each one | `web/lib/games.ts` |
| Front page: trending, popular, new, who's winning | `web/components/Home.tsx`, numbers from `feed` in `web/worker/store.ts` |
| A mix: how many each round gets, who's dealt, who wins overall | `web/lib/mix.ts`, in the app `Mix.kt` |
| Our sets and the games they're played with | `OURS` in `web/lib/types.ts` |
| One set, and playing it | `web/components/Set.tsx` |
| The last screen | `web/components/Ending.tsx`, as a picture in `web/worker/card.tsx` |

A game gets photos and ends with a list of `[photo, number]`. The number is a place, a tier, a price, a streak or one of the marks the game gives out, like Smash and Pass. To add a game, describe it in `lib/games.ts`, say how many it gets in `lib/mix.ts` and add it to `PLAY` in `components/games.tsx`. Saving, sharing, comparing and percentages then work by themselves.

Only a person's first go at a set counts for the percentages, and they show up once 3 people have played.

## Photos

Our own photos are in `web/lib/photos.json`, with files in `web/public/photos`. `OURS` in `web/lib/types.ts` makes sets out of them, and one photo can be in several. They come from Wikimedia Commons and iNaturalist under free licences, and the credits on each set's page are required. `more` holds extra photos of the same one, `wide` ones are shown whole on black.

Someone's own photos stay on their device until they ask for a link. They're made smaller there first, which also removes the location. "Jennie 1" and "Jennie 2" become one Jennie with two photos.

## Test it

```sh
cd web && npm run typecheck && npm test
cd android && ./gradlew testDebugUnitTest
cd android && ./gradlew connectedDebugAndroidTest  # every game; needs the site running
```

Without an emulator, use Google's experimental `apksim` (Android CLI, Linux or Apple Silicon):

```sh
export ANDROID_CLI_APKSIM=1
./gradlew assembleDebug -Ptierdrop.debugBaseUrl=http://127.0.0.1:3000
android apksim -- app/build/outputs/apk/debug/app-debug.apk
```

See [LAUNCH.md](LAUNCH.md) for going live.
