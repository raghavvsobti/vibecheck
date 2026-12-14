# VibeCheck on iPhone

## Check it builds (no Apple account)

The **iOS check** workflow builds the app for the iPhone simulator on a Mac, opens it and takes a screenshot.
Run it from the Actions tab. The screenshot and the simulator app are under the run's Artifacts.

## Install the .ipa with your own Apple ID (free)

The **iOS IPA (unsigned)** workflow builds `VibeCheck-...-unsigned.ipa` and attaches it to a release named `ipa-<number>`.
An iPhone refuses unsigned apps, so sign it on your computer first:

1. Install Sideloadly (sideloadly.io) on your Mac or Windows PC. On Windows it also needs iTunes and iCloud from Apple's website, not the Microsoft Store.
2. Plug in the iPhone and trust the computer.
3. Drag the .ipa into Sideloadly, enter your Apple ID, press Start.
4. On the iPhone: Settings > General > VPN & Device Management > your Apple ID > Trust.
   On iOS 16 and later also turn on Settings > Privacy & Security > Developer Mode, then restart.

A free Apple ID signs apps for 7 days. Re-sign the same way to keep using it (your data stays, it lives in Supabase).
Push notifications do not work with a free Apple ID. Everything else does.

## Put it on a real iPhone (Apple Developer account)

Apple only installs apps signed with an Apple Developer account ($99 a year).

1. Join the Apple Developer Program with your Apple ID.
2. On your computer: `npx eas-cli@latest login`, then `npx eas-cli@latest build --platform ios --profile preview`.
   EAS asks for your Apple ID once, makes the certificates, and registers your iPhone (scan the QR code it shows).
3. Open the link EAS gives you on the iPhone to install.

For the App Store or TestFlight use `--profile production`, then `npx eas-cli@latest submit --platform ios`.

## Without any of that

The website works in iPhone Safari today. Add it to the Home Screen for a full-screen app. See docs/website.md.
