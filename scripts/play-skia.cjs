// Gradle worker limits do not constrain direct Ninja invocations.
const fs = require('node:fs');
const path = require('node:path');

if (process.env.EXPO_PUBLIC_DISTRIBUTION === 'play') {
  const file = path.resolve(__dirname, '../node_modules/@shopify/react-native-skia/android/CMakeLists.txt');
  const source = fs.readFileSync(file, 'utf8');
  const pool = [
    'set_property(GLOBAL APPEND PROPERTY JOB_POOLS vibecheck_skia=1)',
    'set(CMAKE_JOB_POOL_COMPILE vibecheck_skia)',
    'set(CMAKE_JOB_POOL_LINK vibecheck_skia)',
    '',
  ].join('\n');
  if (!source.startsWith(pool)) {
    if (!/add_library\s*\(/i.test(source)) throw new Error('Review changed Skia CMake layout');
    fs.writeFileSync(file, pool + source);
  }
  console.log('Skia Play build configured for one native compiler job');
}
