# Exxplainer 360 — Android App (Capacitor)

This isolated `mobile/` folder packages [exxplainer360.pages.dev](https://exxplainer360.pages.dev/) as an Android app without affecting your root Cloudflare Pages deployment.

## Why this setup fits your stack
- **Instant content updates:** The app loads `https://exxplainer360.pages.dev/` over HTTPS with offline caching from `sw.js`. When you push new chapters or fixes to GitHub/Cloudflare Pages, Android users get them automatically.
- **Same-origin backend:** Supabase Auth (email/password + magic links), progress sync, and Cloudflare Workers AI marking (`/api/mark`) all work on the same origin with zero CORS changes.
- **Tiny APK:** Audio stays hosted on Cloudflare CDN and caches on demand via `sw.js` instead of bloating the Play Store download.
- **Offline fallback:** `www/index.html` provides a branded retry screen if the app is opened for the first time with no connection.

## Build locally

```bash
cd mobile
npm install
npx cap sync android
cd android
./gradlew assembleDebug
```

Debug APK output:
`mobile/android/app/build/outputs/apk/debug/app-debug.apk`

## Build a Play Store release (`.aab`)

1. Open `mobile/android` in **Android Studio**.
2. Go to **Build → Generate Signed App Bundle / APK → Android App Bundle**.
3. Create and back up your upload keystore (never commit `.jks` / `.keystore` files to Git).
4. Upload the `.aab` to Google Play Console (Internal Testing → Production).
