import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, mkdir, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importNativeSave, exportNativeSave } from '../src/native-save.js';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const explicitBinary = process.env.BOOKWORM_SMOKE_EXECUTABLE;
const executable = explicitBinary || require('electron');
const directory = await mkdtemp(path.join(tmpdir(), 'bookworm-desktop-smoke-'));
const reportPath = path.join(directory, 'report.json');
await copyFile(path.join(project, 'tests', 'fixtures', 'native-classic-v3.dat'), path.join(directory, 'native-classic-v3.dat'));
const completedSave = importNativeSave(await readFile(path.join(directory, 'native-classic-v3.dat'))).state;
completedSave.gameOver = true;
await writeFile(path.join(directory, 'native-completed-v3.dat'), exportNativeSave(completedSave));
const isWine = process.env.BOOKWORM_SMOKE_WINE === '1';
const nativeReportPath = isWine ? execFileSync('winepath', ['-w', reportPath], { encoding: 'utf8', timeout: 20000 }).trim() : reportPath;
const args = [...(explicitBinary ? [] : ['.']), ...(process.platform === 'linux' && !isWine ? ['--ozone-platform=x11'] : []), `--bookworm-smoke-report=${nativeReportPath}`];
const child = spawn(executable, args, { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '', spawnError;
child.once('error', (error) => { spawnError = error; });
child.stdout.on('data', (data) => { log = (log + data).slice(-65536); });
child.stderr.on('data', (data) => { log = (log + data).slice(-65536); });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let report;
try {
  const deadline = Date.now() + 125000;
  while (Date.now() < deadline) {
    if (spawnError) throw spawnError;
    try { report = JSON.parse(await readFile(reportPath, 'utf8')); break; } catch { /* Await the complete report. */ }
    if (child.exitCode !== null) throw new Error(`Desktop exited without a diagnostic report (${child.exitCode}).\n${log}`);
    await pause(250);
  }
  if (!report) throw new Error(`Desktop diagnostic timed out.\n${log}`);
  const artifactDirectory = process.env.BOOKWORM_SMOKE_OUTPUT || path.join(project, 'docs');
  await mkdir(artifactDirectory, { recursive: true });
  const label = process.env.BOOKWORM_SMOKE_LABEL || (isWine ? 'windows-wine' : report.platform);
  const destination = path.join(artifactDirectory, `desktop-smoke-${label}.json`);
  const screenshot = path.join(directory, 'report.png');
  if (report.screenshot) {
    const imageDestination = path.join(artifactDirectory, `desktop-smoke-${label}.png`);
    await copyFile(screenshot, imageDestination);
    report.screenshot = path.relative(project, imageDestination);
  }
  if (report.mobileScreenshot) {
    const mobileDestination = path.join(artifactDirectory, 'mobile-smoke.png');
    await copyFile(path.join(directory, 'report-mobile.png'), mobileDestination);
    report.mobileScreenshot = path.relative(project, mobileDestination);
  }
  for (const [property, sourceName, targetName] of [
    ['tutorialScreenshot', 'report-tutorial.png', 'tutorial-smoke.png'],
    ['mobileTutorialScreenshot', 'report-mobile-tutorial.png', 'mobile-tutorial-smoke.png'],
    ['scoresScreenshot', 'report-scores.png', 'scores-smoke.png'],
    ['actionScreenshot', 'report-action.png', 'action-smoke.png'],
  ]) {
    if (report[property]) {
      const destination = path.join(artifactDirectory, targetName);
      await copyFile(path.join(directory, sourceName), destination);
      report[property] = path.relative(project, destination);
    }
  }
  for (const [property, stem] of [['optionsScreenshot','options'], ['levelUpScreenshot','levelup'], ['gameOverScreenshot','gameover']]) {
    if (report.extended?.[property]) {
      const destination = path.join(artifactDirectory, `${stem}-smoke-${label}.png`);
      await copyFile(path.join(directory, `report-${stem}.png`), destination);
      report.extended[property] = path.relative(project, destination);
    }
  }
  report.testedExecutable = process.env.BOOKWORM_SMOKE_BINARY_PATH || executable;
  report.validation = isWine ? 'Windows binary executed in isolated Wine; native Windows was not tested' : 'Native Electron desktop';
  if (isWine && process.env.BOOKWORM_SMOKE_WINE_FLAGS) report.compatibilityFlags = process.env.BOOKWORM_SMOKE_WINE_FLAGS;
  await writeFile(destination, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== 'passed') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  console.error(`Diagnostic files: ${directory}`);
  process.exitCode = 1;
} finally {
  if (child.exitCode === null) {
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), pause(1500)]);
    if (child.exitCode === null) child.kill('SIGTERM');
  }
  child.stdout.destroy();
  child.stderr.destroy();
  child.unref();
  if (report?.status === 'passed') await rm(directory, { recursive: true, force: true }).catch(() => {});
}
