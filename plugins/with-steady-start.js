// Android 14 switches its sampling memory checker (GWP-ASan) on for a random few app starts. It looks for bugs, it does not
// protect anyone. While it walks the stack of Hermes, the JavaScript engine, it runs off the end and the app dies at launch.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = function withSteadyStart(config) {
  return withAndroidManifest(config, (cfg) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults).$['android:gwpAsanMode'] = 'never';
    return cfg;
  });
};
