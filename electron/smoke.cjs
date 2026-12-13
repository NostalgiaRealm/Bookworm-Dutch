// Runs only when explicitly launched with --bookworm-smoke-report=<file>.
// The main process isolates its saves beside that report before Chromium starts.
const fs = require('node:fs/promises');
const path = require('node:path');
const { once } = require('node:events');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function exerciseGame(resumeExpected, tutorialOnly = false) {
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const check = (value, message) => { if (!value) throw new Error(message); };
  const wait = async (predicate, description) => {
    for (let attempt = 0; attempt < 150; attempt++) {
      if (predicate()) return;
      await pause(100);
    }
    throw new Error(`Timed out: ${description}`);
  };
  const click = (id) => {
    const button = document.getElementById(id);
    check(button, `Missing control ${id}`);
    button.click();
  };
  const closeHints = async () => {
    for (let attempt = 0; attempt < 8; attempt++) {
      await pause(60);
      const okay = document.getElementById('okay');
      if (!okay) break;
      okay.click();
    }
  };
  await wait(() => window.bookworm && !document.querySelector('#loading'), 'game loading');
  check(window.bookworm.getDictionarySize() > 1000, 'Dictionary missing');
  check(typeof window.require === 'undefined', 'Renderer exposes Node.js');
  if (window.bookworm.getScreen() === 'title') {
    click('control-start');
    await wait(() => window.bookworm.getScreen() === 'menu', 'menu');
    if (!resumeExpected) {
      await wait(() => document.getElementById('profile-form'), 'new profile form');
      document.getElementById('player-name').value = 'Desktop validatie';
      document.getElementById('profile-form').requestSubmit();
      await wait(() => !document.getElementById('profile-form'), 'profile created');
    }
    click('control-classic');
    if (resumeExpected) {
      await wait(() => document.getElementById('yes'), 'continue saved game');
      click('yes');
    }
  }
  if (tutorialOnly) {
    check(window.bookworm.getScreen() === 'tutorial', 'Fresh profile did not show the tutorial');
    check(document.getElementById('hide-tutorial')?.checked === false, 'Tutorial is hidden by default');
    return { shownAutomatically: true, hiddenByDefault: false };
  }
  if (window.bookworm.getScreen() === 'tutorial') {
    await wait(() => document.getElementById('control-help-continue'), 'tutorial continue control');
    click('control-help-continue');
  }
  await wait(() => window.bookworm.getScreen() === 'board', 'classic board');
  await closeHints();
  // The initial drop follows the game clock. Slow renderers can advance it
  // less than 1400 ms in 1400 ms of wall time while loading the dictionary.
  const enteredAt = window.bookworm.getState().elapsedMs;
  await wait(() => window.bookworm.getState().elapsedMs - enteredAt >= 1400, 'initial tile drop');
  const start = window.bookworm.getState();
  if (resumeExpected) {
    check(start.gameId === resumeExpected.gameId, `Wrong resumed game: ${start.gameId}, expected ${resumeExpected.gameId}`);
    check(start.score === resumeExpected.score, 'Resumed score changed');
    check(start.board.map((tile) => tile.letter).join('') === resumeExpected.letters, 'Resumed board changed');
    return { resumed: true, gameId: start.gameId, score: start.score };
  }
  const dictionary = await (await fetch('/assets/data/dictionary.json')).json();
  const words = new Set(dictionary.words.map((word) => word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()));
  const prefixes = new Set();
  for (const word of words) {
    if (word.length > 6) continue;
    for (let length = 1; length < word.length; length++) prefixes.add(word.slice(0, length));
  }
  const offsets = [0, 7, 15, 22, 30, 37, 45], heights = [7, 8, 7, 8, 7, 8, 7];
  const adjacent = (index) => {
    let column = 6;
    while (offsets[column] > index) column--;
    const row = index - offsets[column];
    return [[column, row - 1], [column, row + 1], [column - 1, row], [column + 1, row], [column - 1, row + (column % 2 ? -1 : 1)], [column + 1, row + (column % 2 ? -1 : 1)]]
      .filter(([c, r]) => c >= 0 && c < 7 && r >= 0 && r < heights[c]).map(([c, r]) => offsets[c] + r);
  };
  function search(index, selected, word) {
    const letter = start.board[index].letter;
    const next = word + (letter === 'Q' ? 'QU' : letter);
    const indices = [...selected, index];
    if (next.length >= 3 && words.has(next)) return { word: next, indices };
    if (next.length >= 6 || !prefixes.has(next)) return null;
    for (const neighbor of adjacent(index)) {
      if (indices.includes(neighbor)) continue;
      const result = search(neighbor, indices, next);
      if (result) return result;
    }
    return null;
  }
  let found;
  for (let index = 0; index < start.board.length && !found; index++) found = search(index, [], '');
  check(found, 'No playable test word found');
  for (const index of found.indices) click(`control-tile-${index}`);
  click('control-submit');
  await wait(() => window.bookworm.getState().score > start.score, `word submission ${found.word}`);
  let clockWhileFeeding;
  if (start.mode === 'action') {
    const clock = window.bookworm.getState().actionClock;
    await pause(250);
    clockWhileFeeding = window.bookworm.getState().actionClock - clock;
    check(clockWhileFeeding >= 100, 'Action clock paused during word-eating animation');
  }
  await closeHints();
  const after = window.bookworm.getState();
  const library = JSON.parse(localStorage.getItem('bookworm-nl-v1'));
  const profile = library.profiles.find((item) => item.id === library.active);
  check(profile?.name === 'Desktop validatie', 'Profile was not saved');
  check(profile.saves[after.mode]?.score === after.score, 'Game score was not saved');
  const picture = new Image();
  picture.src = '/assets/images/backdrop_board.png';
  await picture.decode();
  const audio = new AudioContext();
  const sound = await audio.decodeAudioData(await (await fetch('/assets/sounds/appear2.ogg')).arrayBuffer());
  const music = await audio.decodeAudioData(await (await fetch('/assets/music/classic-gameover.ogg')).arrayBuffer());
  const media = { imageWidth: picture.naturalWidth, soundSeconds: sound.duration, musicSeconds: music.duration };
  await audio.close();
  check(media.imageWidth === 640 && media.soundSeconds > 0 && media.musicSeconds > 0, 'Original media failed to decode');
  return { mode: after.mode, gameId: after.gameId, score: after.score, letters: after.board.map((tile) => tile.letter).join(''), word: found.word, dictionarySize: window.bookworm.getDictionarySize(), profileSaved: true, clockWhileFeeding, ...media };
}

