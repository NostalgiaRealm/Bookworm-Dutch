/** Original Bookworm Deluxe v3 saves. Schema and limits: docs/native-save-format.md. */
import {BookwormEngine, TILE_TYPES, indexAt, position, scoreWord, tileText, thresholdForLevel} from './engine.js';
import templateBase64 from './native-save-template.json' with {type:'json'};
const TILE_FIELDS=[[232,4],[8,8],[16,8],[24,8],[32,8],[40,4],[44,4],[48,4],[52,4],[56,1],[168,8],[192,4],[164,1],[165,1],[166,1],[176,1],[180,4],[184,4],[188,1],[236,4],[196,1],[200,4],[204,1],[208,8],[216,1],[224,8],[60,4],[64,1],[65,1],[72,8],[80,8],[88,4],[92,4],[96,1],[97,1],[100,4],[104,4],[108,4],[112,1],[120,8],[128,8],[136,4],[140,4],[144,4],[148,4],[152,1],[156,4],[160,4]];
const BEFORE_WORD=[[0x1a8,8],[0x1b0,1],[0x1b1,1],[0x1b2,1],[0x1b3,1],[0x1b4,1],[0x1b8,4],[0x1c0,8],[0x1c8,8],[0x1d0,8]];
const LEX_FIELDS=[[8,4],[12,4],[112,8],[120,8],[128,4],[132,4],[136,8],[144,8],[152,8],[160,8],[176,1],[177,1],[180,4],[184,4],[188,4],[192,4],[196,1],[197,1],[200,4]];
const TAIL_FIELDS=[[0x3c4,1],[0x3c5,1],[0x3c6,1],[0x3d0,4],[0x3d4,1],[0x3d5,1],[0x3d8,4],[0x3e0,8],[0x3e8,4],[0x3ec,1],[0x3f4,4],[0x400,4],[0x404,4],[0x408,4],[0x40c,4],[0x410,8],[0x430,1],[0x431,1],[0x434,4],[0x438,4],[0x440,8],[0x448,4],[0x44c,1],[0x450,4],[0x454,4],[0x458,4],[0x45c,4]];
const resistance={normal:1,green:2,gold:3,fire:0,sapphire:4,diamond:5};
const toBase64=bytes=>{let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text)};
const fromBase64=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
const latin=bytes=>new TextDecoder('windows-1252').decode(Uint8Array.from(bytes));
const latinBytes=text=>Uint8Array.from(String(text),c=>{const n=c.charCodeAt(0);if(n>255)throw new Error('Dit teken past niet in het oorspronkelijke bestandsformaat.');return n});
const fail=message=>{throw new Error(`Ongeldig Bookworm-bestand: ${message}`)};
function bytesOf(input){if(input instanceof ArrayBuffer)return new Uint8Array(input);if(ArrayBuffer.isView(input))return new Uint8Array(input.buffer,input.byteOffset,input.byteLength);fail('geen binaire gegevens')}
function parse(input){
 const bytes=bytesOf(input);if(bytes.length>1048576)fail('bestand te groot');const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),records=[],values={};let offset=0;
 const read=(key,size,type=size===8?'f64':size===4?'i32':size===1?'u8':'raw')=>{
  if(size<0||offset+size>bytes.length)fail('onvolledig bestand');const at=offset;offset+=size;
  const value=type==='raw'?Array.from(bytes.subarray(at,offset)):type==='f64'?view.getFloat64(at,true):type==='i32'?view.getInt32(at,true):view.getUint8(at);
  if(type==='f64'&&!Number.isFinite(value))fail('ongeldig getal');values[key]=value;records.push({key,type,value});return value;
 };
 const blob=key=>{const n=read(key+'.length',4);if(n<0||n>65536)fail('ongeldige tekenreekslengte');return read(key,n,'raw')};
 const fields=(prefix,list)=>{for(const [a,n]of list)read(`${prefix}.${a.toString(16)}`,n)};
 if(read('version',4)!==3)fail('alleen versie 3 wordt ondersteund');if(![0,1].includes(read('mode',4)))fail('onbekende spelmodus');read('app',1);if(blob('rng').length!==2496)fail('ongeldige willekeurige generator');
 for(let row=0;row<8;row++)for(let col=0;col<7;col++){
  const key=`tile.${col}.${row}`,present=read(key+'.present',1);if(present!==Number(row>0||col%2===1))fail('onvolledig speelveld');if(present)fields(key,TILE_FIELDS);
 }
 fields('b',[[0x184,4],[0x188,4],[0x18c,4]]);read('bar',33,'raw');
 // The native save entry point clears all three visual collections before writing.
 for(const key of ['barParticles','particles','effects']){if(blob(key+'.rng').length!==2496)fail('ongeldige effectgenerator');if(read(key+'.count',4)!==0)fail('niet-afgesloten effectanimatie')}
 fields('b',[[0x190,4],[0x194,4]]);const count=read('selectedCount',4);if(count<0||count>52)fail('ongeldige selectie');for(let i=0;i<count;i++){read(`selected.${i}.row`,4);read(`selected.${i}.col`,4)}
 fields('b',BEFORE_WORD);
 for(const key of ['selection','lastSelection']){blob(key+'.word');read(key+'.valid',1);fields(key,Array.from({length:8},(_,i)=>[0x60+i*4,4]))}
 fields('b',[[0x2d8,16],[0x2e8,8],[0x3c7,1],[0x2f8,4]]);blob('b.2fc');
 for(const key of ['total','level']){fields(key,Array.from({length:12},(_,i)=>[8+i*4,4]));blob(key+'.38');read(key+'.54',4);blob(key+'.58');read(key+'.74',4)}
 blob('b.320');read('b.33c',4);blob('b.340');fields('b',[[0x35c,4],[0x360,4],[0x364,4],[0x368,4]]);
 const pointer=addr=>{const k=`b.${addr.toString(16)}`;const p=read(k+'.present',1);if(p>1)fail('ongeldige tegelverwijzing');if(p){read(k+'.row',4);read(k+'.col',4)}};
 pointer(0x36c);fields('b',[[0x370,4],[0x374,4],[0x378,8],[0x380,4],[0x384,4],[0x388,4],[0x38c,4]]);pointer(0x390);fields('b',[[0x398,8],...Array.from({length:8},(_,i)=>[0x3a0+i*4,4])]);
 if(read('lex.present',1)!==1)fail('Lex ontbreekt');fields('lex',LEX_FIELDS);fields('b',TAIL_FIELDS);blob('footer');if(offset!==bytes.length)fail('onverwachte extra gegevens');
 return {records,values,bytes};
}
function encode(records){
 const size=records.reduce((n,r)=>n+(r.type==='raw'?r.value.length:r.type==='f64'?8:r.type==='i32'?4:1),0),out=new Uint8Array(size),view=new DataView(out.buffer);let at=0;
 for(const {type,value}of records){if(type==='raw'){out.set(value,at);at+=value.length}else if(type==='f64'){view.setFloat64(at,value,true);at+=8}else if(type==='i32'){view.setInt32(at,value,true);at+=4}else out[at++]=value}
 return out;
}
function core(s){return JSON.stringify([s.mode,s.board.map(t=>[t.letter,t.type,t.heat??0,t.resistancePending??false]),s.selected,s.score,s.level,s.bonusWord,s.bonusCount,s.fireBuffer,s.firstRandomFire,s.rewardStreak,s.actionClock,s.pendingFire,s.dangerCountdown,s.lastRefillLevel,s.bestWord,s.longestWord,s.stats,s.levelStats,s.randomState,s.gameOver,s.elapsedMs,s.levelElapsedMs],(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)}
function stats(v,prefix){const n=a=>Math.max(0,v[`${prefix}.${a}`]??0);return {score:n('8'),words:n('c'),letters:n('10'),tiles:n('14'),fireCleared:n('18'),greenCleared:n('1c'),goldCleared:n('20'),sapphireCleared:n('24'),diamondCleared:n('28'),burned:n('2c'),shuffles:n('30'),bonusWords:n('34'),bestWord:{word:latin(v[prefix+'.38']),score:n('54')},longestWord:{word:latin(v[prefix+'.58']),score:n('74')}}}
export function importNativeSave(input,{dictionary=[],profileName='Geïmporteerd'}={}){
 const {values:v,bytes}=parse(input),mode=v.mode?'action':'classic',engine=new BookwormEngine({dictionary,mode,seed:4357}),s=engine.state,total=stats(v,'total'),level=stats(v,'level'),warnings=[];
 s.board=Array.from({length:52},(_,i)=>{const {col,row}=position(i),k=`tile.${col}.${row+(col%2?0:1)}`,type=TILE_TYPES[v[k+'.e8']],letter=String.fromCharCode(v[k+'.a4']);if(!type||!/^[A-Z]$/.test(letter))fail('ongeldige tegel');if(v[k+'.30']!==col||v[k+'.34']!==row+(col%2?0:1))fail('ongeldige tegelpositie');const heat=v[k+'.b0']?Math.max(0,resistance[type]-v[k+'.ec']):0;return{id:i+1,letter,type,heat}});
 s.selected=[];for(let i=0;i<v.selectedCount;i++){const col=v[`selected.${i}.col`],row=v[`selected.${i}.row`],index=indexAt(col,row-(col%2?0:1));if(index<0)fail('selectie buiten het speelveld');s.selected.push(index)}
 if(new Set(s.selected).size!==s.selected.length)fail('dubbele geselecteerde tegel');
 s.score=total.score;s.level=v['b.434']+1;if(s.level<1||s.level>100000)fail('ongeldig niveau');s.lastRefillLevel=1;s.bonusWord=latin(v['b.2fc']);s.bonusCount=total.bonusWords;s.fireBuffer=v['b.1a8'];s.firstRandomFire=!!v['b.1b0'];s.rewardStreak=v['b.1b8'];s.actionClock=(1000-v['b.3a8'])*10;s.dangerCountdown=Math.max(0,v['b.3ac']);s.pendingFire=null;
 for(const st of [total,level]){st.sapphireCleared=Math.min(st.sapphireCleared,st.tiles);st.diamondCleared=Math.min(st.diamondCleared,st.tiles)}
 s.nextId=53;s.lastLetter=s.board.at(-1).letter;s.words=total.words;s.moves=total.words;s.shuffleCount=total.shuffles;s.stats=total;s.levelStats=level;s.bestWord=total.bestWord;s.longestWord=total.longestWord;s.gameOver=v['b.190']===3;
 for(const key of ['b.184','b.188','b.18c'])if(v[key]<0)fail('ongeldige speeltijd');
 const bookOpen=Boolean(v['b.430']);s.levelElapsedMs=v[bookOpen?'b.184':'b.18c']*1000;s.elapsedMs=(v['b.188']+(bookOpen?0:v['b.18c']))*1000;s.elapsed=s.elapsedMs;
 const rng=new DataView(Uint8Array.from(v.rng).buffer);s.randomState={words:Array.from({length:624},(_,i)=>rng.getUint32(i*4,true)),index:624};
 // Marked top tiles wait for the native action cycle's ignition point.
 for(let i=0;i<52;i++){const {col,row}=position(i),k=`tile.${col}.${row+(col%2?0:1)}`;if(v[k+'.bc'])s.pendingFire={tileId:i+1,remainingMs:Math.max(0,3350-s.actionClock)}}
 warnings.push('Het originele bestand bewaart de gedeelde RNG-positie en het vorige aanvulniveau niet. Toekomstige letters kunnen daardoor afwijken; de opgeslagen situatie en speeltijd blijven behouden.');
 if(v['b.190']!==0&&v['b.190']!==3)warnings.push('Een overgangsanimatie is afgerond bij het hervatten.');
 engine._syncDanger();engine._updateProgress();s.nativeDocument={format:'bookworm-deluxe-v3',data:toBase64(bytes),originalCore:core(s)};
 return{state:engine.serialize(),profileName:String(profileName).trim().slice(0,24)||'Geïmporteerd',mode,format:'Bookworm Deluxe v3',warnings,nativeDocument:s.nativeDocument};
}
export function exportNativeSave(state,{dictionary=[]}={}){
 // Validate the public state before writing a file consumed by the native loader.
 const checked=new BookwormEngine({dictionary,state}),s=checked.serialize();if(s.randomState?.words?.length!==624||s.randomState.words.some(v=>!Number.isInteger(v)||v<0||v>0xffffffff))fail('ongeldige willekeurige generator');if(s.nativeDocument?.format==='bookworm-deluxe-v3'&&s.nativeDocument.originalCore===core(s))return fromBase64(s.nativeDocument.data);
 const parsed=parse(s.nativeDocument?.data?fromBase64(s.nativeDocument.data):fromBase64(templateBase64));let records=parsed.records;const byKey=new Map(records.map(r=>[r.key,r]));
 const set=(key,value)=>{if(!byKey.has(key))fail(`veld ${key} ontbreekt`);byKey.get(key).value=value};
 const text=(key,value)=>{const b=Array.from(latinBytes(value));set(key,b);set(key+'.length',b.length)};
 const replace=(start,end,rows)=>{const a=records.findIndex(r=>r.key===start),b=records.findIndex(r=>r.key===end);records.splice(a,b-a,...rows)};
 set('mode',s.mode==='action'?1:0);set('app',1);const rng=new Uint8Array(2496),rv=new DataView(rng.buffer);s.randomState.words.forEach((v,i)=>rv.setUint32(i*4,v,true));set('rng',Array.from(rng));
 set('b.184',Math.floor((s.completedLevelStats?.elapsedMs??0)/1000));set('b.188',Math.floor(Math.max(0,s.elapsedMs-s.levelElapsedMs)/1000));set('b.18c',Math.floor(s.levelElapsedMs/1000));set('b.430',0);
 for(let i=0;i<52;i++){
  const t=s.board[i],{col,row}=position(i),nativeRow=row+(col%2?0:1),k=`tile.${col}.${nativeRow}`;set(k+'.e8',TILE_TYPES.indexOf(t.type));set(k+'.a4',t.letter.charCodeAt(0));set(k+'.a5',t.letter.charCodeAt(0));set(k+'.a6',Number(s.selected.includes(i)));set(k+'.bc',Number(s.pendingFire?.tileId===t.id));set(k+'.b0',Number((t.heat??0)>0));set(k+'.ec',Math.max(0,resistance[t.type]-(t.heat??0)));
  set(k+'.8',233+57*col);set(k+'.10',11+57*nativeRow-(col%2?0:28));set(k+'.18',0);set(k+'.20',0);set(k+'.38',0);set(k+'.c8',0);
 }
 const selection=[{key:'selectedCount',type:'i32',value:s.selected.length}];s.selected.forEach((i,n)=>{const p=position(i);selection.push({key:`selected.${n}.row`,type:'i32',value:p.row+(p.col%2?0:1)},{key:`selected.${n}.col`,type:'i32',value:p.col})});replace('selectedCount','b.1a8',selection);
 for(const key of ['selection','lastSelection']){const tiles=s.selected.map(i=>s.board[i]),word=tiles.map(tileText).join('');text(key+'.word',word);set(key+'.valid',Number(checked.preview().valid));TILE_TYPES.forEach((t,i)=>set(key+'.'+(0x60+i*4).toString(16),tiles.filter(x=>x.type===t).length));set(key+'.78',tiles.length);set(key+'.7c',scoreWord(tiles,s.level))}
 set('b.190',s.gameOver?3:0);set('b.194',0);set('b.1a8',s.fireBuffer);set('b.1b0',Number(s.firstRandomFire));set('b.1b8',s.rewardStreak);set('b.1c8',s.progress);set('b.1d0',s.progress);text('b.2fc',s.bonusWord);set('b.2f8',s.bonusCount+1);
 const total={...s.stats,score:s.score,bestWord:s.bestWord,longestWord:s.longestWord};
 const mapping={8:'score',c:'words',10:'letters',14:'tiles',18:'fireCleared', '1c':'greenCleared',20:'goldCleared',24:'sapphireCleared',28:'diamondCleared','2c':'burned',30:'shuffles',34:'bonusWords'};
 for(const [prefix,data]of [['total',total],['level',s.levelStats??{score:s.score-s.currentLevelScore}]]){for(const [a,name]of Object.entries(mapping))set(prefix+'.'+a,data[name]??0);text(prefix+'.38',data.bestWord?.word??'');set(prefix+'.54',data.bestWord?.score??0);text(prefix+'.58',data.longestWord?.word??'');set(prefix+'.74',data.longestWord?.score??0)}
 set('b.3a4',s.board.filter(t=>t.type==='fire').length);set('b.3a8',1000-Math.floor(s.actionClock/10));set('b.3ac',s.dangerCountdown);set('b.3e8',0);set('b.434',s.level-1);set('b.40c',s.score);set('b.438',0);set('b.440',0);set('b.44c',0);
 const out=encode(records);parse(out);return out;
}

const unescapeReg=text=>text.replace(/\\(x[0-9a-f]{2}|n|r|t|0|\\|")/gi,(_,x)=>x[0]==='x'?String.fromCharCode(parseInt(x.slice(1),16)):x==='0'?'\0':({n:'\n',r:'\r',t:'\t','\\':'\\','"':'"'}[x]??x));
const cleanReg=text=>unescapeReg(text).split('\0')[0];
/** Read only the game's own registry sections; unrelated registry data is ignored. */
export function importNativeRegistry(input){
 const text=typeof input==='string'?input:new TextDecoder(bytesOf(input)[0]===255&&bytesOf(input)[1]===254?'utf-16le':'utf-8').decode(bytesOf(input));if(text.length>16*1024*1024)fail('registerbestand te groot');
 const sections=new Map();let current=null;
 for(const line of text.replace(/\\\r?\n\s*/g,'').split(/\r?\n/)){
  const section=line.match(/^\[([^\]]+)\]/);if(section){const key=section[1].replace(/\\\\/g,'\\').replace(/^HKEY_CURRENT_USER\\/i,'');current=/^Software\\PopCap\\BookWorm(?:\\|$)/i.test(key)?key:null;if(current&&!sections.has(current))sections.set(current,{});continue}
  if(!current)continue;const pair=line.match(/^"((?:\\.|[^"\\])*)"\s*=\s*(.*)$/);if(!pair)continue;const [,name,raw]=pair;let value;
  if(/^dword:[0-9a-f]+$/i.test(raw))value=parseInt(raw.slice(6),16);else if(/^"/.test(raw))value=cleanReg(raw.slice(1,raw.lastIndexOf('"')));else if(/^str\(7\):"/i.test(raw))value=unescapeReg(raw.slice(8,raw.lastIndexOf('"'))).split('\0').filter(Boolean);
  else if(/^hex\(7\):/i.test(raw)){const hex=raw.slice(7).split(',').map(x=>parseInt(x.trim(),16));if(hex.some(x=>!Number.isInteger(x)||x<0||x>255))fail('ongeldige scorelijst');const b=Uint8Array.from(hex);value=(b.length>1&&b[1]===0?new TextDecoder('utf-16le').decode(b):latin(b)).split('\0').filter(Boolean)}else continue;
  sections.get(current)[cleanReg(name)]=value;
 }
 const base=[...sections].find(([k])=>/^Software\\PopCap\\BookWorm$/i.test(k))?.[1]??{},users=[...sections].find(([k])=>/^Software\\PopCap\\BookWorm\\Users$/i.test(k))?.[1]??{};
 const profiles=[...sections].filter(([k])=>/^Software\\PopCap\\BookWorm\\Users\\[^\\]+$/i.test(k)).map(([key,v])=>({name:String(v.Alias??key.split('\\').at(-1)).slice(0,24),hideTutorial:v.ShowHelp===0,showHints:v.ShowHints!==0}));
 if(!sections.size)fail('geen Bookworm-registergegevens gevonden');
 const settings={};if(Number.isFinite(base.MusicVolume))settings.music=Math.min(1,base.MusicVolume/100);if(Number.isFinite(base.SfxVolume))settings.sound=Math.min(1,base.SfxVolume/100);if(base.Muted){settings.music=0;settings.sound=0}if(base.CustomCursors!==undefined)settings.cursor=!!base.CustomCursors;if(base.ScreenMode!==undefined)settings.fullscreen=base.ScreenMode===0;
 const table=[...sections].find(([k])=>/^Software\\PopCap\\BookWorm\\Scores$/i.test(k))?.[1]??{},scores=[],warnings=[];
 for(const [key,mode]of [['Classic','classic'],['Action','action'],['Best','classic'],['Longest','classic']]){
  const rows=table[key];if(rows===undefined)continue;if(!Array.isArray(rows)){warnings.push(`Scorelijst ${key} is niet als REG_MULTI_SZ opgeslagen.`);continue}const stride=key==='Classic'||key==='Action'?2:3;
  if(rows.length%stride)fail('onvolledige scorelijst');
  for(let i=0;i<rows.length;i+=stride){const score=Number(rows[i+stride-1]);if(!Number.isSafeInteger(score)||score<0)fail('ongeldige score');const name=rows[i].slice(0,24),word=stride===3?rows[i+1].toUpperCase():'';if(word&&!/^[A-Z]+$/.test(word))fail('ongeldig recordwoord');let level=1;while(level<100000&&score>=thresholdForLevel(level))level++;
   scores.push({gameId:`native-${key}-${i/stride}-${score}-${name}`,name,mode,score:stride===2?score:0,level:stride===2?level:1,bestWord:{word:key==='Best'?word:'',score:key==='Best'?score:0},longestWord:{word:key==='Longest'?word:'',score:key==='Longest'?score:0},elapsed:0,date:0,nativeTable:key});
  }
 }
 return{profiles,activeName:users.User??null,settings,scores,warnings};
}

/** Downloadable Windows registry file; this never writes to an installed game. */
export function exportNativeRegistry(library){
 const escape=s=>String(s).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/[\r\n\0]/g,'');
 const dword=n=>'dword:'+(Number(n)>>>0).toString(16).padStart(8,'0');
 const lines=['Windows Registry Editor Version 5.00','','[HKEY_CURRENT_USER\\Software\\PopCap\\BookWorm]'];
 const settings=library.settings??{};
 for(const [key,value]of Object.entries({MusicVolume:Math.round((settings.music??.5)*100),SfxVolume:Math.round((settings.sound??.8)*100),Muted:0,CustomCursors:Number(!!settings.cursor),ScreenMode:settings.fullscreen===false?1:0}))lines.push(`"${key}"=${dword(value)}`);
 lines.push('','[HKEY_CURRENT_USER\\Software\\PopCap\\BookWorm\\Users]');const active=library.profiles?.find(p=>p.id===library.active)??library.profiles?.[0];if(active)lines.push(`"User"="${escape(active.name)}"`);
 for(const p of library.profiles??[]){if(/[\\\]\0]/.test(p.name))throw new Error('Deze spelersnaam kan niet naar het oorspronkelijke register worden geëxporteerd.');lines.push('',`[HKEY_CURRENT_USER\\Software\\PopCap\\BookWorm\\Users\\${p.name}]`,`"Alias"="${escape(p.name)}"`,`"ShowHelp"=${dword(p.hideTutorial?0:1)}`,`"ShowHints"=${dword(p.showHints===false?0:1)}`,'"ShowDefs"=dword:00000001')}
 lines.push('','[HKEY_CURRENT_USER\\Software\\PopCap\\BookWorm\\Scores]');const scores=library.scores??[];
 const multi=items=>{const chars=items.join('\0')+'\0\0',bytes=[];for(let i=0;i<chars.length;i++){const n=chars.charCodeAt(i);bytes.push(n&255,n>>>8)}return 'hex(7):'+bytes.map(n=>n.toString(16).padStart(2,'0')).join(',')};
 for(const [key,mode]of [['Classic','classic'],['Action','action']]){const rows=scores.filter(s=>s.mode===mode&&(!s.nativeTable||s.nativeTable===key)).sort((a,b)=>b.score-a.score).slice(0,10);lines.push(`"${key}"=${multi(rows.flatMap(s=>[s.name,String(s.score)]))}`)}
 for(const [key,field]of [['Best','bestWord'],['Longest','longestWord']]){const seen=new Set(),rows=scores.filter(s=>s[field]?.word).sort((a,b)=>key==='Best'?b[field].score-a[field].score:b[field].word.length-a[field].word.length).filter(s=>{const w=s[field].word;if(seen.has(w))return false;seen.add(w);return true}).slice(0,3);lines.push(`"${key}"=${multi(rows.flatMap(s=>[s.name,s[field].word,String(s[field].score)]))}`)}
 const text='\ufeff'+lines.join('\r\n')+'\r\n',bytes=new Uint8Array(text.length*2),view=new DataView(bytes.buffer);for(let i=0;i<text.length;i++)view.setUint16(i*2,text.charCodeAt(i),true);return bytes;
}
