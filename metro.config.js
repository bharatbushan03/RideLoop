const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const exclusionList = require('metro-config/private/defaults/exclusionList').default;
const path = require('path');

if (process.env.NO_COLOR != null && process.env.FORCE_COLOR != null) {
  delete process.env.NO_COLOR;
}

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = {
  resolver: {
    // The repo also contains the Vite app and API. Indexing their
    // dependencies and Android build output keeps the first bundle at 0%.
    blockList: exclusionList([
      /frontend\/node_modules\/.*/,
      /frontend\/dist\/.*/,
      /api\/node_modules\/.*/,
      /android\/app\/build\/.*/,
      /android\/app\/\.cxx\/.*/,
      /android\/\.gradle\/.*/,
      /android\/build\/.*/,
    ]),
    extraNodeModules: {
      '@': path.resolve(__dirname, './src'),
    },
    resolveRequest(context, moduleName, platform) {
      if (moduleName === '@noble/hashes/crypto' || moduleName === '@noble/hashes/crypto.js') {
        const filePath = path.join(__dirname, 'node_modules', '@noble', 'hashes', 'crypto.js');
        return { type: 'sourceFile', filePath };
      }
      return context.resolveRequest(context, moduleName, platform);
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
