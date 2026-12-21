import './style.css';
import {boardButton} from './tap.js';
import {BookwormEngine,LETTER_VALUES} from './engine.js';
import {SelectionGesture} from './selection.js';
import {Renderer,tilePosition} from './renderer.js';
import {PORTRAIT,usePortrait,boardToPortrait,portraitToBoard,fitStage,backingScale} from './layout.js';
import {AudioManager} from './audio.js';
import {LIBRARY_KEY,loadLibrary,saveLibrary,libraryProblem,damagedData,recoverLibrary,addProfile,removeProfile,recordScore} from './storage.js';
import {decorateDialog,drawBook} from './dialog-art.js';
import {validateSave,serializeBackup,parseBackup,mergeBackup,readClassicLibrary} from './backup.js';
import {importNativeSave,exportNativeSave,importNativeRegistry,exportNativeRegistry} from './native-save.js';

import {readJSON} from './download.js';
const game=document.querySelector('#game'), controls=document.querySelector('#controls'), layer=document.querySelector('#dialog-layer'), announcer=document.querySelector('#announcer');
const library=loadLibrary(undefined,readClassicLibrary), audio=new AudioManager(library.settings);
const surface=document.createElement('canvas');surface.width=1280;surface.height=960;
const renderer=new Renderer(surface),display=document.querySelector('#screen'),displayContext=display.getContext('2d');
let portrait=false,stage={width:640,height:480,scale:1},helpTab=-1,tutorialReturn=null,helpWasFirst=false,scoreData=null,animationUntil=0;
let gameTime=performance.now(),pendingLevel=false,pendingGameOver=null,scheduledSounds=[],pendingStartVoice=null,hintPending=false,shuffleHintAt=null,pendingRewardVoice=null,lastInputPoint=null;
let dictionary,strings,engine=null,screen='title',hover='',highlight='',modal=null,drag=null,lastTime=performance.now(),lastSave=0,toastTimer=null,scoreMode='classic',scoreTab='score',visible=true,finishRecorded=false;
const profile=()=>library.profiles.find(p=>p.id===library.active);
const hintsEnabled=()=>profile()?.showHints??library.settings.hints;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format=n=>Number(n||0).toLocaleString('nl-NL');
const duration=n=>`${Math.floor((n||0)/60000)}:${String(Math.floor((n||0)/1000)%60).padStart(2,'0')}`;
function announce(text){announcer.textContent=text}
function toast(text){game.querySelector('.toast')?.remove();clearTimeout(toastTimer);const el=document.createElement('div');el.className='toast';el.textContent=text;game.append(el);toastTimer=setTimeout(()=>el.remove(),3500);announce(text)}
function captureGame(){
  if(engine&&profile()&&!engine.state.gameOver)profile().saves[engine.state.mode]=engine.serialize();
}
function persist(){captureGame();save()}
function save(candidate=library){
  if(saveLibrary(library,undefined,candidate))return true;
  const problem=libraryProblem(library);
  if(problem==='changed'){
    if(screen!=='title')queueMicrotask(showConflict);
  }else if(problem!=='damaged'){
    toast('Je browser kan het spel niet bewaren. Controleer de beschikbare opslagruimte.');
  }
  return false;
}
function showConflict(){
  if(modal?.locked || libraryProblem(library)!=='changed')return;
  captureGame();
  dialog('ANDER VENSTER',`<p role="alert">Je opgeslagen gegevens zijn in een ander venster gewijzigd. Dit venster slaat niets meer op. Bewaar zo nodig eerst een kopie van je spel en laad de pagina opnieuw.</p>
    <div class="buttons"><button id="save-copy">Kopie bewaren</button><button id="save-reload">Opnieuw laden</button></div>`);
  modal.locked=true;
  button('save-copy',()=>download(serializeBackup(library),'Bookworm-kopie.json','application/json'));
  button('save-reload',()=>location.reload());
}
function showDamagedData(){
  dialog('LADEN MISLUKT',`<p role="alert">Je spelersgegevens zijn onleesbaar. Ze zijn niet overschreven. Bewaar een kopie voordat je opnieuw begint.</p>
    <div class="buttons"><button id="save-copy">Kopie bewaren</button><button id="save-reset">Opnieuw beginnen</button><button id="back">Terug</button></div>`);
  button('save-copy',()=>download(damagedData(library),'Bookworm-herstel.json','application/json'));
  button('back',closeDialog);
  button('save-reset',()=>confirm('OPNIEUW BEGINNEN?', 'Alle spelers, spellen en scores van deze versie worden verwijderd. Weet je het zeker?',()=>{
    if(recoverLibrary(library)){location.reload();return}
    if(libraryProblem(library)==='changed')showConflict();
    else toast('Je gegevens konden niet worden vervangen.');
  },showDamagedData));
}
addEventListener('storage',event=>{
  if((event.key===LIBRARY_KEY || event.key===null) && screen!=='title')showConflict();
});
function queueSounds(events=[]){for(const event of events){scheduledSounds.push({...event,time:gameTime+(event.delay??0)});audio.loadEffect(event.name)?.catch(()=>{})}}
function animateBoard(removed=[],events=[]){renderer.setTime?.(gameTime);const animation=renderer.animateBoard(engine.state.board,removed,events);animationUntil=Math.max(animationUntil,gameTime+(animation?.duration??0));queueSounds(animation?.sounds);return animation}
function voice(name,delay=0){if(delay)queueSounds([{name:'lex_'+name,delay}]);else audio.effect('lex_'+name);renderer.reactVoice('lex_'+name,gameTime+delay)}
function resize(){
  const viewport=window.visualViewport,padding=getComputedStyle(document.body),left=parseFloat(padding.paddingLeft)||0,right=parseFloat(padding.paddingRight)||0,top=parseFloat(padding.paddingTop)||0,bottom=parseFloat(padding.paddingBottom)||0;
  const w=(viewport?.width??innerWidth)-left-right,h=(viewport?.height??innerHeight)-top-bottom;
  const old=portrait;portrait=usePortrait(w,h,screen);stage=fitStage(w,h,portrait,screen);
  if(portrait&&layer.querySelector('input[type=text]:focus'))stage.scale=w/stage.width;
  game.style.width=stage.width+'px';game.style.height=stage.height+'px';game.style.left=((viewport?.offsetLeft??0)+left+w/2)+'px';game.style.top=((viewport?.offsetTop??0)+top+h/2)+'px';game.style.transform=`translate(-50%,-50%) scale(${stage.scale})`;
  game.classList.toggle('portrait',portrait);
  const factor=backingScale(portrait,stage.scale,navigator.maxTouchPoints);
  if(surface.width!==640*factor){
    surface.width=640*factor;
    surface.height=480*factor;
  }
  display.width=stage.width*factor;
  display.height=stage.height*factor;
  if(old!==portrait&&dictionary)syncControls(false);
}
resize();addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);window.visualViewport?.addEventListener('scroll',resize);
function makeHit(id,label,x,y,w,h,action){
  const el=document.createElement('button');
  el.className='hit';el.id='control-'+id;el.setAttribute('aria-label',label);el.title=label;
  Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
  if(screen==='board'&&!id.startsWith('tile-')){
    // The Dutch game clicks on the press. The word sound follows on release.
    const onPress=id==='submit'?()=>{
      if(canSelect()&&engine.preview().valid)audio.effect('buttonclick');
    }:undefined;
    boardButton(el,action,onPress);
  }else el.addEventListener('click',action);
  el.addEventListener('pointerenter',()=>{hover=id;if(id==='scramble')renderer.setLexHover?.(true)});
  el.addEventListener('pointerleave',()=>{hover='';if(id==='scramble')renderer.setLexHover?.(false)});
  controls.append(el);return el
}
function syncControls(updateLayout=true){
  if(updateLayout)resize();
  controls.replaceChildren();
  if(screen==='title'){makeHit('start','Klik hier om te spelen',0,0,stage.width,stage.height,enterMenu);return}
  if(screen==='menu'){
    const menuHit=(id,label,x,y,w,h,fn)=>makeHit(id,label,portrait?x*420/640:x,portrait?120+y*420/640:y,portrait?w*420/640:w,portrait?h*420/640:h,fn);
    menuHit('classic','Klassiek spel',321,35,319,99,()=>chooseMode('classic'));
    menuHit('action','Actiespel',280,135,360,94,()=>chooseMode('action'));
    menuHit('hall','High Scores',289,230,351,113,()=>showScores());
    menuHit('quit','Spel stoppen',270,346,370,117,quit);
    if(profile())menuHit('profiles','Andere speler kiezen',17,119,249,114,showProfiles);
  }
  if(screen==='scores'){
    makeHit('score-continue','Klik om verder te gaan',portrait?40:167,portrait?550:424,portrait?340:305,portrait?50:51,()=>{audio.effect('buttonclick');screen='menu';engine=null;audio.playMusic('menu');syncControls()});
    const text=document.createElement('div');text.className='sr-only';text.innerHTML=Object.entries(scoreData??{}).map(([kind,entries])=>`<h2>${{classic:'Klassiek',action:'Actie',best:'Beste woorden',longest:'Langste woorden'}[kind]}</h2><ol>${entries.map(entry=>`<li>${esc(entry.name)}: ${kind==='best'?`${esc(entry.bestWord.word)}, ${entry.bestWord.score} punten`:kind==='longest'?`${esc(entry.longestWord.word)}, ${entry.longestWord.word.length} letters`:`${entry.score} punten`}</li>`).join('')}</ol>`).join('');controls.append(text);
  }
  if(screen==='tutorial'){
    if(portrait){const topic=document.createElement('select');topic.id='help-topic';topic.className='help-topic';topic.setAttribute('aria-label','Meer hulp');topic.innerHTML='<option value="-1">Meer hulp…</option>'+strings.HELP_BUTTON_NAMES.map((name,i)=>`<option value="${i}">${esc(name)}</option>`).join('');topic.value=String(helpTab);topic.onchange=()=>{helpTab=Number(topic.value);audio.effect('buttonclick');syncTutorialText()};controls.append(topic)}else strings.HELP_BUTTON_NAMES.forEach((name,i)=>makeHit('help-'+i,name,76,282+i*18,110,18,()=>{helpTab=i;audio.effect('buttonclick');syncTutorialText()}));
    makeHit('help-continue','Klik hier om door te gaan',portrait?15:180,portrait?677:422,portrait?390:280,portrait?50:55,finishTutorial);
    const label=document.createElement('label');label.className='tutorial-check';label.innerHTML='<input type="checkbox" id="hide-tutorial">Laat dit scherm niet meer zien.';controls.append(label);
    label.querySelector('input').checked=Boolean(profile()?.hideTutorial);label.querySelector('input').onchange=e=>{profile().hideTutorial=e.target.checked;save()};
    const accessible=document.createElement('div');accessible.id='tutorial-text';accessible.className='sr-only';controls.append(accessible);syncTutorialText();
  }
  if(screen==='board'&&engine){
    if(portrait){
      makeHit('submit','Voer woord in (Enter)',286,44,134,56,submit);
      makeHit('options','Opties en pauze',0,106,105,48,showOptions);
      makeHit('scramble','Klik op Lex om letters te schudden',105,106,105,48,confirmScramble);
      makeHit('clear','Selectie wissen',210,106,105,48,()=>{engine.clearSelection();syncTiles()});
      makeHit('leave','Spel opslaan en terug naar menu',315,106,105,48,leaveGame);
    }else{
      makeHit('submit','Voer woord in (Enter)',7,100,207,32,submit);
      makeHit('options','Opties en pauze',7,184,207,33,showOptions);
      makeHit('scramble','Klik op Lex om letters te schudden',45,217,113,179,confirmScramble);
      makeHit('leave','Spel opslaan en terug naar menu',7,447,207,30,leaveGame);
    }
    const grid=document.createElement('div');grid.setAttribute('role','group');grid.setAttribute('aria-label','Letterveld');controls.append(grid);
    engine.state.board.forEach((tile,i)=>{const raw=tilePosition(i),p=portrait?boardToPortrait(raw.x,raw.y):raw;const size=portrait?57*PORTRAIT.boardScale:57;const el=makeHit('tile-'+i,`${tile.letter}, ${tile.value??LETTER_VALUES[tile.letter]??1} punten${tile.type==='normal'?'':', '+tile.type}`,p.x,p.y,size,size,event=>{if(event.detail===0){if(engine.state.selected.at(-1)===i&&engine.preview().valid)submit();else select(i)}});el.classList.add('tile-hit');el.dataset.tile=i;el.setAttribute('aria-pressed',String(engine.state.selected.includes(i)));grid.append(el)});
  }
}
function syncTiles(){for(const el of controls.querySelectorAll('[data-tile]')){const i=Number(el.dataset.tile),tile=engine.state.board[i];el.setAttribute('aria-label',`${tile.letter}, ${tile.value??LETTER_VALUES[tile.letter]??1} punten${tile.type==='normal'?'':', '+({fire:'brandend',green:'groen',gold:'goud',sapphire:'saffier',diamond:'diamant'}[tile.type]??tile.type)}`);el.setAttribute('aria-pressed',String(engine.state.selected.includes(i)));el.title=el.getAttribute('aria-label')}const p=engine.preview();document.querySelector('#control-submit')?.setAttribute('aria-label',p.valid?`Voer ${p.word} in voor ${p.score} punten`:'Voer woord in (Enter)')}
async function fullscreen(enabled){library.settings.fullscreen=enabled;save();try{if(window.desktop)await window.desktop.setFullscreen(enabled);else if(enabled&&!document.fullscreenElement)await document.documentElement.requestFullscreen();else if(!enabled&&document.fullscreenElement)await document.exitFullscreen()}catch{/* Browsers may require another user gesture; the game still fills its viewport. */}}
async function enterMenu(){
  const problem=libraryProblem(library);
  if(problem==='changed')return showConflict();
  if(problem==='damaged')return showDamagedData();
  if(problem)toast('Je gegevens zijn niet opgeslagen. Bewaar een back-up voordat je afsluit.');
  await audio.unlock();if(library.settings.fullscreen)await fullscreen(true);screen='menu';engine=null;audio.playMusic('menu');syncControls();if(!profile())newProfile()}
