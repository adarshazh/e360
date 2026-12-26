# Exxplainer 360 — Android App (Capacitor)

This isolated `mobile/` folder packages [exxplainer360.pages.dev](https://exxplainer360.pages.dev/) as an Android app without affecting your root Cloudflare Pages deployment.

## How updates reach the app
| Change | How it arrives |
|---|---|
| Chapters, audio, case studies, glossary | Live from the website, as soon as they are on `main` |
| Design, features, fixes (`mobile/www`) | `Publish app update` runs on every merge to `main` and puts a new build in `/app`. The app downloads it and switches to it the next time it leaves the screen |
| Android parts (permissions, icon, plugins) | Needs a new install. Raise the number in `mobile/native-level` in the same change, so older installs don't download a build they can't run |

If a new build doesn't start, the app goes back to the last one that worked and skips the bad build.

## Signing key
Builds use one permanent key from two GitHub secrets: `E360_KEYSTORE_BASE64` and `E360_KEYSTORE_PASSWORD`. Back the key up: without it, updates can't install over the existing app.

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
