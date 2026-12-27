# Going live

## Website
1. Check that the name is free: domain, Play Store and trademarks. "Tierdrop" has not been checked.
2. Create a Postgres database and host `web/` anywhere that runs Next.js. Settings are explained in `web/.env.example`. Tables are created on first start.
3. Set `NEXT_PUBLIC_SITE_URL` before building. It ends up in share links and pictures.
4. Run the seed once: `SEED_URL=https://your-site ADMIN_TOKEN=... npm run seed`. The token puts the starter lists in the daily rotation. Never run `bots` on it.

Give the server 2 GB of memory. It peaked at 1.2 GB in a test with a party, share pictures and 8 photo uploads at once. Share pictures take a second or two to draw. Put a CDN in front of the site so each one is drawn once.

Parties cost about one small request per player per second while they last. Watch the database when they catch on. The limit on wrong party codes is counted per server and by `X-Forwarded-For`, so your host must set that header itself, and not pass on what visitors send.

## Moderation (do this before inviting strangers)
Anyone can publish text and photos, so someone has to look at reports.
- A list is hidden once 3 different people report it. Nothing checks content *before* it is published. Add an image and text moderation service before promoting the app.
- Photos of actors and film scenes usually belong to someone, and logos are trademarks. The terms make uploaders responsible, but you need a way to receive takedown requests and must act on them. Ask a lawyer about the automatic logos if you plan to earn money with them.
- List reports: `curl -H "Authorization: Bearer $ADMIN_TOKEN" https://your-site/api/admin/reports`
- Act on one: `POST /api/admin/moderate` with `{"action": "hide" | "restore" | "delete-user", "id": "..."}`
- People are anonymous, so a determined troll can start over with a new session.
- Have someone qualified review the privacy and terms pages. They are plain-language drafts.

## Google Play
1. Set `tierdrop.baseUrl` in `android/gradle.properties`.
2. Create an upload key and `android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Both are git-ignored. Back the key up.
3. `./gradlew bundleRelease`, then upload `app/build/outputs/bundle/release/app-release.aab`.
4. Copy the SHA-256 from Play Console > App integrity into `ANDROID_CERT_SHA256` on the website, so shared links and party invitations open the app.
5. Personal developer accounts created after 13 Nov 2023 need a closed test with at least 12 testers for 14 days in a row before production. Start this early.
6. Declare user-generated content in the content rating form. Google requires reporting and blocking inside the app. Both are there, under "Report or block".
7. Test on a real phone first: the share sheet, photo picker, saving to the gallery and links opening the app don't run in `apksim`.

The app targets Android 16 (API 36), which Google Play has required since 31 August 2026.

## Ads (later)
- **Website:** set `NEXT_PUBLIC_ADSENSE_CLIENT` and `NEXT_PUBLIC_ADSENSE_SLOT` and rebuild. Slots are already on the home, list and result pages, and `/ads.txt` is served for you. AdSense approval usually needs real content and traffic.
- **App:** not wired up. Add the Google Mobile Ads SDK with a banner on the result screen, and possibly an interstitial after the result, never before it.
- Keep ads off the play screen. Accidental taps there can get the account suspended.
- Both need a consent message for visitors in the EEA and UK, and an update to the privacy page and Play's data safety form.
