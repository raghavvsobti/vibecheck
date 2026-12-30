const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
const sideloadUpdater = path.resolve(__dirname, 'src/lib/appUpdate.ts');
const playUpdater = path.resolve(__dirname, 'src/lib/appUpdate.play.ts');

// Do not include the sideload installer/downloader in the Play Android JS bundle.
if (process.env.EXPO_PUBLIC_DISTRIBUTION === 'play') {
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (platform === 'android' && moduleName === '@/lib/appUpdate') {
      return { type: 'sourceFile', filePath: playUpdater };
    }
    const result = context.resolveRequest(context, moduleName, platform);
    if (platform === 'android' && result.type === 'sourceFile' && path.normalize(result.filePath) === sideloadUpdater) {
      return { type: 'sourceFile', filePath: playUpdater };
    }
    return result;
  };
}

module.exports = config;
