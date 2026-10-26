#!/usr/bin/env node
/**
 * Check Expo Go compatibility for this project.
 * Run: npm run expo:compat
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const expoPkg = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'node_modules/expo/package.json'), 'utf8'),
);

const sdkMajor = Number(expoPkg.version.split('.')[0]);
const playStoreMaxSdk = 56;

console.log('\nGreenCommute Expo Go compatibility\n');
console.log(`Project SDK: ${sdkMajor} (expo ${expoPkg.version})`);
console.log(`React Native: ${pkg.dependencies['react-native']}`);
console.log(`New Architecture: ${appJson.expo.newArchEnabled ?? false}`);

if (sdkMajor > playStoreMaxSdk) {
  console.log(
    `\nPlay Store Expo Go supports up to SDK ${playStoreMaxSdk}. This project needs SDK ${sdkMajor} Expo Go.`,
  );
  console.log('\nFix options:');
  console.log('  • Web: npm run web');
  console.log('  • Android: install SDK 57 Expo Go from https://expo.dev/go');
  console.log('  • Or: npm run expo-go:android (download APK)');
  console.log('  • Emulator: npm run android\n');
} else {
  console.log('\nCompatible with Play Store Expo Go.\n');
}
