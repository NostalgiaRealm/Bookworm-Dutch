import {bookMotion,BOOK_ENTRANCE_MS} from './book-motion.js';
export function nativeTimeText(milliseconds){
  const seconds=Math.max(0,Math.floor((milliseconds||0)/1000)),pad=n=>String(n).padStart(2,'0');
  const days=Math.floor(seconds/86400),hours=Math.floor(seconds/3600)%24;
  return (days?days+':':'')+(days||hours?pad(hours)+':':'')+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60);
}
// Dialog text uses the same extracted bitmap fonts as the original game canvas.
function painter(renderer,canvas,width,height){
  canvas.width=width*2;canvas.height=height*2;canvas.setAttribute('aria-hidden','true');
  const drawing=Object.create(renderer);drawing.canvas=canvas;drawing.ctx=canvas.getContext('2d');drawing.ctx.scale(2,2);return drawing;
}
export function decorateDialog(dialog,renderer){
  for(const element of dialog.querySelectorAll('h1,button:not(.link),.bitmap-label')){
    if(element.querySelector('canvas')||element.closest('.book'))continue;
    const title=element.tagName==='H1',label=element.classList.contains('bitmap-label'),text=element.textContent;
    const font=title?'Verdana18Bold':'Verdana12Bold',height=title?32:26;
    if(label){element.style.width=Math.ceil(renderer.measure(text,font))+'px';element.style.height=height+'px'}
    const width=Math.max(1,element.clientWidth),canvas=document.createElement('canvas');canvas.className='bitmap-caption';
    const p=painter(renderer,canvas,width,height),x=label?0:width/2,y=title?26:20,style={font,align:label?'left':'center',maxWidth:Math.max(1,width-(label?0:10))};
    if(title)p.text(text,x+2,y+2,{...style,color:'#000000'});
    p.text(text,x,y,{...style,color:title?'#ffff00':label?'#ffffff':'#000000'});
    element.classList.add('bitmap-text');element.append(canvas);
  }
}
export function drawBook(canvas,renderer,state,strings,{gameOver=false,onReady=()=>{}}={}){
  const page=document.createElement('canvas'),p=painter(renderer,page,490,390),bookY=0,fmt=n=>Number(n||0).toLocaleString('nl-NL');
  p.image('dialog_levelup',0,bookY);
  const stats=gameOver?state:state.completedLevelStats??state;
  // REA 4410f0: columns x34/w206 and x256/w204; 23/28/20px font heights.
  const left=(text,y,font='ScrippsCollegeOS15Bold',color='#000000')=>p.text(text,137,bookY+y,{font,color,align:'center',maxWidth:206});
  left(strings.BEST_WORD,64);left(stats.bestWord?.word||'-',92,'ScrippsCollegeOS18Bold','#0000ff');left(strings.X_POINTS.replace('%d',fmt(stats.bestWord?.score)),112,'ScrippsCollegeOS13Bold');
  left(strings.LONGEST_WORD,158);left(stats.longestWord?.word||'-',186,'ScrippsCollegeOS18Bold','#0000ff');left(strings.X_LETTERS.replace('%d',stats.longestWord?.word?.length??0),206,'ScrippsCollegeOS13Bold');
  const elapsed=gameOver?(state.levelElapsedMs??state.elapsedMs):(stats.elapsedMs??state.levelElapsedMs??state.elapsedMs);
  p.text(`${strings.TIME}: ${nativeTimeText(elapsed)}`,74,bookY+252,{font:'ScrippsCollegeOS15Bold',color:'#000000',maxWidth:164});
  p.text(`${strings.TOTAL}: ${nativeTimeText(stats.totalElapsedMs??state.elapsedMs)}`,74,bookY+275,{font:'ScrippsCollegeOS15Bold',color:'#000000',maxWidth:164});
  const right=(text,y,color='#000000')=>p.text(text,358,bookY+y,{font:'ScrippsCollegeOS15Bold',color,align:'center',maxWidth:204});
  right(strings.YOUR_RANK,64);right(strings.RANK_NAMES[state.rankIndex??0]??strings.RANK_NAMES.at(-1),87,'#0000ff');
  p.image('rankframe',270,bookY+98);const rank=Math.min(31,state.rankIndex??0),img=renderer.images.rankstrip;p.ctx.drawImage(img,0,rank*150,150,150,283,bookY+108,150,150);
  right(strings.NEXT_RANK_AT,299);right(strings.X_POINTS.replace('%d',fmt(state.nextLevelScore)),322);
  const output=painter(renderer,canvas,490,480),start=performance.now();
  function render(time){
    if(!canvas.isConnected)return;
    const motion=bookMotion(time-start),c=output.ctx;c.clearRect(0,0,490,480);
    if(motion.reveal){
      const y=-(1-motion.reveal)*106;output.image(gameOver?'bar_gameover_header':'bar_levelup_header',15,y);
      output.text(gameOver?state.level:state.level-1,249,y+(gameOver?55:52),{font:'Verdana18BoldColor',align:'center'});
    }
    c.save();c.translate(245,motion.y+195);c.rotate(motion.angle);c.drawImage(page,0,0,980,780,-245,-195,490,390);c.restore();
    if(motion.reveal){const y=480-94*motion.reveal;output.image('bar_footer_scroll',15,y);output.text('KLIK HIER OM DOOR TE GAAN',249,y+64,{font:'Lockergnome18',color:'#000000',align:'center',maxWidth:390})}
    if(time-start<BOOK_ENTRANCE_MS)requestAnimationFrame(render);else onReady();
  }
  requestAnimationFrame(render);
}
