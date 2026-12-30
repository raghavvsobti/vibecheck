const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const resolveConfig = require('../app.config.js');
const original = require('../app.json').expo;
const eas = require('../eas.json');
test('Play config preserves package and removes APK installer', () => {
  process.env.EXPO_PUBLIC_DISTRIBUTION = 'play';
  const cfg = resolveConfig({ config: original });
  assert.equal(cfg.android.package, 'com.raghavvsobti.vibecheck');
  assert.ok(cfg.android.blockedPermissions.includes('android.permission.REQUEST_INSTALL_PACKAGES'));
  assert.ok(!cfg.plugins.includes('./plugins/with-apk-updates.js'));
  assert.ok(original.plugins.includes('./plugins/with-apk-updates.js'));
});
test('ordinary build config is unchanged', () => {
  delete process.env.EXPO_PUBLIC_DISTRIBUTION;
  assert.equal(resolveConfig({ config: original }), original);
});
test('EAS Android production selects store bundle and excludes sideloading', () => {
  const a = eas.build.production.android;
  assert.equal(a.distribution, 'store');
  assert.equal(a.buildType, 'app-bundle');
  assert.equal(a.env.EXPO_PUBLIC_DISTRIBUTION, 'play');
  // Match the proven ARM64 APK build; keep the signed Play AAB task and bounded worker concurrency.
  assert.equal(a.gradleCommand, ':app:bundleRelease -PreactNativeArchitectures=arm64-v8a --max-workers=1 --no-parallel --stacktrace');
  assert.equal(a.env.CMAKE_BUILD_PARALLEL_LEVEL, '2');
});
test('Play build stops on missing Supabase production configuration', () => {
  const env = { ...process.env, EXPO_PUBLIC_DISTRIBUTION: 'play', EXPO_PUBLIC_SUPABASE_URL: '', EXPO_PUBLIC_SUPABASE_ANON_KEY: '' };
  assert.notEqual(spawnSync(process.execPath, ['scripts/check-play-build.cjs'], { env }).status, 0);
  env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.invalid';
  env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-only';
  assert.equal(spawnSync(process.execPath, ['scripts/check-play-build.cjs'], { env }).status, 0);
});
