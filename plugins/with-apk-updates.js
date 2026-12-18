// Lets the sideloaded APK update itself (see src/lib/appUpdate.ts).
// REQUEST_INSTALL_PACKAGES: Android asks once to allow installs from VibeCheck.
// <queries>: Android 11+ hides other apps unless declared, so the app could not find the system installer without it.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = function withApkUpdates(config) {
  config = AndroidConfig.Permissions.withPermissions(config, ['android.permission.REQUEST_INSTALL_PACKAGES']);
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const want = { action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }], data: [{ $: { 'android:mimeType': 'application/vnd.android.package-archive' } }] };
    manifest.queries = manifest.queries ?? [{}];
    const q = manifest.queries[0];
    q.intent = q.intent ?? [];
    const has = q.intent.some((i) => i.data?.some((d) => d.$?.['android:mimeType'] === 'application/vnd.android.package-archive'));
    if (!has) q.intent.push(want);
    return cfg;
  });
};
