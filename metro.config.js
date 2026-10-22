const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const exclusionList = require('metro-config/private/defaults/exclusionList').default;
const path = require('path');

// #region agent log
fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a3a829'},body:JSON.stringify({sessionId:'a3a829',runId:'pre-fix',hypothesisId:'E',location:'metro.config.js:load',message:'metro env color flags',data:{FORCE_COLOR:process.env.FORCE_COLOR??null,NO_COLOR:process.env.NO_COLOR??null},timestamp:Date.now()})}).catch(()=>{});
// #endregion
if (process.env.NO_COLOR != null && process.env.FORCE_COLOR != null) {
  delete process.env.NO_COLOR;
}

function debugNobleResolve(message, data, hypothesisId) {
  // #region agent log
  fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a3a829'},body:JSON.stringify({sessionId:'a3a829',runId:'pre-fix',hypothesisId,location:'metro.config.js:resolveRequest',message,data,timestamp:Date.now()})}).catch(()=>{});
  // #endregion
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
      const noble = typeof moduleName === 'string' && moduleName.includes('@noble/hashes');
      if (noble) {
        debugNobleResolve('noble import request', {
          moduleName,
          platform: platform ?? null,
          origin: context.originModulePath ? path.basename(context.originModulePath) : null,
          conditions: context.unstable_conditionNames ?? null,
          packageExports: context.unstable_enablePackageExports ?? null,
        }, 'A');
      }
      if (moduleName === '@noble/hashes/crypto' || moduleName === '@noble/hashes/crypto.js') {
        const filePath = path.join(__dirname, 'node_modules', '@noble', 'hashes', 'crypto.js');
        debugNobleResolve('noble crypto short-circuit', { moduleName, file: 'crypto.js' }, 'A');
        return { type: 'sourceFile', filePath };
      }
      const resolved = context.resolveRequest(context, moduleName, platform);
      if (noble) {
        debugNobleResolve('noble import result', {
          moduleName,
          type: resolved && resolved.type ? resolved.type : null,
          file: resolved && resolved.filePath ? path.basename(resolved.filePath) : null,
        }, 'D');
      }
      return resolved;
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
