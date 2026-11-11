import { spawn, spawnSync } from 'node:child_process';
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
  ANDROID_HOME: androidSdk,
  ANDROID_SDK_ROOT: androidSdk,
  PATH: prependPath(process.env.PATH, platformTools, emulator),
};

function existingSubstDrive(targetDir) {
  const listed = spawnSync('subst', [], { encoding: 'utf8' });
  const wanted = path.resolve(targetDir).toLowerCase();
  for (const line of (listed.stdout ?? '').split(/\r?\n/)) {
    const match = line.match(/^([A-Z]:)\\?: => (.+)$/i);
    if (match && path.resolve(match[2].trim()).toLowerCase() === wanted) {
      return `${match[1].toUpperCase()}\\`;
    }
  }
  return null;
}

function mapShortWindowsRoot(targetDir) {
  if (process.platform !== 'win32') {
    return targetDir;
  }

  const existing = existingSubstDrive(targetDir);
  if (existing) {
    console.log(
      `Using ${existing[0]}: for the Android build so native paths stay under the Windows limit.`,
    );
    return existing;
  }

  const drive = ['R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z']
    .map((letter) => `${letter}:`)
    .find((candidate) => !fs.existsSync(`${candidate}\\`));

  if (!drive) {
    return targetDir;
  }

  const mapped = spawnSync('subst', [drive, targetDir], { stdio: 'inherit' });
  if (mapped.status !== 0) {
    return targetDir;
  }

  console.log(`Using ${drive} for the Android build so native paths stay under the Windows limit.`);
  return `${drive}\\`;
}

function selectedMode(userArgs) {
  const modeFlag = userArgs.find((arg) => arg.startsWith('--mode='));
  const modeIndex = userArgs.indexOf('--mode');
  return modeFlag
    ? modeFlag.slice('--mode='.length)
    : modeIndex >= 0
      ? userArgs[modeIndex + 1]
      : 'debug';
}

function withMetroDev(userArgs) {
  if (selectedMode(userArgs) !== 'debug') {
    return userArgs;
  }

  const inlineIndex = userArgs.findIndex((arg) => arg.startsWith('--extra-params='));
  if (inlineIndex >= 0) {
    if (userArgs[inlineIndex].includes('metroDev')) {
      return userArgs;
    }
    const next = [...userArgs];
    next[inlineIndex] = `${userArgs[inlineIndex]} -PmetroDev=true`;
    return next;
  }

  const flagIndex = userArgs.indexOf('--extra-params');
  if (flagIndex >= 0 && userArgs[flagIndex + 1]) {
    if (userArgs[flagIndex + 1].includes('metroDev')) {
      return userArgs;
    }
    const next = [...userArgs];
    next[flagIndex + 1] = `${userArgs[flagIndex + 1]} -PmetroDev=true`;
    return next;
  }

  return [...userArgs, '--extra-params=-PmetroDev=true'];
}

function clearEmbeddedDebugBundle() {
  const buildDir = path.join(rootDir, 'android', 'app', 'build');
  for (const relative of [
    path.join('generated', 'assets', 'react', 'debug'),
    path.join('generated', 'res', 'react', 'debug'),
    path.join('intermediates', 'assets', 'debug'),
  ]) {
    fs.rmSync(path.join(buildDir, relative), { recursive: true, force: true });
  }
}

function withActiveArchOnly(userArgs) {
  if (userArgs.includes('--active-arch-only')) {
    return userArgs;
  }
  if (userArgs.some((arg) => arg.includes('reactNativeArchitectures'))) {
    return userArgs;
  }

  if (selectedMode(userArgs) !== 'debug') {
    return userArgs;
  }

  return [...userArgs, '--active-arch-only'];
}

const APPLICATION_ID = 'com.greencommute.pilot';

function normalizeFingerprint(value) {
  return value.replace(/[^0-9a-f]/gi, '').toLowerCase();
}

function resolveKeytool() {
  const javaHome = process.env.JAVA_HOME;
  if (javaHome) {
    const candidate = path.join(
      javaHome,
      'bin',
      process.platform === 'win32' ? 'keytool.exe' : 'keytool',
    );
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return process.platform === 'win32' ? 'keytool.exe' : 'keytool';
}

function debugCertificateSha256() {
  const keystore = path.join(rootDir, 'android', 'app', 'debug.keystore');
  if (!fs.existsSync(keystore)) {
    return null;
  }

  const result = spawnSync(
    resolveKeytool(),
    ['-list', '-v', '-keystore', keystore, '-storepass', 'android', '-alias', 'androiddebugkey'],
    { encoding: 'utf8' },
  );
  const match = `${result.stdout ?? ''}`.match(/SHA-?256:\s*([0-9A-Fa-f:]+)/i);
  return match ? normalizeFingerprint(match[1]) : null;
}

function connectedDeviceSerials() {
  const result = spawnSync(adbPath, ['devices'], { encoding: 'utf8' });
  return `${result.stdout ?? ''}`
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => /\sdevice$/.test(line))
    .map((line) => line.split(/\s+/)[0])
    .filter(Boolean);
}

function localApiPort() {
  const configuredUrl = process.env.API_URL?.trim();
  if (!configuredUrl) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(configuredUrl);
  } catch {
    return null;
  }

  if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname)) {
    return null;
  }

  const port = Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80));
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
}

