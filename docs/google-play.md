# VibeCheck — first Google Play release

Status: release engineering started; **do not submit for public review until the blockers below are resolved**.

## Existing app

- Android package: `com.raghavvsobti.vibecheck` (do not change once registered).
- App version: 1.0.0. Expo SDK 58 defaults to target Android API 36; verify in the actual AAB.
- Current GitHub APK release (build 80) is debug-signed and self-updates via GitHub, so it is not suitable for the Play Store. Play uses its own signing and updates; existing sideload users may need to uninstall their debug-signed copy before installing the Play version, after confirming their data is synced.
- The first Play upload should be an EAS production Android AAB, not the APK.

## Build

The owner’s Expo project is now created: `@raghavvsobtii/vibecheck` (project ID `5bdf6ba9-e304-478b-8f91-d43e2d565816`). The Android package stays unchanged. The `Google Play AAB (Expo)` workflow runs manually only and will use the existing repository's client configuration. Add an owner-authorized `EXPO_TOKEN` as a GitHub Actions repository secret, not in a file or chat. Confirm an upload keystore exists in the Expo Android credentials screen. The workflow syncs existing live client settings to the project production environment and queues the AAB without submitting. Use the owner's EAS account/project. Configure production environment with the existing live `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (never use a service-role/admin key). Configure the existing Firebase Android file as a file-type `GOOGLE_SERVICES_JSON` variable if using FCM. Verify live sign-in/push. Configure EAS remote versioning with a version code higher than any previous Play upload (and preferably higher than sideload build 80). Use a dedicated upload key held by EAS/the owner; never commit or publish a keystore or password.

```sh
npm ci
npm run check:play
npm run typecheck
npm run lint
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile production
```

Do not submit a demo build. The production Android profile removes the installer config plugin, blocks REQUEST_INSTALL_PACKAGES, and selects the Play-only updater stub during Android bundling. Ordinary sideload builds remain unchanged. Verify the AAB's final manifest (package, target SDK, permissions), signed upload certificate, 64-bit/16KB page-size compatibility of all native libraries, real authentication, and Firebase setup.

Review the actual app bundle in internal testing before uploading to closed testing. A separate first manual Play upload is generally required before API-based submissions.

## Play listing draft

- Name: VibeCheck
- Suggested category: Social (social recommendations, public profiles, chat).
- Suggested short description (under 80 characters): Find your next favourite with recommendations from friends.
- Suggested full description:

Discover movies, TV shows, books, games and places through the people you trust. VibeCheck helps friends share recommendations, check in, keep personal favourites and plan what to enjoy next.

Give a quick verdict on something you tried, maintain top-ten lists, and save ideas to Watch, Read, Play and Visit lists. Explore friends' tastes, send picks, and keep conversations around the things you love.

Location sharing is optional. Manage who can see your profile, block accounts and control your settings.

- Pricing: free download, owner confirmed; premium monetization can be evaluated later.
- Approved public support, safety and deletion contact: raghavvsobtii@gmail.com.
- Owner prefers English, teens and adults (proposed 13+). Verify age-appropriate features and legal age/consent rules before selecting 13–15 and 16–17; see docs/play-moderation.md.
- Upload the existing branded icon exported to 512×512, new 1024×500 feature graphic, and genuine mobile screenshots. Do not use copyrighted third-party posters in promotional assets without permission.

## Release blockers before closed/production review

1. Confirm a public support email, developer identity, app name/trademark availability, launch countries, pricing, and target audience. Do not guess declarations.
2. Review the drafted landing/privacy.html, landing/community.html and landing/delete-account.html with owner, verify retention and operational commitments, deploy and test public URLs. Publish accurate privacy policy and discoverable external account-deletion request page, linked from the app and Play listing. In-app Settings already calls `delete_my_account`; audit all storage objects, chat content, location, backups and other related data for complete deletion and disclose retention.
3. Social/UGC policy: in-app blocking exists. Implement in-app reporting for users AND individual objectionable content (profiles, messages, check-ins, stories, etc.), enforce acceptance of terms/community guidelines before posting, and actually monitor and act on reports. Confirm block rules and moderation authorization on live backend.
4. Child safety: publish explicit CSAE prohibition, support in-app feedback/reporting, designate a child safety contact, establish reviewed escalation/removal and lawful mandatory-reporting processes. Age targeting does not by itself remove social-app requirements.
5. Data safety declaration must match real behavior: identity/account info, user content (messages, posts, photos/voice), location sharing, app activity, device/push identifiers, usage of Supabase, media providers, map/geocoding services and notifications. Inventory actual collection, processing, sharing, encryption and retention; do not select "no data collected."
6. Confirm access for reviewers without reliance on a personal account or unavailable OTP; use a dedicated working reviewer account and safe instructions. Audit Google OAuth audience/production status; check email auth.
7. Review runtime permission requests, especially photos, microphone, camera and location. Verify that broad photo/video permissions are justified or removed in favour of system pickers, and no background location is requested. Test 16KB compatibility, accessibility, crashes, slow networks and invite/deep links.
8. Verify media provider rights/attribution, including TMDB branding/use conditions and screenshot rights.

## Console sequence

Create app, pick App (not Game), select verified default language and pricing. Finish app content questionnaires accurately, store listing, contact info, testing access, and app signing. Upload the signed production AAB to internal testing; then use closed testing. New personal accounts generally need at least 12 testers opted in continuously for 14 days and must apply for production access once eligibility is met. Review is not guaranteed; collect genuine feedback.

Policy references:
- https://support.google.com/googleplay/android-developer/answer/12085295
- https://support.google.com/googleplay/android-developer/answer/9876937
- https://support.google.com/googleplay/android-developer/answer/9878809
- https://support.google.com/googleplay/android-developer/answer/13327111
- https://support.google.com/googleplay/android-developer/answer/11926878