async function runDiagnostic(window, reportPath) {
  const report = { status: 'failed', createdAtUtc: new Date().toISOString(), appVersion: require('electron').app.getVersion(), platform: process.platform, electron: process.versions.electron, chromium: process.versions.chrome };
  const watchdog = setTimeout(async () => {
    report.error = 'Desktop diagnostic exceeded 110 seconds';
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
    require('electron').app.exit(1);
  }, 110000);
  const evaluate = (source) => window.webContents.executeJavaScript(source, true);
  try {
    report.scriptSources = await evaluate('[...document.scripts].map(s=>s.src).filter(Boolean)');
    report.fullscreenOnStart = window.isFullScreen();
    if (!report.fullscreenOnStart) throw new Error('Desktop did not start fullscreen');
    report.tutorial = await evaluate(`(${exerciseGame.toString()})(null,true)`);
    await pause(300);
    report.tutorialScreenshot = reportPath.replace(/\.json$/i, '') + '-tutorial.png';
    await fs.writeFile(report.tutorialScreenshot, (await window.webContents.capturePage()).toPNG());
    window.setFullScreen(false);
    window.setMinimumSize(1, 1);
    await pause(350);
    window.setContentSize(390, 844);
    await pause(500);
    report.mobileTutorialScreenshot = reportPath.replace(/\.json$/i, '') + '-mobile-tutorial.png';
    await fs.writeFile(report.mobileTutorialScreenshot, (await window.webContents.capturePage()).toPNG());
    window.setFullScreen(true);
    await pause(400);
    report.gameplay = await evaluate(`(${exerciseGame.toString()})()`);
    window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'F11' });
    window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'F11' });
    await pause(400);
    if (window.isFullScreen()) throw new Error('F11 did not exit fullscreen once');
    window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'F11' });
    window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'F11' });
    await pause(400);
    if (!window.isFullScreen()) throw new Error('F11 did not enter fullscreen once');
    report.fullscreenKeys = true;
    window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
    await pause(150);
    if (!window.isFullScreen() || !await evaluate("!!document.querySelector('[role=dialog]')")) throw new Error('Escape did not pause within fullscreen');
    report.escapePausesInFullscreen = true;
    const loaded = once(window.webContents, 'did-finish-load');
    window.webContents.reload();
    await loaded;
    report.reload = await evaluate(`(${exerciseGame.toString()})(${JSON.stringify(report.gameplay)})`);
    await pause(500);
    const screenshot = await window.webContents.capturePage();
    report.screenshot = reportPath.replace(/\.json$/i, '') + '.png';
    await fs.writeFile(report.screenshot, screenshot.toPNG());
    window.setFullScreen(false);
    window.setMinimumSize(1, 1);
    await pause(350);
    window.setContentSize(390, 844);
    await pause(500);
    const mobile = await evaluate(`(() => {
      const rectangles = [...document.querySelectorAll('[data-tile]')].map(el => {const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}});
      const state=window.bookworm.getState();
      return {width:innerWidth,height:innerHeight,tileCount:rectangles.length,minWidth:Math.min(...rectangles.map(r=>r.width)),minHeight:Math.min(...rectangles.map(r=>r.height)),inside:rectangles.every(r=>r.x>=-0.5&&r.y>=-0.5&&r.right<=innerWidth+0.5&&r.bottom<=innerHeight+0.5),gameId:state.gameId,score:state.score,letters:state.board.map(t=>t.letter).join(''),portrait:document.querySelector('#game').classList.contains('portrait')};
    })()`);
    report.mobile = mobile;
    if (mobile.width !== 390 || mobile.height !== 844 || mobile.tileCount !== 52 || mobile.minWidth < 44 || mobile.minHeight < 44 || !mobile.inside || !mobile.portrait) throw new Error('Mobile letter controls fail size or viewport checks');
    report.mobileScreenshot = reportPath.replace(/\.json$/i, '') + '-mobile.png';
    await fs.writeFile(report.mobileScreenshot, (await window.webContents.capturePage()).toPNG());
    window.setContentSize(844, 390);
    await pause(500);
    const landscape = await evaluate("(() => {const state=window.bookworm.getState();return {width:innerWidth,height:innerHeight,gameId:state.gameId,score:state.score,letters:state.board.map(t=>t.letter).join(''),portrait:document.querySelector('#game').classList.contains('portrait')}})()");
    report.orientation = landscape;
    if (landscape.width !== 844 || landscape.height !== 390 || landscape.portrait || landscape.gameId !== mobile.gameId || landscape.score !== mobile.score || landscape.letters !== mobile.letters) throw new Error('Orientation switch changed the game or failed layout');
    window.setContentSize(640, 480);
    await pause(400);
    report.scoreTables = await evaluate(`(() => {
      document.getElementById('control-leave').click();document.getElementById('yes').click();document.getElementById('control-hall').click();
      return [...document.querySelectorAll('#controls h2')].map(el=>el.textContent);
    })()`);
    if (JSON.stringify(report.scoreTables) !== JSON.stringify(['Klassiek','Actie','Beste woorden','Langste woorden'])) throw new Error('High Scores does not contain all four tables');
    await pause(300);
    report.scoresScreenshot = reportPath.replace(/\.json$/i, '') + '-scores.png';
    await fs.writeFile(report.scoresScreenshot, (await window.webContents.capturePage()).toPNG());
    report.tutorial.preference = await evaluate(`(() => {
      const click=id=>{const el=document.getElementById(id);if(!el)throw Error('Missing '+id);el.click()};
      click('control-score-continue');click('control-action');
      if(window.bookworm.getScreen()!=='tutorial')throw Error('Unchecked tutorial did not repeat for a new game');
      click('hide-tutorial');
      const library=JSON.parse(localStorage.getItem('bookworm-nl-v1'));
      if(!library.profiles.find(p=>p.id===library.active).hideTutorial)throw Error('Hide tutorial checkbox was not saved');
      click('control-help-continue');click('control-leave');click('yes');click('control-action');click('no');click('yes');
      if(window.bookworm.getScreen()!=='board')throw Error('Checked tutorial was not hidden for the next new game');
      return {uncheckedRepeats:true,checkedIsSaved:true,checkedSkipsNewGame:true};
    })()`);
    const actionStarted = Date.now();
    await evaluate("document.getElementById('control-options').click();if(document.getElementById('hints').checked)document.getElementById('hints').click();document.getElementById('return').click()");
    report.actionGameplay = await evaluate(`(${exerciseGame.toString()})()`);
    let action;
    for (let attempt = 0; attempt < 100; attempt++) {
      action = await evaluate("(() => {const state=window.bookworm.getState();return {mode:state.mode,elapsedMs:state.elapsedMs,actionClock:state.actionClock,fireCount:state.board.filter(t=>t.type==='fire').length,gameOver:state.gameOver}})()");
      if (action.fireCount) break;
      await pause(200);
    }
    report.actionFire = { ...action, wallMilliseconds: Date.now() - actionStarted };
    if (action.mode !== 'action' || !action.fireCount || action.elapsedMs < 13350 || action.elapsedMs > 15500 || action.gameOver) throw new Error('Action mode did not ignite its first automatic fire at the native timing');
    report.actionScreenshot = reportPath.replace(/\.json$/i, '') + '-action.png';
    await fs.writeFile(report.actionScreenshot, (await window.webContents.capturePage()).toPNG());
    report.extended = {};
    await require('./extended-smoke.cjs').runExtendedDiagnostic(window, reportPath, exerciseGame, report.extended);
    report.status = 'passed';
  } catch (error) {
    report.error = error.stack || String(error);
    report.dom = await evaluate("({ids:[...document.querySelectorAll('[id]')].map(e=>e.id),dialog:document.querySelector('[role=dialog]')?.textContent,screen:window.bookworm?.getScreen(),tiles:window.bookworm?.getState()?.board?.length})").catch(() => null);
  } finally {
    clearTimeout(watchdog);
    await fs.mkdir(path.dirname(reportPath), { recursive: true });
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  }
  return report;
}

module.exports = { runDiagnostic, exerciseGame };
