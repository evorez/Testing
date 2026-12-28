const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  resolver: {
    // asmcrypto.js requires Node's 'crypto' behind a runtime guard
    // that never fires in Hermes; Metro resolves statically anyway,
    // so map it to an empty stub (see metro/empty.js). Without
    // this, :app:createBundleReleaseJsAndAssets fails the release
    // build while Jest (Node) stays green.
    extraNodeModules: {
      crypto: path.resolve(__dirname, 'metro', 'empty.js'),
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
