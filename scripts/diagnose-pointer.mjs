import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { BookwormEngine, LETTER_VALUES } from '../src/engine.js';

// Source-only integration: Vite serves src/, never dist/ or release/.
// Optional BOOKWORM_POINTER_EXPECTATIONS names a JSON file of {path, equals} assertions.
const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'bookworm-pointer-'));
const reportPath = process.env.BOOKWORM_POINTER_REPORT || path.join(project, 'docs', 'pointer-validation.json');
const dictionary = JSON.parse(await readFile(path.join(project, 'public/assets/data/dictionary.json'), 'utf8'));
assert.ok(dictionary.words.some(w => w.toUpperCase() === 'HET'));
assert.ok(!dictionary.words.some(w => w.toUpperCase() === 'XXX'));
const fixtures = {};
for (const kind of ['invalid', 'valid']) {
  const state = new BookwormEngine({ dictionary, mode: 'classic', seed: 18473 }).serialize();
  Object.assign(state, { gameId: `pointer-${kind}`, selected: [], score: 0, elapsedMs: 0, elapsed: 0, gameOver: false, bonusWord: '' });
  state.board.forEach((tile, index) => {
    const letter = kind === 'valid' && index < 3 ? 'HET'[index] : 'X';
    Object.assign(tile, { letter, value: LETTER_VALUES[letter], type: 'normal', heat: 0, resistancePending: false });
  });
  fixtures[kind] = { version: 1, active: 'pointer', profiles: [{ id: 'pointer', name: 'Pointer validatie', saves: { classic: state }, hints: [], hideTutorial: true, tutorialSeen: true }], scores: [], settings: { music: 0, sound: 0, fullscreen: false, cursor: false, hints: false } };
}
const assertions = process.env.BOOKWORM_POINTER_EXPECTATIONS ? JSON.parse(await readFile(process.env.BOOKWORM_POINTER_EXPECTATIONS, 'utf8')) : ['mouse', 'touch'].flatMap(input => [
  ['forward.selected', [0, 1, 2]],
  ['backtrackOne.selected', [0, 1]],
  ['backtrackStart.selected', [0]],
  ['nonNeighbor.selected', [0]],
  ['revisitEarlier.selected', [0, 1, 2, 3]],
  ['clickEarlier.selected', [0, 1]],
  ['clickFirst.selected', [0]],
  ['clickSole.selected', []],
  ['branchRepair.selected', [0, 1, 8]],
  ['validBeforeRelease.scored', false],
  ['validAfterRelease.scored', true],
  ['selectedTailDown.selected', [0, 1, 2]],
  ['selectedTailDown.scored', false],
  ['selectedTailUp.scored', true],
  ['outsideRelease.selected', []],
  ['outsideRelease.scored', false],
  ['nonNeighborArmedBeforeRelease.selected', [0, 1, 2]],
  ['nonNeighborArmedBeforeRelease.scored', false],
  ['nonNeighborArmedRelease.scored', true],
  ['tailExtensionBeforeRelease.selected', [0, 1, 2, 3]],
  ['tailExtensionBeforeRelease.scored', false],
  ['tailExtensionRelease.scored', false],
].map(([suffix, equals]) => ({ path: `${input}.${suffix}`, equals }))).concat([
  { path: 'mouse.finalCoordinateRelease.scored', equals: true },
  { path: 'touch.afterCancel.selected', equals: [0, 1] },
  { path: 'touch.afterCancelNewGesture.selected', equals: [0, 1, 2] },
]);
const configPath = path.join(directory, 'config.json');
let server, child, timeout;
try {
  server = await createServer({ root: project, clearScreen: false, server: { host: '127.0.0.1', port: 0, strictPort: true, open: false, hmr: false } });
  await server.listen();
  const address = server.httpServer.address();
  const url = `http://127.0.0.1:${address.port}/`;
  await writeFile(configPath, JSON.stringify({ project, directory, reportPath, url, fixtures, assertions }));
  child = spawn(require('electron'), [path.join(project, 'scripts/pointer-harness.cjs'), '--ozone-platform=x11', `--pointer-config=${configPath}`], { cwd: project, stdio: 'inherit' });
  const result = await Promise.race([
    new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', (code, signal) => resolve({ code, signal })); }),
    new Promise((_, reject) => { timeout = setTimeout(() => reject(Error('Pointer integration exceeded 90 seconds')), 90000); }),
  ]);
  if (result.code !== 0) throw Error(`Pointer integration exited ${result.code ?? result.signal}; see ${reportPath}`);
  console.log(reportPath);
} finally {
  clearTimeout(timeout);
  if (child && child.exitCode === null) child.kill('SIGTERM');
  await server?.close();
  await rm(directory, { recursive: true, force: true });
}
