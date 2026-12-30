// EAS sets this flag for the production Android AAB only. Keep sideload/iOS/web unchanged.
const fs = require('node:fs');

module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_DISTRIBUTION !== 'play') return config;
  const blocked = 'android.permission.REQUEST_INSTALL_PACKAGES';
  const android = {
    ...config.android,
    permissions: (config.android?.permissions ?? []).filter(p => p !== blocked),
    blockedPermissions: [...new Set([...(config.android?.blockedPermissions ?? []), blocked])],
  };
  // EAS file-type environment variable. The local config phase need not have this file.
  if (process.env.GOOGLE_SERVICES_JSON && fs.existsSync(process.env.GOOGLE_SERVICES_JSON)) {
    android.googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  }
  return {
    ...config,
    android,
    plugins: (config.plugins ?? []).filter(p => (Array.isArray(p) ? p[0] : p) !== './plugins/with-apk-updates.js'),
  };
};
