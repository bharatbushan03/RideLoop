#!/usr/bin/env node
/**
 * Diagnose Expo Go SDK mismatch and log evidence for debug session.
 * Run: node scripts/debug-expo-compat.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LOG_PATH = path.join(ROOT, '.cursor/debug-9fe6ac.log');
const ENDPOINT = 'http://127.0.0.1:7455/ingest/fe909f35-7ec4-443e-af2a-24171f7fb459';
const SESSION = '9fe6ac';

function log(hypothesisId, message, data, runId = 'pre-fix') {
  const entry = {
    sessionId: SESSION,
    runId,
    hypothesisId,
    location: 'scripts/debug-expo-compat.mjs',
    message,
    data,
    timestamp: Date.now(),
  };
  fs.appendFileSync(LOG_PATH, `${JSON.stringify(entry)}\n`);
  fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': SESSION },
    body: JSON.stringify(entry),
  }).catch(() => {});
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const expoPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/expo/package.json'), 'utf8'));

const sdkMajor = expoPkg.version.split('.')[0];
const facts = {
  installedExpo: expoPkg.version,
  packageExpoRange: pkg.dependencies.expo,
  sdkMajor: Number(sdkMajor),
  reactNative: pkg.dependencies['react-native'],
  newArchEnabled: appJson.expo.newArchEnabled ?? null,
  expoGoPlayStoreMaxSdk: 56,
  sdk57RequiresSideLoad: true,
};

// H1: Project SDK 57 exceeds Play Store Expo Go (SDK ≤56)
log('H1', 'Project SDK vs Play Store Expo Go ceiling', {
  projectSdk: facts.sdkMajor,
  playStoreTypicalMaxSdk: facts.expoGoPlayStoreMaxSdk,
  mismatchLikely: facts.sdkMajor >= 55,
  confirmedByTerminalError: 'Project is incompatible with this version of Expo Go',
});

// H2: newArchEnabled may require newer native runtime
log('H2', 'New Architecture flag', {
  newArchEnabled: facts.newArchEnabled,
  note: 'SDK 57 defaults to New Arch; store Expo Go may be older build',
});

// H3: React Native 0.86 bundled only in SDK 57 Expo Go
log('H3', 'React Native version pairing', {
  reactNative: facts.reactNative,
  requiresExpoGoBuiltForSdk57: facts.sdkMajor === 57,
});

// H4: Stale sdkVersion field (none expected in modern projects)
log('H4', 'Legacy sdkVersion in app config', {
  hasSdkVersionField: Boolean(appJson.expo.sdkVersion),
  sdkVersionValue: appJson.expo.sdkVersion ?? null,
});

// H5: Resolution path — sideload SDK-matched Expo Go or use web/dev build
log('H5', 'Recommended resolution paths', {
  web: 'npm run web',
  androidSideload: 'https://expo.dev/go → SDK 57 → Android → Install APK',
  expoGoCli: 'npx expo-go download android 57',
  devBuild: 'npx expo run:android (requires Android SDK)',
  downgradeNotRecommended: 'Downgrading from SDK 57 would break current deps',
});

console.log('\nRideLoop Expo Go compatibility diagnosis\n');
console.log(`Project SDK: ${facts.sdkMajor} (expo ${facts.installedExpo})`);
console.log(`React Native: ${facts.reactNative}`);
console.log('\nDiagnosis: SDK 57 projects cannot run in Play Store Expo Go (SDK ≤56).');
console.log('Install SDK 57 Expo Go from https://expo.dev/go or use npm run web.\n');
console.log(`Debug logs written to ${LOG_PATH}\n`);