function dialog(title,html,{wide=false,onClose=null}={}){
  const previousFocus=document.activeElement;modal={title,onClose,previousFocus};cancelDrag();layer.innerHTML=`<section class="dialog${wide?' wide':''}" role="dialog" aria-modal="true" aria-labelledby="dialog-title" tabindex="-1"><h1 id="dialog-title">${esc(title)}</h1>${html}</section>`;
  controls.inert=true;queueMicrotask(()=>{const panel=layer.querySelector('.dialog');if(panel)decorateDialog(panel,renderer);(layer.querySelector('input[type=text],button:not(:disabled),[tabindex="0"]')??panel)?.focus()});
  return layer.querySelector('.dialog');
}
function closeDialog(){const m=modal;if(m?.book)renderer.setLexTarget(60,210);modal=null;layer.replaceChildren();controls.inert=false;m?.previousFocus?.focus();lastTime=performance.now();m?.onClose?.()}
function button(id,handler){layer.querySelector('#'+id)?.addEventListener('click',()=>{audio.effect('buttonclick');handler()})}
function confirm(title,text,yes,no=closeDialog,yesLabel='JA',noLabel='NEE'){dialog(title,`<p>${esc(text).replaceAll('\n','<br>')}</p><div class="buttons"><button id="yes">${esc(yesLabel)}</button><button id="no">${esc(noLabel)}</button></div>`);button('yes',yes);button('no',no)}
function newProfile(returnTo=()=>{}){dialog('NIEUWE GEBRUIKER',`<p>Voer een naam in om je highscores en lopende spellen te bewaren.</p><form id="profile-form"><label for="player-name">Voer uw naam in:</label><input id="player-name" type="text" spellcheck="false" autocorrect="off" autocapitalize="off" maxlength="24" autocomplete="off" required><div class="error" id="name-error" role="alert"></div><div class="buttons"><button type="submit">OK</button>${library.profiles.length?'<button type="button" id="cancel">Annuleer</button>':''}</div></form>`);layer.querySelector('form').onsubmit=e=>{e.preventDefault();try{addProfile(library,layer.querySelector('input').value);save();closeDialog();syncControls();audio.effect('lex_welcome');returnTo()}catch(error){layer.querySelector('#name-error').textContent=error.message}};button('cancel',showProfiles)}
function showProfiles(){
  dialog('WIE BEN JE?',`<div class="profile-list">${library.profiles.map(p=>`<div class="profile-row"><button data-profile="${esc(p.id)}">${esc(p.name)}${p.id===library.active?' ✓':''}</button><button data-delete="${esc(p.id)}" aria-label="Verwijder ${esc(p.name)}">×</button></div>`).join('')}</div><div class="buttons"><button id="new">Nieuwe gebruiker</button><button id="back">Terug</button></div><div class="export-row"><button id="backup">Bewaren / importeren</button></div>`);
  for(const el of layer.querySelectorAll('[data-profile]'))el.onclick=()=>{library.active=el.dataset.profile;save();closeDialog();syncControls()};
  for(const el of layer.querySelectorAll('[data-delete]'))el.onclick=()=>{const p=library.profiles.find(p=>p.id===el.dataset.delete);confirm('WIE VERWIJDEREN?',`Wil je '${p.name}' permanent verwijderen? Zijn opgeslagen spellen worden ook verwijderd.`,()=>{removeProfile(library,p.id);save();syncControls();library.profiles.length?showProfiles():newProfile()},showProfiles)};
  button('new',()=>newProfile());button('back',closeDialog);button('backup',showBackup);
}
function download(data,name,type='application/octet-stream'){
  const url=URL.createObjectURL(new Blob([data],{type})),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function showBackup(){
  persist();const saves=profile()?.saves??{},classic=readClassicLibrary();
  dialog('BEWAREN / IMPORTEREN',`<p>Neem je spelers, opgeslagen spellen en scores mee naar een ander apparaat.</p><div class="backup-actions"><button id="export-backup">Back-up bewaren</button><button id="import-backup">Bestand importeren</button>${classic?'<button id="import-classic">Uit Classic importeren</button>':''}<button id="export-registry">Spelers en scores (.reg)</button></div><input id="import-file" type="file" accept=".json,.dat,.reg" hidden><p class="small">Importeer een back-up, een origineel classic.dat / action.dat of een registerbestand met spelers en scores.</p>${Object.keys(saves).length?'<p>Voor het oorspronkelijke spel bewaren:</p><div class="backup-actions">'+['classic','action'].filter(mode=>saves[mode]).map(mode=>`<button id="native-${mode}">${mode==='classic'?'Klassiek':'Actie'} (.dat)</button>`).join('')+'</div>':''}<div class="buttons"><button id="back">TERUG</button></div>`);
  button('export-backup',()=>download(serializeBackup(library),'Bookworm-back-up.json','application/json'));
  button('export-registry',()=>{try{download(exportNativeRegistry(library),'Bookworm-spelers.reg')}catch(error){toast(error.message)}});
  button('import-classic',()=>previewImport(classic));
  button('import-backup',()=>layer.querySelector('#import-file').click());
  layer.querySelector('#import-file').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;try{
    if(file.size>10*1024*1024)throw new Error('Dit bestand is te groot. Kies een Bookworm-bestand van maximaal 10 MB.');
    const bytes=new Uint8Array(await file.arrayBuffer());let incoming,warnings=[],native=false;
    if(/\.dat$/i.test(file.name)){
      const result=importNativeSave(bytes,{dictionary,profileName:profile()?.name||'Geïmporteerd'});if(result.state.gameOver)throw new Error('Dit opgeslagen spel is al afgelopen. Kies een lopend spel om verder te spelen.');native=true;warnings=result.warnings??[];
      incoming={version:1,active:'native',profiles:[{id:'native',name:result.profileName,saves:{[result.mode]:result.state},hints:[],tutorialSeen:true,hideTutorial:true}],scores:[],settings:{}};
    }else{
      const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';const text=new TextDecoder(encoding).decode(bytes);
      if(/\.reg$/i.test(file.name)){
        const result=importNativeRegistry(text);warnings=result.warnings??[];
        incoming={version:1,profiles:result.profiles.map((p,i)=>({id:`registry-${i}`,name:p.name,saves:{},hints:[],hideTutorial:p.hideTutorial,tutorialSeen:p.hideTutorial,showHints:p.showHints})),scores:result.scores??[],settings:result.settings??{}};
        incoming.active=incoming.profiles.find(p=>p.name===result.activeName)?.id??incoming.profiles[0]?.id??null;for(const score of incoming.scores)score.profileId=incoming.profiles.find(p=>p.name===score.name)?.id;
      }else incoming=parseBackup(text,dictionary);
    }
    if(!incoming.profiles.length&&!incoming.scores.length)throw new Error('Dit bestand bevat geen Bookworm-spelers of scores.');
    previewImport(incoming,{native,warnings});
  }catch(error){dialog('IMPORTEREN MISLUKT',`<p role="alert">${esc(error.message)}</p><div class="buttons"><button id="back">TERUG</button></div>`);button('back',showBackup)}};
  for(const mode of ['classic','action'])button('native-'+mode,()=>{try{download(exportNativeSave(saves[mode],{dictionary}),mode+'.dat');toast('Het originele opgeslagen spel is als nieuw bestand bewaard.')}catch(error){toast(error.message)}});
  button('back',showProfiles);
}
function previewImport(incoming,{native=false,warnings=[]}={}){
  dialog('IMPORTEREN',`${native?'<label for="import-name">Naam van de speler</label><input id="import-name" type="text" spellcheck="false" autocorrect="off" autocapitalize="off" maxlength="24" value="'+esc(incoming.profiles[0].name)+'">':''}<div class="backup-summary">${incoming.profiles.map(p=>`<p><strong>${esc(p.name)}</strong>${Object.entries(p.saves??{}).map(([mode,s])=>`<br>${mode==='classic'?'Klassiek':'Actie'}: ${format(s.score)} punten, level ${s.level}`).join('')}</p>`).join('')}<p>${incoming.scores?.length??0} high scores</p></div><p class="small">Spelers worden als nieuwe kopieën toegevoegd. Bestaande spellen blijven bewaard.</p>${warnings.map(w=>`<p class="small">${esc(w)}</p>`).join('')}<label class="check small"><input id="import-settings" type="checkbox">Instellingen overnemen</label><div class="buttons"><button id="import-confirm">IMPORTEREN</button><button id="back">ANNULEER</button></div>`);
  button('import-confirm',()=>{
    if(native){const name=layer.querySelector('#import-name').value.trim();if(!name){layer.querySelector('#import-name').focus();return}incoming.profiles[0].name=name}
    const applySettings=layer.querySelector('#import-settings').checked,merged=structuredClone(library),result=mergeBackup(merged,incoming,{settings:applySettings});if(!save(merged))return;Object.assign(library.settings,merged.settings);merged.settings=library.settings;Object.assign(library,merged);audio.update();game.classList.toggle('custom-cursor',library.settings.cursor);if(applySettings)fullscreen(library.settings.fullscreen);closeDialog();syncControls();toast(`${result.profiles} speler(s) en ${result.scores} scores geïmporteerd.`);
  });button('back',showBackup);
}
function chooseMode(mode){audio.effect('buttonclick');if(!profile()){newProfile(()=>chooseMode(mode));return}if(Object.hasOwn(profile().saves,mode)){confirm('VERDER?',strings.CONTINUE_QUESTION_TEXT,()=>startGame(mode,true),()=>confirm('NIEUW SPEL?', 'Je opgeslagen spel wordt vervangen. Wil je een nieuw spel beginnen?',()=>startGame(mode,false),closeDialog),'VERDER','NIEUW SPEL')}else startGame(mode,false)}
function startGame(mode,resume){
  closeDialog();
  try{
    const saved=profile().saves[mode];
    if(resume && !saved)throw Error('Ongeldig opgeslagen spel');
    const state=resume?validateSave(saved,[]):undefined;
    if(state && state.mode!==mode)throw Error('Verkeerd speltype');
    engine=new BookwormEngine({dictionary,mode,state});
  }catch{
    const message=resume
      ? 'Je opgeslagen spel kan niet worden geopend. Het blijft bewaard. Kies alleen een nieuw spel als je het wilt vervangen.'
      : 'Het spel kan niet worden gestart. Je gegevens zijn niet gewijzigd.';
    confirm('LADEN MISLUKT',message,closeDialog,showBackup,'TERUG','BACK-UP');
    return;
  }
  screen='board';finishRecorded=false;pendingLevel=false;pendingGameOver=null;scheduledSounds=[];hintPending=false;shuffleHintAt=null;pendingRewardVoice=null;lastInputPoint=null;audio.stopEffects();animationUntil=gameTime;renderer.resetGame();renderer.setHoverText(strings.CLICK_SCRAMBLE_WARNING.replace('%s',profile().name));animateBoard();updateMusic();pendingStartVoice=resume?'letsgo':'getready';syncControls();persist();
  if(!resume&&!profile().hideTutorial)showTutorial(true);
  else if(!profile().tutorialSeen)showTutorial(true);
  else{voice(pendingStartVoice);pendingStartVoice=null}
}
function canSelect(){return !modal&&engine&&!engine.state.gameOver&&gameTime>=animationUntil&&!pendingLevel;}
function selectionSound(slot){
  if(slot===13)audio.effect('nextselect');
  if(slot===15)audio.effect('bonuscomplete');
}
function updateSelection(change){
  const before=engine.state.selected.join(',');change();
  if(engine.state.selected.join(',')===before)return;
  const preview=engine.preview();
  syncTiles();announce(preview.word+(preview.valid?`, ${preview.score} punten`:''));
}
function select(i){if(canSelect())updateSelection(()=>engine.select(i,{onSound:selectionSound}));}
function afterChange(result){
  const events=result.events??[],animation=(result.removed?.length||events.some(event=>event.type!=='countdown'))?animateBoard(result.removed??[],events):null;syncTiles();persist();
  for(const event of events){if(event.type==='burn')queueSounds([{name:'tileburn',volume:.5,delay:200}]);if(event.type==='fire')audio.effect('flametile',.6);if(event.type==='countdown'){renderer.showCountdown?.(event.seconds);audio.effect('warning');announce(`Vuur alarm! Nog ${event.seconds} seconden.`)}}
  if(result.gameOver||engine.state.gameOver){finishGame();return}
  if(['gold','sapphire','diamond'].includes(result.reward))pendingRewardVoice=result.reward;
  if(result.levelUp){pendingLevel=true;updateMusic();return}
  hintPending=true;updateMusic();
}
function submit(){
  if(modal||!engine||engine.state.gameOver||gameTime<animationUntil||pendingLevel)return;
  const before=engine.preview(),selectedTile=tilePosition(engine.state.selected.at(-1)??0),scorePoint=lastInputPoint??{x:selectedTile.x+28,y:selectedTile.y+28},result=engine.submit();if(!result.ok){audio.effect('bad');toast(before.word.length<3?'Maak een woord met ten minste 3 letters.':'Dat woord staat niet in het woordenboek.');return}
  renderer.message={time:gameTime,score:result.score,...scorePoint};audio.effect(result.removed?.some(t=>t.type==='fire')?'redtilecleared':'wordcomplete');
  queueSounds(Array.from({length:result.word.length},(_,i)=>({name:'up'+(Math.min(i,7)+1),delay:200+i*100})));
  if(result.reward)audio.effect('goldtile');if(result.superBonus)audio.effect('spinsuperbonus');
  if(result.bonus){audio.effect('bonusword');renderer.showBonus(result.bonus,strings.X_BONUS.replace('%d',result.bonus),gameTime)}
  announce(`${result.word}: ${result.score} punten. Totaal ${engine.state.score}.`);afterChange(result);
}
function confirmScramble(){
  if(!engine||modal||engine.state.gameOver||gameTime<animationUntil||pendingLevel)return;
  const result=engine.scramble();if(!result.ok){audio.effect('buzzer');dialog('KAN NIET SCHUDDEN!',`<p>${esc(result.reason==='would-lose'?strings.CANT_SCRAMBLE_TEXT_2:strings.CANT_SCRAMBLE_TEXT_1)}</p><div class="buttons"><button id="back">OK</button></div>`);button('back',closeDialog);return}
  audio.effect('lex_scramble');renderer.react('scramble');animationUntil=gameTime+1000;shuffleHintAt=gameTime+1000;afterChange(result);
}
function leaveGame(){confirm('SPEL STOPPEN?',strings.LEAVE_GAME_QUESTION_TEXT,()=>{persist();closeDialog();audio.stopEffects();engine=null;screen='menu';audio.playMusic('menu');syncControls()})}
function quit(){confirm('AFSLUITEN?',strings.QUIT_BOOKWORM_TEXT+(engine?'\n'+strings.QUIT_BOOKWORM_TEXT_ADD:''),()=>{persist();closeDialog();if(window.desktop)window.desktop.quit();else{screen='title';engine=null;audio.pause();syncControls();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}})}
function showOptions(){
  if(!engine||engine.state.gameOver)return;
  dialog('OPTIES',`<label class="setting"><span class="bitmap-label">Muziek</span><input aria-label="Muziekvolume" id="music" type="range" min="0" max="100" value="${Math.round(library.settings.music*100)}"></label><label class="setting"><span class="bitmap-label">Geluidseffecten</span><input aria-label="Volume geluidseffecten" id="sound" type="range" min="0" max="100" value="${Math.round(library.settings.sound*100)}"></label><br><label class="check"><input id="fullscreen" type="checkbox" ${library.settings.fullscreen?'checked':''}><span class="bitmap-label">Volledig scherm</span></label><label class="check"><input id="cursor" type="checkbox" ${library.settings.cursor?'checked':''}><span class="bitmap-label">Aangepaste muiscursor</span></label><label class="check"><input id="hints" type="checkbox" ${hintsEnabled()?'checked':''}><span class="bitmap-label">Hints tonen</span></label><div class="two"><button id="help">Hulp</button><button id="credits">Credits</button></div><div class="buttons"><button id="return">TERUG NAAR SPEL</button></div>`);
  layer.querySelector('.dialog').classList.add('options-dialog');
  for(const key of ['music','sound'])layer.querySelector('#'+key).oninput=e=>{library.settings[key]=Number(e.target.value)/100;audio.update();save()};
  layer.querySelector('#sound').onchange=()=>audio.effect('buttonclick');
  layer.querySelector('#fullscreen').onchange=e=>fullscreen(e.target.checked);
  layer.querySelector('#cursor').onchange=e=>{library.settings.cursor=e.target.checked;game.classList.toggle('custom-cursor',e.target.checked);save()};
  layer.querySelector('#hints').onchange=e=>{profile().showHints=e.target.checked;save()};
  button('help',()=>showHelp(0));button('credits',showCredits);button('return',closeDialog);
}
function syncTutorialText(){const el=document.querySelector('#tutorial-text');if(el)el.textContent=strings.HELP_TEXTS.join(' ')+(helpTab>=0?' '+strings.HELP_BUTTON_TEXTS[helpTab]:' '+strings.CLICK_MORE_HELP)}
function showTutorial(first=false){closeDialog();helpWasFirst=first;tutorialReturn=first?'board':'options';helpTab=-1;screen='tutorial';syncControls();announce('Speelwijze. '+strings.HELP_TEXTS.join(' '))}
function finishTutorial(){audio.effect('buttonclick');profile().tutorialSeen=true;save();screen='board';syncControls();lastTime=performance.now();animateBoard();if(pendingStartVoice){voice(pendingStartVoice);pendingStartVoice=null}if(tutorialReturn==='options')showOptions();else if(hintsEnabled()&&!profile().hints.includes('basics')){profile().hints.push('basics');save()}}
function showHelp(){showTutorial(false)}
function showCredits(){dialog('CREDITS',`<div class="credits"><p><strong>Bookworm Deluxe</strong><br>© 2002–2004 PopCap Games<br>Nederlandse versie: Zylom</p><p><strong>Spelontwerp</strong><br>Jason Kapalka</p><p><strong>Programmeerwerk</strong><br>Nick Newhard · Brian Fiete</p><p><strong>Grafisch design</strong><br>Tysen Henderson · Gary Clair</p><p><strong>Muziek</strong><br>Skaven / Peter Hajba</p><p><strong>Business</strong><br>Don Walters · John Vechey</p><p>Dank aan alle testers en spelers!</p><p class="small">Web- en desktopport van de Nederlandse editie. Originele afbeeldingen, muziek, geluiden en woordenlijsten uit de aangeleverde installatie.</p></div><div class="buttons"><button id="back">TERUG</button></div>`);button('back',showOptions)}
function showHint(id,title,text){if(!hintsEnabled()||profile().hints.includes(id))return false;profile().hints.push(id);save();dialog(title,`<p>${esc(text).replaceAll('\n','<br>')}</p><label class="check small"><input id="no-hints" type="checkbox">Hints uitschakelen</label><div class="buttons"><button id="okay">OK</button></div>`);button('okay',()=>{if(layer.querySelector('#no-hints').checked)profile().showHints=false;save();closeDialog()});return true}
function maybeHint(){
  if(modal||!engine||!hintsEnabled())return;
  const board=engine.state.board;
  const hints=[['danger',10,board.some((t,i)=>t.type==='fire'&&tilePosition(i).row===(tilePosition(i).column%2?7:6))],['fire',1,board.some(t=>t.type==='fire')],['green',2,board.some(t=>t.type==='green')],['gold',3,board.some(t=>t.type==='gold')],['bonus',9,Boolean(engine.state.bonusWord)]];
  for(const [id,n,condition] of hints)if(condition&&showHint(id,strings.HINT_DIALOG_TITLES[n],strings.HINT_DIALOG_TEXTS[n]))break;
}
function bookDialog(gameOver){
  const s=engine.state,stats=gameOver?s:s.completedLevelStats??s;dialog(gameOver?'GAME OVER':'VOLGENDE LEVEL!',`<canvas class="book-art"></canvas><div class="sr-only">${esc(strings.BEST_WORD)} ${esc(stats.bestWord?.word||'-')}, ${format(stats.bestWord?.score)} punten. ${esc(strings.LONGEST_WORD)} ${esc(stats.longestWord?.word||'-')}. ${esc(strings.YOUR_RANK)} ${esc(rankName())}. ${format(s.score)} punten.</div><div class="buttons"><button id="continue" class="book-continue">KLIK HIER OM DOOR TE GAAN</button></div>`);
  modal.book=true;renderer.setLexTarget(34,204);const panel=layer.querySelector('.dialog');panel.classList.add('book');if(gameOver)panel.classList.add('game-over');const next=panel.querySelector('#continue');next.disabled=true;drawBook(panel.querySelector('canvas'),renderer,s,strings,{gameOver,onReady:()=>{next.disabled=false;if(document.activeElement===panel)next.focus()}});
  button('continue',()=>{if(gameOver)showScores();else{closeDialog();maybeHint()}});
}
function rankName(){const n=engine?.state.rankIndex??Math.min(31,(engine?.state.level??1)-1);return strings.RANK_NAMES[n]??strings.RANK_NAMES.at(-1)}
function finishGame(){
  if(finishRecorded)return;finishRecorded=true;pendingLevel=false;delete profile().saves[engine.state.mode];recordScore(library,profile(),engine.state);save();
  pendingGameOver={started:false};
}
function advanceGameOver(){
  if(!pendingGameOver)return;
  if(!pendingGameOver.started){if(renderer.isBusy())return;const duration=renderer.beginGameOver(gameTime);pendingGameOver={started:true,until:gameTime+duration};audio.effect('gameovertone');queueSounds([{name:'screenburngameover',volume:.65,delay:10}]);audio.playMusic(engine.state.mode+'-gameover')}
  else if(gameTime>=pendingGameOver.until){pendingGameOver=null;bookDialog(true)}
}
function showScores(){
  closeDialog();audio.playMusic('scores');screen='scores';
  const all=library.scores.map(entry=>({...entry,highlight:finishRecorded&&entry.gameId===engine?.state.gameId}));
  const unique=(entries,field)=>{const seen=new Set();return entries.filter(e=>{const word=e[field]?.word;if(!word||seen.has(word))return false;seen.add(word);return true})};
  scoreData={classic:all.filter(s=>s.mode==='classic'&&!['Best','Longest'].includes(s.nativeTable)).sort((a,b)=>b.score-a.score).slice(0,10),action:all.filter(s=>s.mode==='action'&&!['Best','Longest'].includes(s.nativeTable)).sort((a,b)=>b.score-a.score).slice(0,10),best:unique([...all].sort((a,b)=>(b.bestWord?.score??0)-(a.bestWord?.score??0)),'bestWord').slice(0,3),longest:unique([...all].sort((a,b)=>(b.longestWord?.word?.length??0)-(a.longestWord?.word?.length??0)),'longestWord').slice(0,3)};
  syncControls();announce('High Scores. Klassiek en Actie, beste en langste woorden.');
}
function updateMusic(){if(!engine||engine.state.gameOver||screen!=='board')return;audio.playMusic(engine.state.mode+(engine.state.dangerActive?'-danger':''))}
function point(event){const rect=game.getBoundingClientRect();const x=(event.clientX-rect.left)*stage.width/rect.width,y=(event.clientY-rect.top)*stage.height/rect.height;return portrait?portraitToBoard(x,y):{x,y}}
function tileAt(event){const p=point(event);if(!engine)return -1;return engine.state.board.findIndex((_,i)=>{const t=tilePosition(i);return p.x>=t.x&&p.x<t.x+57&&p.y>=t.y&&p.y<t.y+57})}
function beginPointer(event,pointerId,clickCount=1){
  if(event.button!==0||event.isPrimary===false||screen!=='board'||!canSelect()||drag)return;
  lastInputPoint=point(event);const index=tileAt(event);if(index<0)return;event.preventDefault();
  drag=new SelectionGesture(engine,selectionSound);drag.pointerId=pointerId;
  updateSelection(()=>drag.begin(index,clickCount));game.setPointerCapture(pointerId);
}
// MouseEvent.detail carries the OS click count; PointerEvent.detail does not.
let mousePointerId=null;
game.addEventListener('pointerdown',event=>{
  if(event.button===2&&screen==='board'&&canSelect()){
    cancelDrag();updateSelection(()=>engine.clearSelection());return;
  }
  if(event.pointerType==='mouse')mousePointerId=event.pointerId;
  else beginPointer(event,event.pointerId);
});
game.addEventListener('mousedown',event=>{if(mousePointerId!==null)beginPointer(event,mousePointerId,event.detail);});
function cancelDrag(){
  if(!drag)return;
  const pointerId=drag.pointerId;drag.cancel();drag=null;
  if(game.hasPointerCapture(pointerId))game.releasePointerCapture(pointerId);
}
game.addEventListener('pointermove',event=>{
  if(screen==='board'&&!modal)lastInputPoint=point(event);
  if(!drag||event.pointerId!==drag.pointerId)return;
  if(!canSelect()||(event.buttons&1)===0){cancelDrag();return;}
  updateSelection(()=>drag.move(tileAt(event)));
});
game.addEventListener('pointerup',event=>{
  if(event.pointerType==='mouse')mousePointerId=null;
  if(!drag||event.pointerId!==drag.pointerId)return;
  if(!canSelect()){cancelDrag();return;}
  let action;
  updateSelection(()=>{action=drag.end(tileAt(event),anchor=>{lastInputPoint=anchor});});
  cancelDrag();
  if(action==='submit')submit();
  else if(action==='reject')audio.effect('buzzer');
});
game.addEventListener('pointercancel',event=>{if(drag?.pointerId===event.pointerId)cancelDrag();});
game.addEventListener('lostpointercapture',event=>{if(drag?.pointerId===event.pointerId)cancelDrag();});
game.addEventListener('contextmenu',event=>{event.preventDefault();if(!modal&&engine){cancelDrag();engine.clearSelection();syncTiles()}});
document.addEventListener('keydown',event=>{
  if(modal){if(event.key==='Tab'){const focusables=[...layer.querySelectorAll('button,input,[tabindex="0"]')].filter(el=>!el.disabled);if(!focusables.length)return;const first=focusables[0],last=focusables.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}}if(event.key==='Escape'){event.preventDefault();if(modal.book||modal.locked)return;if(modal.title==='OPTIES'||modal.title==='PAUZE')closeDialog();else if(!['NIEUWE GEBRUIKER','GAME OVER'].includes(modal.title))closeDialog()}return}
  if(event.key==='F11'&&!window.desktop){event.preventDefault();fullscreen(!library.settings.fullscreen);return}
  if(screen!=='board'||!engine)return;
  if(event.key==='Escape'||event.key==='Pause'){event.preventDefault();showOptions()}
  else if(event.key==='Enter'){event.preventDefault();submit()}
  else if(event.key==='Backspace'||event.key==='Delete'){event.preventDefault();engine.state.selected.pop();syncTiles()}
  else if(/^[a-z]$/i.test(event.key)){highlight=event.key.toUpperCase()}
});
document.addEventListener('keyup',()=>highlight='');
document.addEventListener('visibilitychange',()=>{visible=!document.hidden;if(!visible){persist();audio.pause();if(screen==='board'&&!modal&&!engine.state.gameOver){dialog('PAUZE','<p>Je spel is gepauzeerd.</p><div class="buttons"><button id="resume">VERDER SPELEN</button></div>');button('resume',()=>{audio.resume();closeDialog()})}}else{lastTime=performance.now();audio.resume()}});
addEventListener('beforeunload',persist);
game.classList.toggle('custom-cursor',library.settings.cursor);
window.desktop?.onFullscreenChange(value=>{library.settings.fullscreen=value;save()});
document.addEventListener('fullscreenchange',()=>{if(!window.desktop){library.settings.fullscreen=Boolean(document.fullscreenElement);save()}});
function composite(){
  const factor=surface.width/640;
  displayContext.setTransform(factor,0,0,factor,0,0);displayContext.clearRect(0,0,stage.width,stage.height);
  if(!portrait){displayContext.drawImage(surface,0,0,640,480);return}
  const c=displayContext;
  if(screen==='title'||screen==='menu'){c.fillStyle='#20170d';c.fillRect(0,0,420,664);c.drawImage(surface,0,0,1280,960,0,120,420,315);return}
  const text=(value,x,y,width,{size=16,line=20,color='#302312',center=false}={})=>{c.font=`${size}px Arial`;c.fillStyle=color;c.textAlign=center?'center':'left';let row='',yy=y;for(const word of value.split(/\s+/)){const next=row?row+' '+word:word;if(c.measureText(next).width>width&&row){c.fillText(row,x,yy);yy+=line;row=word}else row=next}if(row)c.fillText(row,x,yy);return yy};
  if(screen==='scores'){
    c.fillStyle='#5b2c10';c.fillRect(0,0,420,600);
    c.drawImage(surface,0,0,1280,200,0,0,420,66);
    c.drawImage(surface,0,200,430,640,0,66,210,313);
    c.drawImage(surface,850,200,430,640,210,66,210,313);
    c.drawImage(surface,440,140,400,345,0,380,210,181);
    c.drawImage(surface,440,470,400,350,210,380,210,181);
    c.drawImage(surface,0,840,1280,120,0,550,420,50);return;
  }
  if(screen==='tutorial'){
    c.fillStyle='#e1cca0';c.fillRect(0,0,420,730);
    c.drawImage(surface,0,0,1280,140,0,0,420,46);
    strings.HELP_TEXTS.forEach((caption,i)=>{const y=52+i*100;c.drawImage(surface,(65+i*128)*2,152,250,260,8,y,92,96);text(caption,112,y+24,296,{size:18,line:23})});
    c.fillStyle='#f0dfb8';c.fillRect(10,506,400,122);
    text(helpTab<0?'Kies een onderwerp voor meer uitleg.':strings.HELP_BUTTON_TEXTS[helpTab],21,528,378,{size:16,line:20});
    c.drawImage(surface,0,840,1280,120,0,674,420,54);return;
  }
  c.fillStyle='#312211';c.fillRect(0,0,420,664);
  const crop=(sx,sy,sw,sh,x,y,w,h)=>c.drawImage(surface,sx*2,sy*2,sw*2,sh*2,x,y,w,h);
  crop(225,0,415,480,0,176,420,480*PORTRAIT.boardScale);
  crop(55,216,125,180,0,0,80,104);
  crop(0,0,224,42,82,0,168,40);crop(0,42,224,52,252,0,168,40);
  crop(0,132,224,50,82,44,202,56);crop(0,99,224,33,286,44,134,56);
  c.fillStyle='#96551e';c.fillRect(298,53,110,37);
  c.fillStyle='#fff2ca';c.font='bold 19px Arial';c.textAlign='center';c.fillText('VOER IN',353,78);
  const labels=['OPTIES','SCHUDDEN','WISSEN','MENU'];
  for(let i=0;i<4;i++){crop(0,184,224,33,i*105,106,105,48);c.fillStyle='#a26723';c.fillRect(i*105+10,114,85,31);c.fillStyle='#ffe0a0';c.font='bold 13px Arial';c.textAlign='center';c.fillText(labels[i],i*105+52.5,134)}
  c.fillStyle='#e1bd70';c.font='bold 12px Arial';c.textAlign='center';c.fillText(engine.state.bonusWord?'BONUSWOORD: '+engine.state.bonusWord:'Verbind letters tot woorden · tik of sleep',210,169);
}
function frame(time){
  const delta=Math.min(250,time-lastTime);lastTime=time;
  if(screen==='board'&&(!modal||modal.book)&&visible){gameTime+=delta;renderer.setTime?.(gameTime);for(const sound of scheduledSounds.filter(s=>s.time<=gameTime))audio.effect(sound.name,sound.volume??1);scheduledSounds=scheduledSounds.filter(s=>s.time>gameTime);if(!modal)advanceGameOver();if(!modal&&pendingLevel&&gameTime>=animationUntil&&!renderer.isBusy?.()){pendingLevel=false;voice('levelup');bookDialog(false)}}
  if(screen==='title')renderer.title(time);else if(screen==='menu')renderer.menu(profile(),hover,time);else if(screen==='scores')renderer.scores(scoreData,time);else if(screen==='tutorial')renderer.tutorial(strings,helpTab,time);else if(engine){
    if(!modal&&visible&&!pendingLevel&&!engine.state.gameOver){
      if(gameTime>=animationUntil&&!renderer.isBusy()){if(pendingRewardVoice){const n=Math.floor(Math.random()*100),choices={gold:n<33?'verygood':n<66?'excellent':'awesome',sapphire:n<50?'fantastic':'astonishing',diamond:n<50?'incredible':'unbelievable'};voice(choices[pendingRewardVoice]);pendingRewardVoice=null}else if(shuffleHintAt!==null&&gameTime>=shuffleHintAt){shuffleHintAt=null;showHint('shuffle',strings.HINT_DIALOG_TITLES[4],strings.HINT_DIALOG_TEXTS[4])}else if(hintPending){hintPending=false;maybeHint()}}const result=modal?{}:engine.tick(delta);if(result.changed)afterChange(result);if(result.gameOver)finishGame();if(time-lastSave>5000){persist();lastSave=time}}
    renderer.board(engine.state,engine.state.selected.length ? engine.preview() : {word:''},gameTime,highlight);
  }
  composite();requestAnimationFrame(frame);
}
try{
  [dictionary,strings]=await Promise.all([readJSON('data/dictionary.json'),readJSON('data/strings-nl.json'),renderer.load()]);
  renderer.letterValues=LETTER_VALUES;if(window.desktop&&!library.settings.fullscreen)await window.desktop.setFullscreen(false);document.querySelector('#loading').remove();syncControls();requestAnimationFrame(frame);
  // A small read-only interface allows automated verification of the actual running game.
  window.bookworm=Object.freeze({getState:()=>engine?structuredClone(engine.state):null,getScreen:()=>screen,getDictionarySize:()=>dictionary.words.length});
}catch(error){console.error(error);document.querySelector('#loading').textContent='Het spel kon niet laden. Vernieuw de pagina om opnieuw te proberen.'}
