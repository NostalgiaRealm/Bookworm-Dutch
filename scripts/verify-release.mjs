// This verifies package bytes. Runtime checks are separate and use fresh profiles.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const asar = createRequire(import.meta.url)('@electron/asar');
process.chdir(path.join(import.meta.dirname, '..'));
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const version = pkg.version;
const output = 'release/validation-' + version;
await mkdir(output, { recursive: true });

async function digest(filename) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filename)) hash.update(chunk);
  return hash.digest('hex');
}

async function sources(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sources(name));
    else files.push(name);
  }
  return files;
}

const files = [...await sources('dist'), ...await sources('electron')];
const archives = ['linux-unpacked/resources/', 'win-unpacked/resources/',
  'mac/Bookworm Dutch.app/Contents/Resources/', 'mac-arm64/Bookworm Dutch.app/Contents/Resources/'];
const asarSha256 = await digest('release/linux-unpacked/resources/app.asar');
for (const dir of archives) {
  const file = 'release/' + dir + 'app.asar';
  assert.equal(await digest(file), asarSha256, file + ' differs from Linux');
}
const linuxAsar = 'release/linux-unpacked/resources/app.asar';
for (const file of files) {
  assert.ok(asar.extractFile(linuxAsar, file).equals(await readFile(file)), 'Packed source mismatch ' + file);
}
const metadata = JSON.parse(asar.extractFile(linuxAsar, 'package.json'));
assert.equal(metadata.version, version);
assert.equal(metadata.main, pkg.main);

const image = 'Bookworm-Dutch-' + version + '-linux-x86_64.AppImage';
const tmp = await mkdtemp(path.join(tmpdir(), 'bookworm-integrity-'));
try {
  execFileSync(path.resolve('release', image), ['--appimage-extract', 'resources/app.asar'],
    { cwd: tmp, stdio: 'pipe', timeout: 60000 });
  assert.equal(await digest(path.join(tmp, 'squashfs-root/resources/app.asar')), asarSha256);
} finally {
  await rm(tmp, { recursive: true, force: true });
}

const checks = JSON.parse(execFileSync(process.env.BOOKWORM_PYTHON || 'python3',
  ['scripts/verify-archives.py'], { encoding: 'utf8', timeout: 120000 }));
checks[image] = { embeddedAsarMatches: true };
const artifacts = [];
for (const name of Object.keys(checks).sort()) {
  const filename = path.join('release', name);
  artifacts.push({ name, bytes: (await stat(filename)).size, sha256: await digest(filename), checks: checks[name] });
}
const tests = execFileSync(process.execPath, ['--test', '--test-reporter=tap'], { encoding: 'utf8', timeout: 60000 });
await writeFile(output + '/unit-tests.tap', tests);
const count = Number(tests.match(/^# tests (\d+)$/m)?.[1]);
assert.ok(count > 0 && /^# fail 0$/m.test(tests));

const report = { version, timestamp: new Date().toISOString(), unitTests: count, identicalDesktopAsar: asarSha256,
  bundledFilesChecked: files.length + 1, tools: { node: process.version, ...pkg.devDependencies }, artifacts };
const manifest = artifacts.map(a => a.sha256 + '  ' + a.name).join('\n') + '\n';
for (const name of ['SHA256SUMS', 'SHA256SUMS.txt']) {
  await writeFile('release/' + name, manifest);
}
execFileSync('sha256sum', ['--check', 'SHA256SUMS'], { cwd: 'release', timeout: 30000 });
await writeFile(output + '/archives.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
