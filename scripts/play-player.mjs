// Playwright driver shared by the route and website-upgrade checks.
// Reads the game's public diagnostic surface. All input goes through the UI.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BookwormEngine, neighbors, tileText} from '../src/engine.js';

const dictionary = JSON.parse(readFileSync(new URL('../public/assets/data/dictionary.json', import.meta.url)));
const edges = Array.from({length:52}, (_,i) => neighbors(i));
let solver;

function model() {
  // A local, private copy for word search. Never passed into the browser.
  return solver ??= new BookwormEngine({dictionary, seed:1});
}

export function words(state) {
  const copy = model();
  copy.state = structuredClone(state);
  return copy.findWords(Infinity);
}

export function tryMove(state, {path}) {
  const copy = model();
  copy.state = structuredClone(state);
  copy.selectPath(path);
  const result = copy.submit();
  assert.ok(result.ok);
  return copy.state;
}

export function pathFor(state, word) {
  const visit = (path, choices, suffix) => {
    for (const i of choices) {
      const letters = tileText(state.board[i]);
      if (path.includes(i) || !suffix.startsWith(letters)) continue;
      const next = [...path, i];
      if (letters === suffix) return next;
      const found = visit(next, edges[i], suffix.slice(letters.length));
      if (found) return found;
    }
  };
  return visit([], state.board.keys(), word);
}

export function boardFingerprint(s) {
  return {gameId:s.gameId, mode:s.mode, level:s.level, score:s.score,
    moves:s.moves, bonus:s.bonusWord, tiles:s.board.map(t => [t.id, t.letter, t.type, t.heat])};
}

