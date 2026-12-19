# Sanam PV — store apps (iPhone + Android)

A Capacitor shell that opens the live tool (`server.url` in `capacitor.config.json`,
`https://sanam-pv-production.up.railway.app`). Every update to the site reaches the apps by itself;
a new store build is only needed to change the name, icon or native settings.

- App id: `com.sanampv.app` (cannot change after the first store upload)
- Android: `android/` · iPhone: `ios/` (Swift Package Manager, no CocoaPods)
- Needs Node 24+ for the Capacitor CLI.

## Android test app (free)
GitHub Actions → «Android test app (APK)» → latest run → Artifacts → `sanam-pv-android-apk`.
Unzip, copy `app-debug.apk` to the phone and open it (allow «install unknown apps»).

## Google Play (25 $ once)
1. Open a developer account at https://play.google.com/console
2. Android Studio: `npm i && npx cap sync android && npx cap open android`
   → Build → Generate Signed App Bundle (.aab). Keep the keystore file and password safe:
   every later update must be signed with the same key.
3. Play Console → create app → upload the .aab → store listing, privacy policy, content rating.

## App Store (99 $ / year, needs a Mac with Xcode)
1. Join https://developer.apple.com/programs/
2. On the Mac: `npm i && npx cap sync ios && npx cap open ios`
   → set the Team under Signing → Product → Archive → Distribute → App Store Connect.
3. App Store Connect → new app (bundle id `com.sanampv.app`) → screenshots, privacy → submit.

Apple can refuse an app that is only a website (guideline 4.2). Things that help: a reviewer
login (the tool is behind `APP_PASSWORD`), and phone-only features (camera site photos,
GPS location, PDF share sheet) added through Capacitor plugins.

## Known limits of the shell
- Downloads and printing (PDF / DXF / quotation) from inside the app need native plugins
  (file share sheet), not added yet.
- The app needs internet; without it `www/offline.html` shows a retry button.
