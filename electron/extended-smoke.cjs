const fs = require('node:fs/promises');
const path = require('node:path');
const { once } = require('node:events');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runExtendedDiagnostic(window, reportPath, exerciseGame, report = {}) {
  const evaluate = source => window.webContents.executeJavaScript(source, true);
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const wait = async (source, description) => {
    for (let i = 0; i < 150; i++) { if (await evaluate(source)) return; await pause(100); }
    throw Error('Timed out: ' + description);
  };
  const screenshot = async name => {
    const file = reportPath.replace(/\.json$/i, '') + '-' + name + '.png';
    await fs.writeFile(file, (await window.webContents.capturePage()).toPNG());
    return file;
  };
  const click = id => evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
  await click('control-options');
  await pause(200);
  const beforePause = await evaluate("({elapsed:window.bookworm.getState().elapsedMs,canvas:document.querySelector('#screen').toDataURL()})");
  await pause(600);
  const afterPause = await evaluate("({elapsed:window.bookworm.getState().elapsedMs,canvas:document.querySelector('#screen').toDataURL()})");
  report.pause = { clockFrozen: beforePause.elapsed === afterPause.elapsed, rendererFrozen: beforePause.canvas === afterPause.canvas };
  check(report.pause.clockFrozen && report.pause.rendererFrozen, 'Options did not freeze the game and renderer');
  report.optionsScreenshot = await screenshot('options');
  await click('return');
  await click('control-leave'); await click('yes');
  const fixture = await evaluate("JSON.parse(JSON.stringify(JSON.parse(localStorage.getItem('bookworm-nl-v1')).profiles.find(p=>p.name==='Desktop validatie').saves.classic))");
  const directory = path.dirname(reportPath);
  const download = async (id, filename) => {
    const file = path.join(directory, filename);
    let resolve, reject;
    const done = new Promise((yes, no) => { resolve = yes; reject = no; });
    const listener = (_event, item) => {
      item.setSavePath(file);
      item.once('done', (_event, state) => state === 'completed' ? resolve() : reject(Error('Download ' + state)));
    };
    window.webContents.session.once('will-download', listener);
    try {
      await click(id);
      await Promise.race([done, pause(10000).then(() => { throw Error('Download timed out: ' + id); })]);
      return await fs.readFile(file);
    } finally { window.webContents.session.removeListener('will-download', listener); }
  };
  const openBackup = async () => { await click('control-profiles'); await click('backup'); };
  const selectImportFile = async (bytes, filename) => {
    const payload = Buffer.from(bytes).toString('base64');
    await evaluate(`(() => {const bytes=Uint8Array.from(atob(${JSON.stringify(payload)}),c=>c.charCodeAt(0));const transfer=new DataTransfer();transfer.items.add(new File([bytes],${JSON.stringify(filename)}));const input=document.getElementById('import-file');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  };
  const importFile = async (bytes, filename, name) => {
    await selectImportFile(bytes, filename);
    await wait("!!document.getElementById('import-confirm')", 'file import preview ' + filename);
    if (name) await evaluate(`document.getElementById('import-name').value=${JSON.stringify(name)}`);
    await click('import-confirm');
    await pause(100);
  };
  await openBackup();
  const backupBytes = await download('export-backup', 'portable-backup.json');
  const backup = JSON.parse(backupBytes.toString());
  check(backup.format === 'bookworm-dutch-backup' && backup.library.profiles.length > 0, 'Portable backup download is invalid');
  const count = await evaluate("JSON.parse(localStorage.getItem('bookworm-nl-v1')).profiles.length");
  await importFile(backupBytes, 'Bookworm-back-up.json');
  const afterImport = await evaluate("JSON.parse(localStorage.getItem('bookworm-nl-v1'))");
  check(afterImport.profiles.length === count + backup.library.profiles.length, 'Portable import did not add separate player copies');
  report.portableBackup = { exportedBytes: backupBytes.length, addedProfiles: afterImport.profiles.length - count, preservesExistingProfiles: afterImport.profiles.some(p => p.name === 'Desktop validatie') };
  const original = await fs.readFile(path.join(directory, 'native-classic-v3.dat'));
  await openBackup();
  await importFile(original, 'classic.dat', 'Origineel test');
  const imported = await evaluate("(() => {const l=JSON.parse(localStorage.getItem('bookworm-nl-v1'));return l.profiles.find(p=>p.id===l.active)})()");
  check(imported.name === 'Origineel test' && imported.saves.classic.board.length === 52, 'Original save import failed');
  await openBackup();
  const originalExport = await download('native-classic', 'native-roundtrip.dat');
  report.nativeSave = { importedName: imported.name, importedScore: imported.saves.classic.score, tileCount: imported.saves.classic.board.length, originalBytes: original.length, exportedBytes: originalExport.length, byteIdenticalRoundTrip: original.equals(originalExport) };
  check(report.nativeSave.byteIdenticalRoundTrip, 'Untouched original save did not export byte for byte');
  const registryBytes = await download('export-registry', 'native-players.reg');
  check(new TextDecoder('utf-16le').decode(registryBytes).includes('Windows Registry Editor'), 'Native registry export has no registry header');
  const profilesBeforeRegistry = await evaluate("JSON.parse(localStorage.getItem('bookworm-nl-v1')).profiles.length");
  await importFile(registryBytes, 'Bookworm-spelers.reg');
  const profilesAfterRegistry = await evaluate("JSON.parse(localStorage.getItem('bookworm-nl-v1')).profiles.length");
  check(profilesAfterRegistry > profilesBeforeRegistry, 'Native registry import did not add players');
  report.nativeRegistry = { exportedBytes: registryBytes.length, addedProfiles: profilesAfterRegistry - profilesBeforeRegistry };
  await openBackup();
  const beforeRejectedImport = await evaluate("localStorage.getItem('bookworm-nl-v1')");
  await selectImportFile(await fs.readFile(path.join(directory, 'native-completed-v3.dat')), 'completed.dat');
  await wait("document.body.textContent.includes('Dit opgeslagen spel is al afgelopen.')", 'completed native save rejection');
  report.completedNativeSave = { rejected: !await evaluate("!!document.getElementById('import-confirm')"), libraryUnchanged: beforeRejectedImport === await evaluate("localStorage.getItem('bookworm-nl-v1')") };
  check(report.completedNativeSave.rejected && report.completedNativeSave.libraryUnchanged, 'Completed native save import was not safely rejected');

  const seed = async (kind) => {
    const state = JSON.parse(JSON.stringify(fixture));
    Object.assign(state, { gameId: 'diagnostic-' + kind, mode: 'classic', level: 1, score: kind === 'level' ? 2999 : 500, currentLevelScore: 0, nextLevelScore: 3000, gameOver: false, paused: false, selected: [], bonusWord: '', pendingFire: null, actionClock: 0 });
    for (const tile of state.board) Object.assign(tile, { type: 'normal', heat: 0, resistancePending: false });
    for (const [index, letter, value] of [[0,'K',2],[1,'A',1],[2,'S',1]]) Object.assign(state.board[index], { letter, value });
    if (kind === 'gameover') state.board[6].type = 'fire';
    const library = { version: 1, active: 'scenario', profiles: [{ id: 'scenario', name: 'Desktop validatie', saves: { classic: state }, hints: [], hideTutorial: true, tutorialSeen: true }], scores: [], settings: { music: 0, sound: 0, fullscreen: true, cursor: false, hints: false } };
    // Install the fixture after the old document's beforeunload autosave.
    window.webContents.debugger.attach('1.3');
    await window.webContents.debugger.sendCommand('Page.enable');
    const script = await window.webContents.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('bookworm-nl-v1',${JSON.stringify(JSON.stringify(library))})`,
    });
    try {
      const loaded = once(window.webContents, 'did-finish-load'); window.webContents.reload(); await loaded;
    } finally {
      await window.webContents.debugger.sendCommand('Page.removeScriptToEvaluateOnNewDocument', { identifier: script.identifier });
      window.webContents.debugger.detach();
    }
    report.fixtureLoaded = await evaluate("({active:JSON.parse(localStorage.getItem('bookworm-nl-v1')).active,gameId:JSON.parse(localStorage.getItem('bookworm-nl-v1')).profiles[0]?.saves?.classic?.gameId})");
    await evaluate(`(${exerciseGame.toString()})(${JSON.stringify({ gameId: state.gameId, score: state.score, letters: state.board.map(t=>t.letter).join('') })})`);
    for (const index of [0,1,2]) await click('control-tile-' + index);
    await click('control-submit');
    await wait("!!document.querySelector('.book-art') && !!document.getElementById('continue') && !document.getElementById('continue').disabled", kind + ' book');
    await pause(300);
    return await evaluate("({level:window.bookworm.getState().level,score:window.bookworm.getState().score,gameOver:window.bookworm.getState().gameOver,title:document.getElementById('dialog-title').textContent,canvas:!!document.querySelector('.book-art')})");
  };
  report.levelUp = await seed('level');
  check(report.levelUp.level === 2 && !report.levelUp.gameOver, 'Real word did not produce the level-up screen');
  report.levelUpScreenshot = await screenshot('levelup');
  await click('continue');
  report.gameOver = await seed('gameover');
  check(report.gameOver.gameOver && report.gameOver.canvas, 'Bottom fire did not produce game-over book');
  report.gameOverScreenshot = await screenshot('gameover');
  await click('continue');
  check(await evaluate("window.bookworm.getScreen()==='scores'"), 'Game-over footer did not open High Scores');
  report.gameOver.continueShowsScores = true;
  return report;
}
module.exports = { runExtendedDiagnostic };
