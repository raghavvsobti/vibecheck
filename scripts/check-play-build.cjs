// Run before EAS installs packages. A public Play AAB must not quietly become a demo.
if (process.env.EAS_BUILD_PLATFORM === 'android' && process.env.EAS_BUILD_PROFILE === 'production'
    && process.env.EXPO_PUBLIC_DISTRIBUTION !== 'play') {
  throw new Error('Production Android requires EXPO_PUBLIC_DISTRIBUTION=play.');
}
if (process.env.EXPO_PUBLIC_DISTRIBUTION === 'play') {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !/^https:\/\//.test(url) || !key) {
    throw new Error('Configure the existing live Supabase URL and public anon/publishable key in the EAS production environment.');
  }
}
