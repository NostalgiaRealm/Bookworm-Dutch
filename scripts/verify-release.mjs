import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, writeFile, readdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const asar = require('@electron/asar');
const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(project);
const json = async name => JSON.parse(await readFile(name, 'utf8'));
const pkg = await json('package.json'), version = pkg.version;
const digest = async filename => {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filename)) hash.update(chunk);
  return hash.digest('hex');
};
const sourceFiles = async directory => {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(name)); else files.push(name);
  }
  return files;
};
const linuxAsar = 'release/linux-unpacked/resources/app.asar';
const windowsAsar = 'release/win-unpacked/resources/app.asar';
const asarSha256 = await digest(linuxAsar);
assert.equal(await digest(windowsAsar), asarSha256, 'Linux and Windows ASAR differ');
const files = [...await sourceFiles('dist'), ...await sourceFiles('electron')];
for (const file of files) assert.ok(asar.extractFile(linuxAsar, file).equals(await readFile(file)), `Bundled source differs: ${file}`);
const packedPackage = JSON.parse(asar.extractFile(linuxAsar, 'package.json').toString());
assert.equal(packedPackage.version, version);
assert.equal(packedPackage.main, pkg.main);
const appImage = `release/Bookworm-Dutch-${version}-linux-x86_64.AppImage`;
const extraction = await mkdtemp(path.join(tmpdir(), 'bookworm-appimage-integrity-'));
try {
  execFileSync(path.resolve(appImage), ['--appimage-extract', 'resources/app.asar'], { cwd: extraction, stdio: 'pipe', timeout: 60000 });
  assert.equal(await digest(path.join(extraction, 'squashfs-root/resources/app.asar')), asarSha256);
} finally { await rm(extraction, { recursive: true, force: true }); }
const archiveChecks = JSON.parse(execFileSync('python3', ['-c', String.raw`
import hashlib,json,pathlib,sys,tarfile,zipfile
root=pathlib.Path.cwd();v=sys.argv[1];out={}
def sha(data):return hashlib.sha256(data).digest()
def expected(base):return {p.relative_to(base).as_posix() for p in base.rglob('*') if p.is_file()}
for filename,target in [(f'Bookworm-Dutch-{v}-web.zip','dist'),(f'Bookworm-Dutch-{v}-win-x64.zip','release/win-unpacked')]:
 base=root/target
 with zipfile.ZipFile(root/'release'/filename) as z:
  assert z.testzip() is None,filename+' CRC'
  names={n.filename for n in z.infolist() if not n.is_dir()}
  assert names==expected(base),(filename,'member set mismatch')
  for name in names:assert sha(z.read(name))==sha((base/name).read_bytes()),name
  out['release/'+filename]={'status':'passed','fileCount':len(names),'allFilesMatch':target,'crcChecked':True}
filename=f'Bookworm-Dutch-{v}-linux-x64.tar.gz';prefix=f'Bookworm-Dutch-{v}-linux-x64/';base=root/'release/linux-unpacked'
with tarfile.open(root/'release'/filename,'r:gz') as t:
 names=set()
 for m in t.getmembers():
  if not m.isfile():continue
  assert m.name.startswith(prefix),m.name
  name=m.name[len(prefix):];names.add(name)
  assert sha(t.extractfile(m).read())==sha((base/name).read_bytes()),name
  if name=='bookworm-dutch':assert m.mode&0o111
 assert names==expected(base),'Linux tar member set mismatch'
 out['release/'+filename]={'status':'passed','fileCount':len(names),'allFilesMatch':'release/linux-unpacked','executablePermission':True}
print(json.dumps(out))
`, version], { encoding: 'utf8', timeout: 120000 }));
archiveChecks[appImage] = { status: 'passed', validation: 'Direct sandboxed AppImage launch and comprehensive gameplay diagnostic', embeddedAsarMatches: true };
const unitOutput = execFileSync(process.execPath, ['--test', '--test-reporter=tap'], { encoding: 'utf8', timeout: 60000 });
await writeFile('docs/unit-test-output.tap', unitOutput);
const unitTests = Number(unitOutput.match(/^# tests (\d+)$/m)?.[1]);
assert.ok(unitTests > 0 && /^# fail 0$/m.test(unitOutput));
const script = (await readFile('dist/index.html', 'utf8')).match(/src="([^\"]+\.js)"/)[1];
const desktop = {};
for (const label of ['linux-packaged', 'linux-appimage', 'windows-wine11.15']) {
  const reportPath = `docs/desktop-smoke-${label}.json`, r = await json(reportPath);
  assert.equal(r.status, 'passed', reportPath);
  assert.equal(r.appVersion, version, reportPath + ' version');
  assert.ok(r.scriptSources.some(s => s.endsWith(script.replace(/^\.\//, ''))), reportPath + ' source bundle');
  assert.ok(r.extended.completedNativeSave.rejected && r.extended.completedNativeSave.libraryUnchanged);
  desktop[label] = { report: reportPath, status: r.status, createdAtUtc: r.createdAtUtc, appVersion: r.appVersion, testedExecutable: r.testedExecutable, validation: r.validation, fullscreenOnStart: r.fullscreenOnStart, actionFire: r.actionFire, extended: r.extended };
}
const browsers = {};
for (const label of ['android', 'webkit']) {
  const reportPath = `docs/${label}-validation.json`, r = await json(reportPath);
  assert.equal(r.status, 'passed', reportPath);
  assert.ok(r.scriptSources.some(s => s.endsWith(script.replace(/^\.\//, ''))), reportPath + ' source bundle');
  browsers[label] = { report: reportPath, status: r.status, createdAtUtc: r.createdAtUtc, platform: r.platform, engine: r.browser?.product || r.engineVersion, scriptSources: r.scriptSources, portrait: r.portrait || r.layout, landscape: r.landscape, keyboard: r.keyboard };
}
const artifacts = [];
for (const filename of Object.keys(archiveChecks).sort()) artifacts.push({ path: filename, sizeBytes: (await stat(filename)).size, sha256: await digest(filename), integrity: archiveChecks[filename] });
await writeFile('release/SHA256SUMS', artifacts.map(a => `${a.sha256}  ${path.basename(a.path)}`).join('\n') + '\n');
execFileSync('sha256sum', ['--check', 'SHA256SUMS'], { cwd: path.resolve('release'), timeout: 30000 });
const report = {
  generatedAtUtc: new Date().toISOString(), version, buildCommand: 'npm run dist:all',
  tools: { node: process.versions.node, vite: pkg.devDependencies.vite, electron: pkg.devDependencies.electron, electronBuilder: pkg.devDependencies['electron-builder'], appImageToolset: pkg.build.toolsets.appimage },
  unitTests: { status: 'passed', count: unitTests, failed: 0, report: 'docs/unit-test-output.tap' },
  sourceConsistency: { status: 'passed', bundledSourceFiles: files.length + 1, productionScript: script, linuxAndWindowsAsarIdentical: true, appImageAsarIdentical: true, asarSha256 },
  artifacts, desktopDiagnostics: desktop, browserDiagnostics: browsers,
  windowsRuntime: { nativeWindowsValidated: false, wineValidated: true, details: 'docs/windows-validation.md' },
  physicalMobileHardwareValidated: false, checksums: 'release/SHA256SUMS', previousReleaseEvidence: 'docs/validation-1.0.0/'
};
await writeFile('docs/build-verification.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ version, unitTests, artifacts, sourceConsistency: report.sourceConsistency }, null, 2));
