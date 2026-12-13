# VibeCheck on iPhone

## Check it builds (no Apple account)

The **iOS check** workflow builds the app for the iPhone simulator on a Mac, opens it and takes a screenshot.
Run it from the Actions tab. The screenshot and the simulator app are under the run's Artifacts.

## Put it on a real iPhone

Apple only installs apps signed with an Apple Developer account ($99 a year).

1. Join the Apple Developer Program with your Apple ID.
2. On your computer: `npx eas-cli@latest login`, then `npx eas-cli@latest build --platform ios --profile preview`.
   EAS asks for your Apple ID once, makes the certificates, and registers your iPhone (scan the QR code it shows).
3. Open the link EAS gives you on the iPhone to install.

For the App Store or TestFlight use `--profile production`, then `npx eas-cli@latest submit --platform ios`.

## Without any of that

The website works in iPhone Safari today. Add it to the Home Screen for a full-screen app. See docs/website.md.
