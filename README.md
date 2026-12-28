# ZuzuPick

[![Website](../../actions/workflows/web.yml/badge.svg)](../../actions/workflows/web.yml)
[![Android app](../../actions/workflows/android.yml/badge.svg)](../../actions/workflows/android.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-ff3d7f)](LICENSE)

Quick picking games for the web and Android. Open a list, like dream cars or your ideal type, and hit Play: every round is a different game that takes a few taps.

**[Play it](https://tierdrop.digga.pw)** · **[Get the Android app](../../releases/latest)**

![The front page, a knockout between a chipmunk and a meerkat, a $15 team of cars, the wheel, and the result](docs/screenshots.webp)

- **Eleven games**: smash or pass, save one, who would…?, stop the wheel, a $15 team, a mini tier list, knockout and more. Whoever makes a list picks which ones it's played with, and the last round is between your favourites.
- **One or the other**: any two in a list face each other on a page of their own, everybody votes, and the winner meets the next one. Everyone has a page with how they're doing.
- **Tug of war**, live, with everyone on their own phone.
- **Made to be shared**: every result is a link and a picture. Friends play the very same rounds and see how alike you are.
- **Videos to post**: any list turns into a vertical picture or video for TikTok, Reels or Shorts, made on your own device.
- **Your own lists** from your own photos and GIFs, several per person. Photos are made smaller on the device, which also removes their location.
- **No account needed.** The website installs like an app and works on phones and computers.

## How it's built

| | |
| --- | --- |
| **Website and API** | TypeScript, React 19 and Hono in a single Cloudflare Worker. Pages are drawn on the server, then React takes over. No framework, and a small router of its own. |
| **Data** | D1 (SQLite) for lists and results, R2 for photos, Durable Objects with WebSockets for tug of war and for limits per visitor |
| **Android** | Native Kotlin and Jetpack Compose, on the same API |
| **Tests** | API tests inside Cloudflare's own runtime, and app tests that play every game against a running site |
| **Releases** | GitHub Actions tests the app and publishes an APK with every change to it |

- `web/`: website and API: one Cloudflare Worker, with React in the browser and no framework. The Android app uses the same API.
- `android/`: native app (Kotlin, Jetpack Compose).
- `shared/`: sound effects.
- [docs/DESIGN.md](docs/DESIGN.md): how it should look, sound and talk.

## Run it

```sh
cd web
npm install
cp .dev.vars.example .dev.vars   # and fill in ADMIN_TOKEN
npm run dev                      # http://localhost:3000
```

Open `android/` in Android Studio and run it. Debug builds talk to `http://10.0.2.2:3000`, which is your computer as seen from the emulator. Change that with `zuzupick.debugBaseUrl` in `android/gradle.properties`.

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
| Our sets and the games they're played with | `web/lib/ours.ts` |
| One set, and playing it | `web/components/Set.tsx` |
| The last screen | `web/components/Ending.tsx`, as a picture in `web/worker/card.tsx` |

A game gets photos and ends with a list of `[photo, number]`. The number is a place, a tier, a price, a streak or one of the marks the game gives out, like Smash and Pass. To add a game, describe it in `lib/games.ts`, say how many it gets in `lib/mix.ts` and add it to `PLAY` in `components/games.tsx`. Saving, sharing, comparing and percentages then work by themselves.

Only a person's first go at a set counts for the percentages, and they show up once 3 people have played.

## Photos

Our own photos are in `web/lib/photos.json`, with files in `web/public/photos`. `web/lib/ours.ts` makes sets out of them, and one photo can be in several. They come from Wikimedia Commons and iNaturalist under free licences, and the credits on each set's page are required. `more` holds extra photos of the same one, `wide` ones are shown whole on black.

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
./gradlew assembleDebug -Pzuzupick.debugBaseUrl=http://127.0.0.1:3000
android apksim -- app/build/outputs/apk/debug/app-debug.apk
```

See [docs/LAUNCH.md](docs/LAUNCH.md) for going live.

## Contributing

Ideas, bug reports and pull requests are welcome. For a new game, see [Games](#games): it needs a version in `web/` and one in `android/`. Please run the tests above first.

## Licence

The code and the sounds are under the [MIT licence](LICENSE).

The photos are not. Each one has its own licence, mostly Creative Commons, and `web/lib/photos.json` says who took it, where it's from and which licence it has. That goes for the photos in the screenshots too. The people in them have nothing to do with this project. The font is [Nunito](https://github.com/googlefonts/nunito), under the SIL Open Font License.
