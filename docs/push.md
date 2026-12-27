# Notifications

## What works without any setup

- **Website:** browser push. On iPhone, add the site to the Home Screen first.
- **Android and iPhone app:** live while the app runs. With the app closed, the phone looks for news about every 15 minutes. Battery saver makes that slower. iPhone decides the timing by itself.

## Instant notifications on Android

Android delivers instant notifications only through Firebase. It is free. You do this once.

1. Open https://console.firebase.google.com and choose **Create a project**. Name it VibeCheck. You do not need Analytics.
2. On the project page choose the Android icon. Package name: `com.raghavvsobti.vibecheck`. Register, then download **google-services.json**.
3. Gear icon > **Project settings** > **Service accounts** > **Generate new private key**. A second file downloads. Treat it like a password.
4. On GitHub, open the repo > **Settings** > **Secrets and variables** > **Actions** > **New repository secret**. Add two:
   - `GOOGLE_SERVICES_JSON`: the whole text of google-services.json
   - `FIREBASE_SERVICE_ACCOUNT`: the whole text of the private key file
5. **Actions** tab: run **Deploy to Supabase**, then **Android APK**. Install the new APK and open it once.

Settings > Notifications then says "They arrive right away."

## How it works

- `supabase/upgrade-2026-12-27.sql`: each event writes a row to `notices`. Triggers cover picks, messages, friend requests, plans, reactions and check-ins with an alert.
- `supabase/functions/push`: the database calls it with a secret. It sends to Firebase and to browsers.
- `src/lib/notices.ts` and `notices.web.ts`: the app side.
- Checks: `scripts/android-notices.sh` closes the app on an emulator and waits for the notification.
