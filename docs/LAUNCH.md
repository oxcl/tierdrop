# Going live

## Website, on Cloudflare
You need a Cloudflare account on the Workers Paid plan ($5 a month), because drawing share pictures takes more computing than the free plan allows, and R2 switched on in the dashboard.

1. Check that the name is free: domain, Play Store and trademarks. "ZuzuPick" has had no trademark check.
2. In `web/`: `npm install`, then `npx wrangler login`.
3. The database and bucket in `wrangler.jsonc` belong to the live site. For a copy on another account: `npx wrangler d1 create zuzupick`, put the `database_id` it prints in `wrangler.jsonc`, then `npx wrangler r2 bucket create zuzupick-pictures`.
4. `npm run deploy`. It builds the site, updates the tables and publishes. Use the same command for every later version.
5. Once: `npx wrangler secret put ADMIN_TOKEN`, with a long random value.
6. Moving to zuzupick.com, once it's on the same Cloudflare account: add it to `routes` in `wrangler.jsonc`, set `MAIN_HOST` to `zuzupick.com` and deploy. Links to the old address then lead to the new one. After that, change `zuzupick.baseUrl` in `android/gradle.properties`.
7. Put your contact address in `CONTACT_EMAIL` in `wrangler.jsonc`. It appears on the privacy and terms pages.

Set a billing alert before promoting the site.

## Moderation (do this before inviting strangers)
Anyone can publish text and photos, so someone has to look at reports.
- A set is hidden once 3 different people report it. Nothing checks content *before* it is published. Add an image and text moderation service before promoting the app.
- Photos usually belong to whoever took them. The terms make uploaders responsible, but you need a way to receive takedown requests and must act on them.
- Reports: `curl -H "Authorization: Bearer $ADMIN_TOKEN" https://your-site/api/admin/reports`
- Act on one: `POST /api/admin/moderate` with `{"action": "hide" | "restore" | "delete-user", "id": "..."}`
- People are anonymous, so a determined troll can start over with a new session.
- Have someone qualified review the privacy and terms pages. They are plain-language drafts.

## The APK on GitHub
Every push that touches the app builds it and publishes a release (`.github/workflows/android.yml`). The newest one is always at `releases/latest/download/zuzupick.apk` in this repository.

Android only installs an update that is signed with the same key as the installed app. Until you add a key, every build gets a new one, and people have to uninstall first. To fix that, run this once, keep `zuzupick.jks` and its password somewhere safe, and never put them in the repository:

```sh
keytool -genkeypair -keystore zuzupick.jks -storetype PKCS12 -alias zuzupick -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=ZuzuPick"
base64 -w0 zuzupick.jks   # on a Mac: base64 -i zuzupick.jks
```

Then add two repository secrets on GitHub, under Settings > Secrets and variables > Actions: `ANDROID_KEYSTORE` with the long text, and `ANDROID_KEYSTORE_PASSWORD`.

## Google Play
1. Check `zuzupick.baseUrl` in `android/gradle.properties`.
2. Create an upload key and `android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Both are git-ignored. Back the key up.
3. `./gradlew bundleRelease`, then upload `app/build/outputs/bundle/release/app-release.aab`.
4. Copy the SHA-256 from Play Console > App integrity into `ANDROID_CERT_SHA256` in `web/wrangler.jsonc`, so shared links and tug of war invitations open the app.
5. Personal developer accounts created after 13 Nov 2023 need a closed test with at least 12 testers for 14 days in a row before production. Start this early.
6. Declare user-generated content in the content rating form. Google requires reporting and blocking inside the app. Both are there, under "Report or block".
7. Test on a real phone first: the share sheet, photo picker, saving to the gallery and links opening the app don't run in `apksim`.

The app targets Android 16 (API 36), which Google Play has required since 31 August 2026.

## Ads
### On the website
The website is ready for AdSense. Ads show on the front page, on every list and below a finished result, never during a game. Until step 4 nothing from Google is loaded.

1. Google reviews a whole domain, like `example.com`, and looks for `ads.txt` there. So `example.com` itself has to show this site or send people to it, `/ads.txt` included.
2. Make an account at https://adsense.google.com and add that domain. Put the number that starts with `ca-pub-` in `ADSENSE_CLIENT` in `web/wrangler.jsonc`, then `npm run deploy`. That adds the tag Google looks for, `/ads.txt`, and the part about ads on the privacy page. Choose "Meta tag" as the way to verify, then ask for the review. It takes from a few days to a few weeks.
3. In AdSense, under Privacy & messaging, publish the message for European visitors. Google shows it by itself. Under Ads, leave Auto ads off: those would also show up during games.
4. Once approved, make one responsive display ad under Ads > By ad unit, put its number in `ADSENSE_SLOT` and deploy.

Never tap your own ads, and don't ask others to. Google closes accounts for that.

5. Full-screen ads after a game are a separate programme, H5 Games Ads. Apply at https://adsense.google.com/start/h5-beta/ and set `ADSENSE_FULL` to `on` once you're in. Google decides who gets it.

### Before either
Ads wait for a domain of its own: Google looks at the whole domain, not at a subdomain. Once ads are on, take "There are no ads yet" out of `web/components/legal.tsx`.

### In the app
AdSense is only for websites, so the app uses AdMob: a big banner below a result, and a full-screen ad, often a video, when someone leaves a finished game, at most once a minute. It's off until you do this:

1. Make an account at https://admob.google.com and add the Android app.
2. Make two ad units: an interstitial, and a banner. Put their numbers and the app's in `android/gradle.properties`, under `zuzupick.admob`. The next build has real ads.
3. Under Privacy & messaging, publish the message for European visitors. The app shows it by itself.
4. Don't open a build with real ads to test: register your phone as a test device in AdMob first.
5. In Play Console, say that the app has ads and uses the advertising ID, and fill in the data safety form. Google lists what its ads library collects.
6. AdMob wants an `app-ads.txt` with the same line as `ads.txt`, at the root of the developer website in your Play listing.
