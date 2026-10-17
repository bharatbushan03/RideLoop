const { FlatCompat } = require('@eslint/eslintrc');
const eslintConfigPrettier = require('eslint-config-prettier');

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

module.exports = [
  {
    ignores: [
      'dist/*',
      'dist-web/*',
      'node_modules/*',
      '.expo/*',
      'android/*',
      'ios/*',
      'supabase/.temp/*',
      'supabase/functions/*',
      'scripts/*',
      'build/*',
      'api/*',
      'frontend/*',
    ],
  },
  ...compat.extends('@react-native/eslint-config'),
  eslintConfigPrettier,
  {
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-unused-vars': 'off',
      'react-hooks/exhaustive-deps': 'warn',
      'react/react-in-jsx-scope': 'off',
      'react/no-unstable-nested-components': ['warn', { allowAsProps: true }],
    },
  },
];
