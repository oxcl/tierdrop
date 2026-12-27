# Going live

## Website, on Cloudflare
You need a Cloudflare account on the Workers Paid plan ($5 a month), because drawing share pictures takes more computing than the free plan allows, and R2 switched on in the dashboard.

1. Check that the name is free: domain, Play Store and trademarks. "Tierdrop" has not been checked.
2. In `web/`: `npm install`, then `npx wrangler login`.
3. The database and bucket in `wrangler.jsonc` belong to the live site. For a copy on another account: `npx wrangler d1 create tierdrop`, put the `database_id` it prints in `wrangler.jsonc`, then `npx wrangler r2 bucket create tierdrop-pictures`.
4. `npm run deploy`. It builds the site, updates the tables and publishes. Use the same command for every later version.
5. Once: `npx wrangler secret put ADMIN_TOKEN`, with a long random value.
6. Run the seed once: `SEED_URL=https://your-site ADMIN_TOKEN=... npm run seed`. The token puts the starter lists in the daily rotation. Never run `bots` on it.
7. The address is under `routes` in `wrangler.jsonc`, and the app's is `tierdrop.baseUrl` in `android/gradle.properties`. Change both together, before sharing widely, because old links keep the old address.
8. Put your contact address in `CONTACT_EMAIL` in `wrangler.jsonc`. It appears on the privacy and terms pages.

A party costs about one small request per player per second while it lasts. Set a billing alert before promoting the site.

## Moderation (do this before inviting strangers)
Anyone can publish text and photos, so someone has to look at reports.
- A list is hidden once 3 different people report it. Nothing checks content *before* it is published. Add an image and text moderation service before promoting the app.
- Photos of actors and film scenes usually belong to someone, and logos are trademarks. The terms make uploaders responsible, but you need a way to receive takedown requests and must act on them. Ask a lawyer about the automatic logos if you plan to earn money with them.
- List reports: `curl -H "Authorization: Bearer $ADMIN_TOKEN" https://your-site/api/admin/reports`
- Act on one: `POST /api/admin/moderate` with `{"action": "hide" | "restore" | "delete-user", "id": "..."}`
- People are anonymous, so a determined troll can start over with a new session.
- Have someone qualified review the privacy and terms pages. They are plain-language drafts.

## The APK on GitHub
Every push that touches the app builds it and publishes a release (`.github/workflows/android.yml`). The newest one is always at https://github.com/oxcl/tierdrop/releases/latest/download/tierdrop.apk

Android only installs an update that is signed with the same key as the installed app. Until you add a key, every build gets a new one, and people have to uninstall first. To fix that, run this once, keep `tierdrop.jks` and its password somewhere safe, and never put them in the repository:

```sh
keytool -genkeypair -keystore tierdrop.jks -storetype PKCS12 -alias tierdrop -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Tierdrop"
base64 -w0 tierdrop.jks   # on a Mac: base64 -i tierdrop.jks
```

Then add two repository secrets on GitHub, under Settings > Secrets and variables > Actions: `ANDROID_KEYSTORE` with the long text, and `ANDROID_KEYSTORE_PASSWORD`.

## Google Play
1. Check `tierdrop.baseUrl` in `android/gradle.properties`.
2. Create an upload key and `android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Both are git-ignored. Back the key up.
3. `./gradlew bundleRelease`, then upload `app/build/outputs/bundle/release/app-release.aab`.
4. Copy the SHA-256 from Play Console > App integrity into `ANDROID_CERT_SHA256` in `web/wrangler.jsonc`, so shared links and party invitations open the app.
5. Personal developer accounts created after 13 Nov 2023 need a closed test with at least 12 testers for 14 days in a row before production. Start this early.
6. Declare user-generated content in the content rating form. Google requires reporting and blocking inside the app. Both are there, under "Report or block".
7. Test on a real phone first: the share sheet, photo picker, saving to the gallery and links opening the app don't run in `apksim`.

The app targets Android 16 (API 36), which Google Play has required since 31 August 2026.

## Ads (later)
- **Website:** set `ADSENSE_CLIENT` and `ADSENSE_SLOT` in `wrangler.jsonc` and deploy. Slots are already on the home, list and result pages, and `/ads.txt` is served for you. AdSense approval usually needs real content and traffic.
- **App:** not wired up. Add the Google Mobile Ads SDK with a banner on the result screen, and possibly an interstitial after the result, never before it.
- Keep ads off the play screen. Accidental taps there can get the account suspended.
- Both need a consent message for visitors in the EEA and UK, and an update to the privacy page and Play's data safety form.
