import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(rootDir, '.env'), quiet: true });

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
    return existing;
  }

  const drive = ['R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z']
    .map((letter) => `${letter}:`)
    .find((candidate) => !fs.existsSync(`${candidate}\\`));

  if (!drive) {
    console.warn('No free drive letter is available; the Android build may hit Windows path limits.');
    return targetDir;
  }

  const mapped = spawnSync('subst', [drive, targetDir], { stdio: 'inherit' });
  if (mapped.status !== 0) {
    console.warn('Could not create a short drive mapping; continuing with the project path.');
    return targetDir;
  }

  return `${drive}\\`;
}

const [mode = 'debug', ...gradleArgs] = process.argv.slice(2);
if (!['debug', 'release'].includes(mode)) {
  console.error('Usage: node scripts/build-android.mjs <debug|release> [Gradle arguments]');
  process.exit(1);
}

const buildRoot = mapShortWindowsRoot(rootDir);
const wrapper = path.join(buildRoot, 'android', process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
if (!fs.existsSync(wrapper)) {
  console.error(`Gradle wrapper not found at ${wrapper}`);
  process.exit(1);
}

const env = {
  ...process.env,
  ORG_GRADLE_PROJECT_GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY ?? '',
};

const result = spawnSync(wrapper, [`:app:assemble${mode[0].toUpperCase()}${mode.slice(1)}`, ...gradleArgs], {
  cwd: path.dirname(wrapper),
  env,
  shell: process.platform === 'win32',
  stdio: 'inherit',
});

if (result.error) {
  console.error(`Failed to run the Android build: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
