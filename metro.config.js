const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const exclusionList = require('metro-config/private/defaults/exclusionList').default;
const { execSync } = require('child_process');
const path = require('path');

// Gradle bundles from a subst drive such as R:. Node's realpath keeps that
// drive letter, but Metro's own files resolve to the real folder, so the
// bundle hash misses. Follow subst back to the real folder.
let substTargets;

function substMap() {
  if (substTargets) return substTargets;
  substTargets = new Map();
  if (process.platform !== 'win32') return substTargets;
  try {
    const listed = execSync('subst', { encoding: 'utf8' });
    for (const line of listed.split(/\r?\n/)) {
      const match = line.match(/^([A-Z]:)\\?: => (.+)$/i);
      if (match) substTargets.set(match[1].toUpperCase(), match[2].trim());
    }
  } catch {
    // subst is unavailable; keep the path Node already has.
  }
  return substTargets;
}

function withoutSubst(dir) {
  const resolved = path.resolve(dir);
  const target = substMap().get(resolved.slice(0, 2).toUpperCase());
  if (!target) return resolved;
  const suffix = resolved.slice(2).replace(/^[\\/]/, '');
  return path.join(target, suffix);
}

const projectRoot = withoutSubst(__dirname);

if (process.env.NO_COLOR != null && process.env.FORCE_COLOR != null) {
  delete process.env.NO_COLOR;
}

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = mergeConfig(getDefaultConfig(projectRoot), {
  resolver: {
    // The repo also contains the Vite app and API. Indexing their
    // dependencies and Android build output keeps the first bundle at 0%.
    blockList: exclusionList([
      /frontend[/\\]node_modules[/\\].*/,
      /frontend[/\\]dist[/\\].*/,
      /api[/\\]node_modules[/\\].*/,
      /android[/\\]app[/\\]build[/\\].*/,
      /android[/\\]app[/\\]\.cxx[/\\].*/,
      /android[/\\]\.gradle[/\\].*/,
      /android[/\\]build[/\\].*/,
    ]),
    extraNodeModules: {
      '@': path.join(projectRoot, 'src'),
    },
    resolveRequest(context, moduleName, platform) {
      const origin = context.originModulePath ? withoutSubst(context.originModulePath) : context.originModulePath;
      const nextContext = origin === context.originModulePath ? context : { ...context, originModulePath: origin };
      if (moduleName === '@noble/hashes/crypto' || moduleName === '@noble/hashes/crypto.js') {
        const filePath = path.join(projectRoot, 'node_modules', '@noble', 'hashes', 'crypto.js');
        return { type: 'sourceFile', filePath };
      }
      const resolved = nextContext.resolveRequest(nextContext, moduleName, platform);
      if (resolved?.type === 'sourceFile' && typeof resolved.filePath === 'string') {
        return { ...resolved, filePath: withoutSubst(resolved.filePath) };
      }
      return resolved;
    },
  },
});

for (const key of ['asyncRequireModulePath', 'babelTransformerPath']) {
  const value = config.transformer?.[key];
  if (typeof value === 'string') config.transformer[key] = withoutSubst(value);
}

const polyfills = config.serializer.getPolyfills;
config.serializer.getPolyfills = (options) => polyfills(options).map(withoutSubst);
const beforeMain = config.serializer.getModulesRunBeforeMainModule;
config.serializer.getModulesRunBeforeMainModule = (...args) =>
  beforeMain(...args).map((file) => (typeof file === 'string' ? withoutSubst(file) : file));

module.exports = config;
