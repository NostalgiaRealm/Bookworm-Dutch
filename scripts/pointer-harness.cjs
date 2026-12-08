const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const configPath = process.argv.find(value => value.startsWith('--pointer-config='))?.slice('--pointer-config='.length);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  app.setPath('userData', path.join(config.directory, 'user-data'));
  const report = { status: 'failed', createdAtUtc: new Date().toISOString(), scope: 'Source-only Vite pointer integration', url: config.url, electron: process.versions.electron, chromium: process.versions.chrome, assertions: config.assertions, observations: {} };
  let window;
  try {
    await app.whenReady();
    window = new BrowserWindow({ width: 640, height: 480, useContentSize: true, show: true, webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true } });
    window.removeMenu(); window.focus();
    await window.loadURL('about:blank');
    window.webContents.debugger.attach('1.3');
    const command = async (method, params = {}) => {
      let timeout;
      try { return await Promise.race([window.webContents.debugger.sendCommand(method, params), new Promise((_, reject) => { timeout = setTimeout(() => reject(Error(method + ' exceeded 15 seconds')), 15000); })]); }
      finally { clearTimeout(timeout); }
    };
    await command('Page.enable');
    const evaluate = source => window.webContents.executeJavaScript(source, true);
    const wait = async (source, description) => {
      for (let attempt = 0; attempt < 100; attempt++) { if (await evaluate(source)) return; await pause(100); }
      throw Error('Timed out: ' + description);
    };
    const center = id => evaluate(`(() => {const r=document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
    let mouseHeld = null;
    const mouse = (type, point, button = 'left') => {
      if (type === 'mouseDown') mouseHeld = button;
      if (type === 'mouseUp') mouseHeld = null;
      window.webContents.sendInputEvent({ type, ...point, button, clickCount: 1, modifiers: mouseHeld ? [mouseHeld === 'right' ? 'rightButtonDown' : 'leftButtonDown'] : [] });
    };
    const click = async id => { const point = await center(id); mouse('mouseMove', point); mouse('mouseDown', point); mouse('mouseUp', point); await pause(80); };
    const clear = async () => { const point = await center('control-tile-0'); mouse('mouseMove', point); mouse('mouseDown', point, 'right'); mouse('mouseUp', point, 'right'); await pause(80); };
    const snapshot = () => evaluate("(()=>{const s=window.bookworm.getState();return {selected:s.selected,word:s.selected.map(i=>s.board[i].letter==='Q'?'QU':s.board[i].letter).join(''),score:s.score,scored:s.score>0,screen:window.bookworm.getScreen(),dialog:document.querySelector('[role=dialog]')?.textContent??null}})()");
    const seed = async kind => {
      console.log('Pointer fixture:', kind);
      const installed = await command('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('bookworm-nl-v1',${JSON.stringify(JSON.stringify(config.fixtures[kind]))})` });
      try { await window.loadURL(config.url); } finally { await command('Page.removeScriptToEvaluateOnNewDocument', { identifier: installed.identifier }); }
      console.log('Source page loaded');
      await wait("!!window.bookworm && !document.getElementById('loading')", 'source app loading');
      await click('control-start');
      await wait("window.bookworm.getScreen()==='menu'", 'menu');
      await click('control-classic');
      await wait("!!document.getElementById('yes')", 'saved fixture prompt');
      await click('yes');
      await wait("window.bookworm.getScreen()==='board'", 'fixture board');
      await pause(1500);
      assert.equal(await evaluate('window.bookworm.getState().gameId'), 'pointer-' + kind);
      console.log('Fixture board ready');
      await evaluate("window.__pointerTrace=[];for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])document.addEventListener(type,e=>window.__pointerTrace.push({type:e.type,pointerType:e.pointerType,buttons:e.buttons,button:e.button,isTrusted:e.isTrusted,x:e.clientX,y:e.clientY}),true)");
    };
    for (const input of ['mouse', 'touch']) {
      console.log('Pointer input:', input);
      window.setContentSize(input === 'mouse' ? 640 : 390, input === 'mouse' ? 480 : 844);
      await pause(150);
      let lastPoint;
      const point = index => center('control-tile-' + index);
      const down = async index => { lastPoint = await point(index); if (input === 'mouse') { mouse('mouseMove', lastPoint); mouse('mouseDown', lastPoint); } else await command('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...lastPoint, id: 0 }] }); await pause(50); };
      const move = async index => { lastPoint = typeof index === 'number' ? await point(index) : index; if (input === 'mouse') mouse('mouseMove', lastPoint); else await command('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...lastPoint, id: 0 }] }); await pause(50); };
      const up = async (index) => { if (index !== undefined) lastPoint = await point(index); if (input === 'mouse') mouse('mouseUp', lastPoint); else await command('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pause(100); };
      const tap = async index => { await down(index); await up(); };
      const result = report.observations[input] = {};
      await seed('invalid');
      result.viewport = await evaluate('({width:innerWidth,height:innerHeight})');
      await down(0); await move(1); await move(2); result.forward = await snapshot();
      await move(1); result.backtrackOne = await snapshot();
      await move(0); result.backtrackStart = await snapshot();
      await up(); result.invalidRelease = await snapshot();
      await clear();
      await down(0); await move(45); result.nonNeighbor = await snapshot(); await up();
      await clear();
      await down(0); await move(1); await move(2); await move(3); await move(1); result.revisitEarlier = await snapshot(); await up();
      await clear();
      await tap(0); await tap(1); await tap(2); result.clickSelection = await snapshot();
      await tap(1); result.clickEarlier = await snapshot();
      await tap(0); result.clickFirst = await snapshot();
      await tap(0); result.clickSole = await snapshot();
      await tap(0); await tap(1); await tap(2); await tap(3);
      await tap(8); result.branchRepair = await snapshot();
      result.invalidEventTrace = await evaluate('window.__pointerTrace');
      await seed('valid');
      await down(0); await move(1); await move(2); result.validBeforeRelease = await snapshot();
      await up(); result.validAfterRelease = await snapshot();
      result.validEventTrace = await evaluate('window.__pointerTrace');
      await seed('valid');
      await tap(0); await tap(1); await tap(2);
      result.validClickSelection = await snapshot();
      await down(2); result.selectedTailDown = await snapshot(); await up(); result.selectedTailUp = await snapshot();
      await seed('valid');
      await down(0); await move(1); await move(2); await move({x:5,y:5}); await up(); result.outsideRelease = await snapshot();
      await seed('valid');
      await tap(0); await tap(1);
      await down(2); await move(45); result.nonNeighborArmedBeforeRelease = await snapshot();
      await up(); result.nonNeighborArmedRelease = await snapshot();
      await seed('valid');
      await tap(0); await tap(1); await tap(2);
      await down(2); await move(3); result.tailExtensionBeforeRelease = await snapshot();
      await up(); result.tailExtensionRelease = await snapshot();
      if (input === 'mouse') {
        await seed('valid');
        await down(0); await move(1); await up(2); result.finalCoordinateRelease = await snapshot();
        result.finalCoordinateTrace = await evaluate('window.__pointerTrace');
      } else {
        await seed('invalid');
        await down(0); await move(1);
        await command('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
        await pause(100); result.afterCancel = await snapshot();
        await down(2); await up(); result.afterCancelNewGesture = await snapshot();
        result.cancelEventTrace = await evaluate('window.__pointerTrace');
        assert.ok(result.cancelEventTrace.some(event => event.type === 'pointercancel' && event.isTrusted), 'Missing trusted touch cancellation');
      }
      assert.ok([...result.invalidEventTrace, ...result.validEventTrace].every(event => event.isTrusted), 'Untrusted synthetic DOM pointer event');
      assert.ok(result.validEventTrace.some(event => event.pointerType === input), `Missing actual ${input} pointer event`);
      assert.ok(result.validEventTrace.filter(event => event.type === 'pointermove' && event.pointerType === input && event.buttons === 1).length >= 2, `Missing two trusted held-button ${input} drag moves`);
    }
    for (const check of config.assertions) {
      const actual = check.path.split('.').reduce((value, key) => value?.[key], report.observations);
      assert.deepEqual(actual, check.equals, check.path);
    }
    report.sourceScripts = await evaluate('[...document.scripts].map(s=>s.src).filter(Boolean)');
    report.status = 'passed';
  } catch (error) { report.error = error.stack || String(error); }
  finally {
    await fs.writeFile(config.reportPath, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({ status: report.status, error: report.error, report: config.reportPath }));
    window?.destroy(); app.exit(report.status === 'passed' ? 0 : 1);
  }
})().catch(error => { console.error(error); app.exit(1); });
