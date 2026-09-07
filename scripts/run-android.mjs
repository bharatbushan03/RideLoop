import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(rootDir, '.env') });

function readSdkDirFromLocalProperties() {
  const localPropertiesPath = path.join(rootDir, 'android', 'local.properties');
  if (!fs.existsSync(localPropertiesPath)) {
    return null;
  }

  const match = fs.readFileSync(localPropertiesPath, 'utf8').match(/^\s*sdk\.dir=(.+)\s*$/m);

  if (!match) {
    return null;
  }

  return match[1].replace(/\\\\/g, '\\');
}

function resolveAndroidSdk() {
  if (process.env.ANDROID_HOME) {
    return process.env.ANDROID_HOME;
  }
  if (process.env.ANDROID_SDK_ROOT) {
    return process.env.ANDROID_SDK_ROOT;
  }

  const fromLocalProperties = readSdkDirFromLocalProperties();
  if (fromLocalProperties && fs.existsSync(fromLocalProperties)) {
    return fromLocalProperties;
  }

  const defaultWindowsSdk = path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk');
  if (defaultWindowsSdk && fs.existsSync(defaultWindowsSdk)) {
    return defaultWindowsSdk;
  }

  return null;
}

function prependPath(existingPath, ...segments) {
  const parts = segments.filter(Boolean);
  if (parts.length === 0) {
    return existingPath;
  }
  const prefix = parts.join(path.delimiter);
  return existingPath ? `${prefix}${path.delimiter}${existingPath}` : prefix;
}

const androidSdk = resolveAndroidSdk();
if (!androidSdk) {
  console.error(
    'Android SDK not found. Set ANDROID_HOME or create android/local.properties with sdk.dir=...',
  );
  process.exit(1);
}

const platformTools = path.join(androidSdk, 'platform-tools');
const emulator = path.join(androidSdk, 'emulator');
const adbPath = path.join(platformTools, process.platform === 'win32' ? 'adb.exe' : 'adb');

if (!fs.existsSync(adbPath)) {
  console.error(`adb not found at ${adbPath}`);
  console.error('Install Android SDK Platform-Tools in Android Studio (SDK Manager).');
  process.exit(1);
}

const env = {
  ...process.env,
  ORG_GRADLE_PROJECT_GOOGLE_MAPS_API_KEY:
    process.env.GOOGLE_MAPS_API_KEY ?? process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '',
  ANDROID_HOME: androidSdk,
  ANDROID_SDK_ROOT: androidSdk,
  PATH: prependPath(process.env.PATH, platformTools, emulator),
};

const args = process.argv.slice(2);
const reactNativeCli = path.join(rootDir, 'node_modules', 'react-native', 'cli.js');

if (!fs.existsSync(reactNativeCli)) {
  console.error(`React Native CLI not found at ${reactNativeCli}`);
  console.error('Run npm install and try again.');
  process.exit(1);
}

const result = spawnSync(process.execPath, [reactNativeCli, 'run-android', ...args], {
  cwd: rootDir,
  env,
  stdio: 'inherit',
});

if (result.error) {
  console.error(`Failed to run React Native CLI: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
