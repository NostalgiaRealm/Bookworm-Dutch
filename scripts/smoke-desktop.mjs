import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Exercises the actual desktop entry point, private protocol and preload bridge.
// Requires an active graphical desktop or xvfb-run on Linux.
const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const explicitBinary = process.env.BOOKWORM_SMOKE_EXECUTABLE;
const executable = explicitBinary || require('electron');
const server = createServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
await new Promise((resolve) => server.close(resolve));
const args = [...(explicitBinary ? [] : ['.']), ...(process.platform === 'linux' ? ['--ozone-platform=x11'] : []), `--remote-debugging-port=${port}`];
const child = spawn(executable, args, { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
child.stdout.on('data', (data) => { log += data; });
child.stderr.on('data', (data) => { log += data; });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let socket;

try {
  let target;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null) throw new Error(`Desktop exited (${child.exitCode}): ${log}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1500) });
      target = (await response.json()).find((item) => item.type === 'page' && item.url.startsWith('app://bookworm/'));
      if (target) break;
    } catch { /* The debugging server may still be starting. */ }
    await pause(250);
  }
  assert.ok(target, `Desktop page did not appear: ${log}`);
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Desktop debugging connection timed out')), 15000);
    socket.addEventListener('open', () => { clearTimeout(timeout); resolve(); }, { once: true });
    socket.addEventListener('error', (error) => { clearTimeout(timeout); reject(error); }, { once: true });
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    clearTimeout(request.timer);
    if (message.error) request.reject(new Error(JSON.stringify(message.error)));
    else request.resolve(message.result);
  });
  const command = (method, params = {}) => new Promise((resolve, reject) => {
    const messageId = ++id;
    const timer = setTimeout(() => { pending.delete(messageId); reject(new Error(`${method} timed out`)); }, 15000);
    pending.set(messageId, { resolve, reject, timer });
    socket.send(JSON.stringify({ id: messageId, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await evaluate("document.readyState === 'complete' && !!window.desktop && !!window.bookworm && !document.querySelector('#loading')")) break;
    await pause(250);
  }
  // Let asset decoding and the first frame settle before capture.
  await pause(1500);
  const checks = await evaluate(`(async () => {
    const manifest = await (await fetch('/assets/manifest.json')).json();
    const picture = new Image();
    picture.src = '/assets/images/backdrop_board.png';
    await picture.decode();
    const audio = new AudioContext();
    const sound = await audio.decodeAudioData(await (await fetch('/' + Object.values(manifest.sounds)[0].url)).arrayBuffer());
    const music = await audio.decodeAudioData(await (await fetch('/' + manifest.music['classic-gameover'].url)).arrayBuffer());
    const decodedAudio = { soundSeconds: sound.duration, musicSeconds: music.duration };
    await audio.close();
    const key = '__bookworm_desktop_smoke__';
    const previous = localStorage.getItem(key);
    localStorage.setItem(key, 'ok');
    const storage = localStorage.getItem(key) === 'ok';
    if (previous === null) localStorage.removeItem(key); else localStorage.setItem(key, previous);
    return {
      title: document.title,
      origin: location.origin,
      desktop: window.desktop.isDesktop,
      fullscreen: await window.desktop.isFullscreen(),
      nodeUnavailable: typeof window.require === 'undefined',
      storage,
      language: manifest.language,
      assetCount: Object.keys(manifest.images).length,
      imageWidth: picture.naturalWidth,
      ...decodedAudio,
      bodyLength: document.body.textContent.trim().length,
      canvasCount: document.querySelectorAll('canvas').length,
      gameScreen: window.bookworm?.getScreen(),
      dictionarySize: window.bookworm?.getDictionarySize(),
    };
  })()`);
  assert.match(checks.title, /bookworm/i);
  assert.equal(checks.origin, 'app://bookworm');
  assert.equal(checks.desktop, true);
  assert.equal(checks.fullscreen, true);
  assert.equal(checks.nodeUnavailable, true);
  assert.equal(checks.storage, true);
  assert.equal(checks.language, 'nl-NL');
  assert.ok(checks.assetCount > 0);
  assert.equal(checks.imageWidth, 640);
  assert.ok(checks.soundSeconds > 0);
  assert.ok(checks.musicSeconds > 0);
  assert.ok(checks.bodyLength > 0 || checks.canvasCount > 0);
  assert.ok(checks.gameScreen);
  assert.ok(checks.dictionarySize > 1000);
  await evaluate('window.desktop.setFullscreen(false)');
  await pause(350);
  assert.equal(await evaluate('window.desktop.isFullscreen()'), false);
  await evaluate('window.desktop.setFullscreen(true)');
  await pause(350);
  assert.equal(await evaluate('window.desktop.isFullscreen()'), true);
  const screenshot = await command('Page.captureScreenshot', { format: 'png' });
  await mkdir(path.join(project, 'docs'), { recursive: true });
  await writeFile(path.join(project, 'docs', 'desktop-smoke.png'), Buffer.from(screenshot.data, 'base64'));
  console.log(JSON.stringify({ status: 'passed', executable, ...checks, screenshot: 'docs/desktop-smoke.png' }, null, 2));
} finally {
  socket?.close();
  if (child.exitCode === null) {
    child.kill('SIGTERM');
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), pause(2000)]);
    if (child.exitCode === null) child.kill('SIGKILL');
  }
}
