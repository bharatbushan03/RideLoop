const path = require('path');
const dotenv = require('dotenv');

// Load EXPO_PUBLIC_* vars from .env and inline them at build time.
// React Native CLI's Metro does not inline these automatically (unlike Expo's preset).
const envFile = path.resolve(__dirname, '.env');
const parsedEnv = dotenv.config({ path: envFile, quiet: true }).parsed ?? {};

function inlineExpoPublicEnv() {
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
    name: 'inline-expo-public-env',
    visitor: {
      MemberExpression(nodePath) {
        const node = nodePath.node;
        if (
          isProcessEnv(node.object) &&
          node.property.type === 'Identifier' &&
          node.property.name.startsWith('EXPO_PUBLIC_')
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
  presets: ['module:metro-react-native-babel-preset'],
  plugins: [
    inlineExpoPublicEnv,
    [
      'module-resolver',
      {
        root: ['./'],
        alias: {
          '@': './',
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
    ['@babel/plugin-transform-private-methods', { loose: true }],
    ['@babel/plugin-transform-private-property-in-object', { loose: true }],
    'react-native-reanimated/plugin',
  ],
};