export class Player {
  constructor(page, {classic=false, touch=false, onEvent=async () => {}}={}) {
    this.page = page;
    this.touch = touch;
    this.key = classic ? 'bookworm-nl-classic-v1' : 'bookworm-nl-v1';
    this.onEvent = onEvent;
    page.setDefaultTimeout(15000);
  }
  async start(url) {
    await this.page.goto(url, {waitUntil:'domcontentloaded'});
    await this.page.locator('#control-start').waitFor({timeout:60000});
    const count = await this.page.evaluate(() => window.bookworm.getDictionarySize());
    assert.equal(count, dictionary.words.length);
    await this.onEvent('title', {dictionary:count});
  }
  async open(url) {
    await this.start(url);
    await this.press('#control-start');
    await this.page.locator('#player-name, #control-profiles').first().waitFor();
  }
  async create(name) {
    await this.page.locator('#player-name').fill(name);
    await this.press('#profile-form button[type=submit]');
    await this.page.locator('#control-profiles').waitFor();
    assert.equal((await this.library()).profiles.at(-1).name, name);
  }
  state() { return this.page.evaluate(() => window.bookworm.getState()); }
  library() { return this.page.evaluate(key => JSON.parse(localStorage.getItem(key)), this.key); }
  screen() { return this.page.evaluate(() => window.bookworm.getScreen()); }
  async press(selector) {
    const obj = this.page.locator(selector);
    if (this.touch) {
      // A new human tap follows the preceding swipe. Sending it in the same
      // display frame can suppress Chromium's synthetic click after a drag.
      await this.page.waitForTimeout(140);
      await obj.tap({timeout:10000});
      await this.page.waitForTimeout(60);
    }
    else await obj.click();
  }
  async unpause() {
    if (await this.page.locator('#resume').isVisible()) await this.press('#resume');
  }
  async begin(mode='classic', {resume=false, restart=false}={}) {
    assert.ok(['classic','action'].includes(mode));
    await this.press('#control-'+mode);
    if (resume) await this.press('#yes');
    if (restart) {
      await this.press('#no');
      await this.press('#yes');
    }
    await this.page.locator('#control-help-continue, #control-tile-0').first().waitFor();
    if (await this.screen()==='tutorial') {
      await this.onEvent('tutorial', {mode});
      if (!(await this.page.locator('#hide-tutorial').isChecked())) await this.press('#hide-tutorial');
      await this.press('#control-help-continue');
    }
    await this.unpause();
    const s = await this.state();
    assert.equal(s.mode, mode);
    assert.equal(s.board.length, 52);
    if (!resume) assert.equal(s.score, 0);
    await this.onEvent('board', {mode, gameId:s.gameId, score:s.score, resume});
    return s;
  }
  async settings() {
    await this.press('#control-options');
    const sound = this.page.locator('#sound');
    const old = Number(await sound.inputValue());
    await sound.press(old > 50 ? 'ArrowLeft' : 'ArrowRight');
    const value = Number(await sound.inputValue());
    assert.notEqual(old, value, 'Change sound volume');
    if (await this.page.locator('#hints').isChecked()) await this.press('#hints');
    await this.onEvent('options', {volume:value});
    await this.press('#help');
    assert.equal(await this.screen(), 'tutorial');
    await this.press('#control-help-continue');
    await this.press('#return');
    const lib = await this.library();
    assert.equal(lib.settings.sound, value/100);
    assert.equal(lib.profiles.find(p => p.id===lib.active).showHints, false);
    return lib.settings;
  }
  async leave() {
    await this.unpause();
    await this.press('#control-leave');
    await this.press('#yes');
    await this.page.locator('#control-classic').waitFor();
    assert.equal(await this.screen(), 'menu');
  }
  async points(path) {
    return this.page.evaluate(indices => indices.map(i => {
      const r = document.querySelector('#control-tile-'+i).getBoundingClientRect();
      return {x:r.x+r.width/2, y:r.y+r.height/2};
    }), path);
  }
  async pointer(action, point) {
    if (this.touch) {
      this.cdp ??= await this.page.context().newCDPSession(this.page);
      const type = {down:'touchStart', move:'touchMove', up:'touchEnd'}[action];
      await this.cdp.send('Input.dispatchTouchEvent', {type, touchPoints:point ? [point] : []});
    } else {
      if (point) await this.page.mouse.move(point.x,point.y);
      if (action !== 'move') await this.page.mouse[action]();
    }
  }
  async drag(path) {
    // Older builds don't expose a ready flag. Inputs during the falling-tile
    // animation are ignored. Stop trying as soon as the first tile highlights.
    await this.unpause();
    const [first, ...rest] = await this.points(path);
    const until = Date.now()+15000;
    let down = false;
    try {
      for (;;) {
        await this.pointer('down', first);
        down = true;
        const s = await this.state();
        if (s.selected.length===1 && s.selected[0]===path[0]) break;
        await this.pointer('up');
        down = false;
        assert.deepEqual(s.selected, [], 'Unexpected selection before drag');
        if (Date.now() >= until) throw Error('Board did not accept the first tile of '+path);
        if (await this.page.locator('#okay').isVisible()) await this.press('#okay');
        await this.page.waitForTimeout(140);
      }
      for (const point of rest) await this.pointer('move',point);
    } finally {
      if (down) await this.pointer('up');
    }
  }
  async clear() {
    if (this.touch && await this.page.locator('#control-clear').isVisible()) await this.press('#control-clear');
    else for (const i of (await this.state()).selected) await this.page.keyboard.press('Backspace');
    assert.deepEqual((await this.state()).selected, []);
  }
  async invalidAndBacktrack() {
    const before = await this.state();
    for (const a of before.board.keys()) for (const b of edges[a]) for (const c of edges[b]) {
      const path = [a,b,c];
      const word = path.map(i => tileText(before.board[i])).join('');
      if (a===c || word.length!==3 || model().dictionary.has(word)) continue;
      await this.drag([...path, b]);
      assert.deepEqual((await this.state()).selected,[a,b]);
      await this.clear();
      await this.drag(path);
      assert.deepEqual((await this.state()).selected,path);
      await this.press('#control-submit');
      const feedback = await this.page.locator('.toast').textContent();
      assert.match(feedback,/woordenboek/);
      assert.deepEqual(boardFingerprint(await this.state()),boardFingerprint(before));
      await this.onEvent('invalid', {word, path, backtrack:[a,b,c,b], feedback});
      await this.clear();
      return;
    }
    throw Error('No invalid three-letter word available');
  }
  async playWord(choice) {
    const before = await this.state();
    const {path, word} = choice ?? words(before).at(-1) ?? {};
    assert.ok(path, 'No valid word available');
    await this.drag(path);
    // The 1.x JS edition also supports explicit submission of selected words.
    if ((await this.state()).moves===before.moves) {
      assert.deepEqual((await this.state()).selected, path, 'Drag path changed');
      await this.press('#control-submit');
    }
    const s = await this.state();
    assert.equal(s.moves,before.moves+1);
    assert.equal(s.history[0].word,word);
    assert.ok(s.score>before.score);
    const result = {word,path,score:s.score,points:s.score-before.score,level:s.level,
      bonus:s.history[0].bonus,bonusWord:s.bonusWord,mode:s.mode,
      used:path.map(i=>before.board[i].type), fire:s.board.filter(t=>t.type==='fire').length,
      gems:s.board.filter(t=>['gold','sapphire','diamond'].includes(t.type)).length,
      gameOver:s.gameOver};
    await this.onEvent('word',result);
    if (s.level>before.level && !s.gameOver) await this.book(false);
    return result;
  }
  async book(gameOver) {
    await this.page.locator('.book #continue:enabled').waitFor({timeout:30000});
    assert.equal(await this.page.locator('.book.game-over').count(),Number(gameOver));
    await this.onEvent(gameOver?'game-over':'level-up', {score:(await this.state()).score});
    await this.press('#continue');
    if (await this.page.locator('#okay').isVisible()) await this.press('#okay');
  }
  async shuffle() {
    await this.drag([0]);
    await this.clear();
    const start = await this.state();
    await this.press('#control-scramble');
    const s = await this.state();
    assert.equal(s.shuffleCount,start.shuffleCount+1);
    assert.ok(s.board.some(t=>t.type==='fire'));
    await this.onEvent('shuffle',{count:s.shuffleCount,fire:s.board.filter(t=>t.type==='fire').length});
  }
}