function forwardLocalApiPort() {
  const port = localApiPort();
  if (!port || port === 80 || port === 443) {
    return;
  }

  for (const serial of connectedDeviceSerials()) {
    const result = spawnSync(adbPath, ['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`], {
      encoding: 'utf8',
    });
    if (result.status === 0) {
      console.log(`Forwarded device localhost:${port} to the computer for ${serial}.`);
    } else {
      console.warn(`Could not forward device localhost:${port} for ${serial}.`);
    }
  }
}

function installedCertificateSha256(serial) {
  const result = spawnSync(adbPath, ['-s', serial, 'shell', 'dumpsys', 'package', APPLICATION_ID], {
    encoding: 'utf8',
  });
  const text = result.stdout ?? '';
  if (!text.includes(APPLICATION_ID)) {
    return null;
  }

  const match = text.match(/SHA-?256 digest:\s*([0-9A-Fa-f:]+)/i);
  return match ? normalizeFingerprint(match[1]) : null;
}

function uninstallMismatchedDebugInstalls(userArgs) {
  if (selectedMode(userArgs) !== 'debug') {
    return;
  }

  const localSha = debugCertificateSha256();
  if (!localSha) {
    return;
  }

  for (const serial of connectedDeviceSerials()) {
    const installedSha = installedCertificateSha256(serial);
    if (!installedSha || installedSha === localSha) {
      continue;
    }

    console.log(
      `Uninstalling ${APPLICATION_ID} from ${serial} because it was signed with a different certificate.`,
    );
    spawnSync(adbPath, ['-s', serial, 'uninstall', APPLICATION_ID], { stdio: 'inherit' });
  }
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function sameProjectRoot(header, directory) {
  if (!header) {
    return false;
  }

  const normalize = (value) =>
    path
      .resolve(value)
      .replace(/[\\/]+$/g, '')
      .toLowerCase();
  return normalize(header) === normalize(directory);
}

function metroPort(userArgs) {
  const inline = userArgs.find((arg) => arg.startsWith('--port='));
  if (inline) {
    return Number(inline.slice('--port='.length));
  }

  const index = userArgs.indexOf('--port');
  if (index >= 0 && userArgs[index + 1]) {
    return Number(userArgs[index + 1]);
  }

  return Number(process.env.RCT_METRO_PORT) || 8081;
}

async function readPackager(port) {
  const response = await fetch(`http://127.0.0.1:${port}/status`);
  return {
    running: (await response.text()) === 'packager-status:running',
    root: response.headers.get('x-react-native-project-root'),
  };
}

function listeningPids(port) {
  const result = spawnSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' });
  const pids = new Set();

  for (const line of (result.stdout ?? '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.includes('LISTENING') || !trimmed.includes(`:${port}`)) {
      continue;
    }

    const pid = trimmed.split(/\s+/).at(-1);
    if (pid && /^\d+$/.test(pid) && pid !== '0') {
      pids.add(Number(pid));
    }
  }

  return [...pids];
}

function stopListeners(port) {
  for (const pid of listeningPids(port)) {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
  }
}

function startPackagerWindow(directory, port) {
  const cli = path.join(directory, 'node_modules', 'react-native', 'cli.js');
  const child = spawn(process.execPath, [cli, 'start', '--port', String(port)], {
    cwd: directory,
    env,
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  child.unref();
}

async function ensurePackager(directory, port) {
  let status = null;
  try {
    status = await readPackager(port);
  } catch {
    status = null;
  }

  if (status?.running && sameProjectRoot(status.root, directory)) {
    console.log(`Metro is already running for this project on port ${port}.`);
    return;
  }

  if (status?.running) {
    console.log('Restarting Metro from the project directory so bundle paths stay consistent.');
    stopListeners(port);
    sleepSync(500);
  } else if (listeningPids(port).length > 0) {
    console.error(`Port ${port} is already in use by another process.`);
    process.exit(1);
  }

  console.log(
    'Starting Metro from the project directory. The native build still uses the short drive.',
  );
  startPackagerWindow(directory, port);

  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    try {
      const current = await readPackager(port);
      if (current.running && sameProjectRoot(current.root, directory)) {
        return;
      }
    } catch {
      // Metro is still booting.
    }
    sleepSync(500);
  }

  console.error('Metro did not become ready. Start it with npm start and run this command again.');
  process.exit(1);
}

const args = withMetroDev(withActiveArchOnly(process.argv.slice(2)));
uninstallMismatchedDebugInstalls(args);
forwardLocalApiPort();
const buildRoot = mapShortWindowsRoot(rootDir);
const port = metroPort(args);

if (!args.includes('--no-packager')) {
  await ensurePackager(rootDir, port);
}

// Gradle runs from the subst drive. Node would resolve Metro's worker files
// from that drive's real target and then fail to hash them, so the packager
// is started above from the real project path and this CLI skips it.
const reactNativeCli = path.join(buildRoot, 'node_modules', 'react-native', 'cli.js');

if (!fs.existsSync(reactNativeCli)) {
  console.error(`React Native CLI not found at ${reactNativeCli}`);
  console.error('Run npm install and try again.');
  process.exit(1);
}

if (selectedMode(args) === 'debug') {
  clearEmbeddedDebugBundle();
}

const gradleArgs = args.includes('--no-packager') ? args : ['--no-packager', ...args];
const result = spawnSync(process.execPath, [reactNativeCli, 'run-android', ...gradleArgs], {
  cwd: buildRoot,
  env,
  stdio: 'inherit',
});

if (result.error) {
  console.error(`Failed to run React Native CLI: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
