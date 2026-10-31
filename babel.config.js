const path = require('path');
const { execSync } = require('child_process');
const fs = require('fs');
const dotenv = require('dotenv');

function withoutSubst(dir) {
  const resolved = path.resolve(dir);
  if (process.platform === 'win32') {
    try {
      const listed = execSync('subst', { encoding: 'utf8' });
      const drive = resolved.slice(0, 2).toUpperCase();
      for (const line of listed.split(/\r?\n/)) {
        const match = line.match(/^([A-Z]:)\\?: => (.+)$/i);
        if (!match || match[1].toUpperCase() !== drive) continue;
        const suffix = resolved.slice(2).replace(/^[\\/]/, '');
        return path.join(match[2].trim(), suffix);
      }
    } catch {
      // subst is unavailable; keep the path Node already has.
    }
  }
  return fs.realpathSync(resolved);
}

const projectRoot = withoutSubst(__dirname);

// Load client vars from .env and inline them at build time.
// React Native CLI's Metro does not inline these automatically (unlike Expo's preset).
const envFile = path.resolve(__dirname, '.env');
const parsedEnv = dotenv.config({ path: envFile, quiet: true }).parsed ?? {};

function inlineClientEnv() {
  function isProcessEnv(node) {
    return (
      node?.type === 'MemberExpression' &&
      node.object.type === 'Identifier' &&
      node.object.name === 'process' &&
      node.property.type === 'Identifier' &&
      node.property.name === 'env'
    );
  }

  return {
    name: 'inline-client-env',
    visitor: {
      MemberExpression(nodePath) {
        const node = nodePath.node;
        if (
          isProcessEnv(node.object) &&
          node.property.type === 'Identifier' &&
          Object.prototype.hasOwnProperty.call(parsedEnv, node.property.name)
        ) {
          const value = parsedEnv[node.property.name];
          if (value !== undefined) {
            nodePath.replaceWithSourceString(JSON.stringify(value));
          }
        }
      },
    },
  };
}

module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    inlineClientEnv,
    [
      'module-resolver',
      {
        root: [path.join(projectRoot, 'src')],
        alias: {
          '@': path.join(projectRoot, 'src'),
        },
        extensions: [
          '.ios.ts',
          '.android.ts',
          '.ts',
          '.ios.tsx',
          '.android.tsx',
          '.tsx',
          '.jsx',
          '.js',
          '.json',
        ],
      },
    ],
    'react-native-worklets/plugin',
  ],
};
