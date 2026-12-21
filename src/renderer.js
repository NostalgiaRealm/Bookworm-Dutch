import {BonusPanel,LexSpring,glowPhases,spinFrame,floatingAlpha,particleState} from './native-animation.js';
import {readJSON, imageURL} from './download.js';
// Native Lex table 0x4e2c30; duration units are two 10ms updates.
const LEX_SEQUENCES=[
  [["lex_slurp_1",2],["lex_slurp_2",2],["lex_slurp_3",2],["lex_slurp_4",2],["lex_slurp_5",2],["lex_slurp_6",2],["lex_slurp_7",2],["lex_slurp_8",2]],
  [["lex_giggle_1",5],["lex_giggle_2",5],["lex_giggle_1",5],["lex_giggle_2",5],["lex_giggle_1",5],["lex_giggle_2",5],["lex_giggle_1",5],["lex_giggle_2",5]],
  [["lex_smile_idle",1],["lex_speak_ah",8],["lex_smile_blink",6],["lex_smile_idle",3],["lex_smile_blink",3],["lex_smile_idle",2]],
  [["lex_smile_idle",1],["lex_speak_ah",3],["lex_smile_idle",3],["lex_speak_ah",4],["lex_speak_ee",2],["lex_smile_idle",2],["lex_speak_ah",3],["lex_speak_oh",9],["lex_smile_idle",2]],
  [["lex_smile_idle",1],["lex_speak_ah",8],["lex_smile_idle",6],["lex_speak_ah",8],["lex_speak_pb",8],["lex_sweat",8],["lex_speak_pb",8],["lex_smile_idle",2]],
  [["lex_smile_idle",1],["lex_speak_ah",6],["lex_speak_ee",4],["lex_smile_idle",5],["lex_speak_ah",4],["lex_smile_idle",4],["lex_giggle_2",2],["lex_slurp_1",1],["lex_slurp_2",1],["lex_slurp_3",1],["lex_slurp_4",1],["lex_slurp_5",1],["lex_slurp_6",1],["lex_slurp_6",1],["lex_slurp_8",3],["lex_smile_idle",2]],
  [["lex_smile_idle",1],["lex_speak_ah",5],["lex_smile_idle",6],["lex_speak_ah",8],["lex_smile_idle",2]],
  [["lex_smile_idle",1],["lex_speak_ah",4],["lex_smile_idle",5],["lex_speak_oh",6],["lex_speak_ah",4],["lex_smile_idle",2]],
  [["lex_smile_idle",1],["lex_speak_ah",3],["lex_smile_idle",4],["lex_speak_oh",5],["lex_speak_ah",3],["lex_smile_idle",2]],
  [["lex_smile_idle",1],["lex_speak_ah",5],["lex_speak_pb",6],["lex_smile_blink",11],["lex_smile_idle",5]],
  [["lex_smile_idle",1],["lex_speak_ah",6],["lex_speak_ee",4],["lex_speak_oh",7],["lex_smile_blink",7],["lex_smile_idle",5]],
  [["lex_speak_ah",3],["lex_smile_idle",3],["lex_speak_ah",4],["lex_smile_idle",4],["lex_speak_ah",4],["lex_smile_idle",4],["lex_speak_ah",4],["lex_smile_idle",3],["lex_smile_idle",5]],
  [["lex_speak_pb",3],["lex_speak_oh",7],["lex_speak_ee",4],["lex_speak_ah",7],["lex_smile_idle",5]],
  [["lex_speak_ah",3],["lex_smile_idle",3],["lex_speak_pb",3],["lex_speak_ah",3],["lex_smile_idle",2],["lex_speak_ah",2],["lex_smile_idle",2],["lex_speak_ah",3],["lex_smile_idle",3],["lex_smile_blink",3],["lex_smile_idle",3]],
  [["lex_speak_ah",2],["lex_smile_idle",2],["lex_speak_pb",2],["lex_speak_ah",2],["lex_smile_idle",2],["lex_speak_ah",2],["lex_smile_idle",1],["lex_speak_oh",3],["lex_smile_idle",3],["lex_smile_blink",3],["lex_smile_idle",3]],
  [["lex_speak_ah",3],["lex_smile_idle",3],["lex_speak_ah",3],["lex_smile_idle",2],["lex_speak_oh",5],["lex_smile_idle",3],["lex_speak_ah",3],["lex_smile_idle",3],["lex_speak_oh",2],["lex_smile_idle",2],["lex_speak_ah",3],["lex_smile_idle",3],["lex_speak_ah",3],["lex_smile_idle",3]],
  [["lex_smile_idle",1],["lex_speak_ah",3],["lex_smile_idle",3],["lex_speak_oh",2],["lex_smile_idle",3],["lex_speak_ah",3],["lex_smile_idle",2],["lex_speak_ah",2],["lex_smile_idle",3]],
  [["lex_smile_idle",1],["lex_smile_blink",4],["lex_giggle_2",4],["lex_slurp_1",1],["lex_smile_idle",2],["lex_speak_oh",8],["lex_smile_blink",3],["lex_speak_ah",8],["lex_smile_idle",4],["lex_giggle_2",2],["lex_smile_idle",2],["lex_speak_ah",4],["lex_smile_idle",3]],
  [["lex_smile_idle",1],["lex_smile_blink",2],["lex_giggle_1",2],["lex_smile_blink",2],["lex_smile_idle",1],["lex_speak_ah",4],["lex_smile_idle",3],["lex_speak_ah",4],["lex_smile_idle",3],["lex_speak_oh",6],["lex_smile_idle",2],["lex_speak_ah",3],["lex_smile_idle",3]],
  [["lex_smile_idle",1],["lex_smile_blink",1],["lex_giggle_1",1],["lex_giggle_2",1],["lex_smile_blink",1],["lex_speak_oh",2],["lex_speak_ah",5],["lex_smile_idle",2],["lex_speak_ah",2],["lex_smile_blink",4],["lex_smile_idle",3]],
  [["lex_smile_idle",1],["lex_smile_blink",3],["lex_giggle_1",3],["lex_speak_oh",4],["lex_smile_idle",3],["lex_speak_ah",9],["lex_smile_idle",6],["lex_smile_blink",10],["lex_smile_idle",8],["lex_smile_blink",2],["lex_giggle_1",1],["lex_giggle_2",1],["lex_slurp_1",2],["lex_slurp_3",2],["lex_slurp_4",2],["lex_slurp_5",2],["lex_slurp_6",2],["lex_slurp_7",2],["lex_speak_ah",2],["lex_smile_idle",3]],
  [["lex_smile_blink",2],["lex_giggle_2",2],["lex_giggle_1",1],["lex_speak_oh",3],["lex_speak_ah",3],["lex_smile_idle",3],["lex_speak_ah",2],["lex_smile_idle",2],["lex_speak_ah",2],["lex_smile_idle",2],["lex_speak_ah",3],["lex_smile_idle",4],["lex_speak_ah",3],["lex_smile_idle",3]],
  [["lex_speak_ah",4],["lex_smile_idle",4],["lex_speak_ah",4],["lex_smile_idle",4],["lex_speak_ah",3],["lex_speak_oh",2],["lex_smile_idle",3],["lex_smile_idle",3]],
  [["lex_giggle_2",1],["lex_giggle_1",1],["lex_smile_blink",1],["lex_speak_ah",4],["lex_speak_ee",4],["lex_speak_ah",5],["lex_smile_idle",4],["lex_speak_ee",2],["lex_speak_ah",5],["lex_smile_idle",5]],
  [["lex_smile_idle",1],["lex_speak_ee",3],["lex_speak_ah",19],["lex_speak_pb",1],["lex_speak_oh",10],["lex_speak_ah",5],["lex_smile_idle",5]],
  [["lex_speak_ah",5],["lex_smile_idle",3],["lex_smile_blink",3],["lex_speak_ah",7],["lex_smile_idle",3],["lex_giggle_2",2],["lex_speak_ah",3],["lex_smile_idle",3]],
  [["lex_speak_ah",4],["lex_smile_idle",5],["lex_speak_ah",5],["lex_smile_idle",4],["lex_speak_ah",4],["lex_smile_idle",5]],
  [["lex_sweat",50],["lex_sweat_facing",10]],
  [["lex_speak_oh",9],["lex_speak_ah",3]],
  [["lex_eating",100000]],
  [["lex_eating",1],["lex_speak_pb",5],["lex_smile_idle",1]],
  [["lex_eating",100000]],
  [["lex_burnt",1]],
  [["lex_burnt_blink",5],["lex_burnt",1]],
  [["lex_smile_idle",1]],
  [["lex_smile_blink",5],["lex_smile_idle",1]]
];
const LEX_VOICES={lex_go:2,lex_letsgo:3,lex_lookout:4,lex_watchout:6,lex_careful:7,lex_danger:8,lex_astonishing:13,lex_awesome:14,lex_excellent:16,lex_fantastic:17,lex_incredible:18,lex_unbelievable:21,lex_verygood:22,lex_levelup:23,lex_getready:25,lex_scramble:26};
const HEIGHTS=[7,8,7,8,7,8,7], OFFSETS=[0,7,15,22,30,37,45];
export function tilePosition(i){let c=6;while(OFFSETS[c]>i)c--;return {column:c,row:i-OFFSETS[c],x:232+c*57,y:(c%2?11:40)+(i-OFFSETS[c])*57}}
export class Renderer{
  constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.images={};this.fonts={};this.tintCache=new Map();this.animations=new Map();this.particles=[];this.lastBoard=new Map();this.message=null;this.reaction=null;this.lastFrameTime=null;this.burning=[];this.fedTiles=[];this.previousTiles=new Map();this.feeding=null;this.blinkUntil=0;this.lexTickTime=null;this.countdownMessages=[];this.clock=null;this.lexSpring=new LexSpring();this.lexHover=false;this.lexGlow=0;this.sweatStartTick=0;this.lexDanger=false;this.spin=null;this.visualEpoch=0;this.gameOverTransition=null;this.nativeParticles=[];this.bonusPanel=new BonusPanel()}
  setTime(time){this.clock=time;return this;}
  resetGame(){this.strips=null;this.lastStrips=null;this.animations.clear();this.particles=[];this.lastBoard.clear();this.previousTiles.clear();this.message=null;this.reaction=null;this.lastFrameTime=null;this.burning=[];this.fedTiles=[];this.feeding=null;this.blinkUntil=0;this.lexTickTime=this.now();this.countdownMessages=[];this.lexSpring=new LexSpring();this.lexSpring.time=this.now();this.lexHover=false;this.lexGlow=0;this.sweatStartTick=0;this.lexDanger=false;this.spin=null;this.visualEpoch=this.now();this.gameOverTransition=null;this.nativeParticles=[];this.hoverShown=false;this.hoverStarted=null;this.hoverDelay=0;this.animationDuration=0;this.bonusPanel=new BonusPanel();}
  now(){return this.clock??performance.now();}
  setLexTarget(x=60,y=210){this.lexSpring.target(x,y);}
  setLexHover(hover){if(hover&&!this.lexHover){this.hoverStarted=this.now();this.hoverDelay=this.hoverShown?750:0;}this.lexHover=!!hover;}
  setHoverText(text){this.hoverText=String(text??'');this.hoverShown=false;}
  drawHover(time,state){
    if(!this.lexHover||!this.hoverText||state.gameOver||this.lexDanger||this.isBusy(time)||time-(this.hoverStarted??time)<(this.hoverDelay??0))return;
    this.hoverShown=true;const font='Verdana12Bold',width=Math.min(213,Math.max(106,this.measure(this.hoverText,font))),lines=[];
    for(const paragraph of this.hoverText.split('\n')){let line='';for(const word of paragraph.split(/\s+/)){const next=line?line+' '+word:word;if(line&&this.measure(next,font)>width-16){lines.push(line);line=word}else line=next}lines.push(line);}
    const height=lines.length*18+16,x=Math.max(4,Math.min(226-width,this.lexSpring.x+54-width/2)),y=Math.max(5,this.lexSpring.y-height-16),img=this.images.backdrop_wb_text;
    const xs=[x,x+9,x+width-9],ys=[y,y+9,y+height-9],ws=[9,width-18,9],hs=[9,height-18,9];
    for(let row=0;row<3;row++)for(let col=0;col<3;col++)this.ctx.drawImage(img,col*9,row*9,9,9,xs[col],ys[row],ws[col],hs[row]);
    this.image('wb_text_talk_tail',this.lexSpring.x+34,y+height-2);
    lines.forEach((line,i)=>this.text(line,x+8,y+8+16+i*18,{font,color:'#000000'}));
  }
  busyUntil(){return Math.max(this.now(),...Array.from(this.animations.values(),a=>a.time+a.duration),this.feeding?this.feeding.time+this.feeding.duration+140:0,this.reaction&&!this.reaction.loop&&this.reaction.sequence!==27?this.reaction.time+this.reaction.duration:0,this.spin?this.spin.time+1000:0);}
  isBusy(time=this.now()){return time<this.busyUntil()||this.lexSpring.moving;}
  beginGameOver(time=this.busyUntil()){
    this.gameOverTransition={time,charAt:time+600,doneAt:time+1600};
    const random=()=>Math.floor(Math.random()*1000)/1000;
    for(let i=0;i<700;i++){
      let kind=0,gravity=random()*.005+.002;const decay=random()*.001+.00075;
      if(Math.floor(Math.random()*30)===0){kind=2;gravity=random()*.005+.008;}
      else if(Math.floor(Math.random()*20)===0){kind=1;gravity=(random()+1)*.005;}
      this.nativeParticles.push({x:Math.floor(Math.random()*640),y:Math.floor(Math.random()*480),vx:0,vy:0,gravity,decay,life:1,frames:kind===0?6:7,kind,time:time+600});
    }
    return 1600;
  }
  async load(){
    const [manifest,metrics] = await Promise.all([readJSON('manifest.json'),readJSON('fonts/metrics.json')]);
    this.manifest = manifest;
    this.fonts = metrics;
    const sheets = [...Object.entries(manifest.images).map(([k,v])=>[k,v.url]),
      ...Object.entries(metrics).map(([k,v])=>['font:'+k,v.image])];
    // Bound the number of simultaneous decoders on memory-constrained phones.
    const decode = async () => {
      while (sheets.length) {
        const [key,path] = sheets.shift();
        const image = new Image();
        const url = await imageURL(path.slice('assets/'.length));
        try {
          image.src = url;
          await image.decode();
          this.images[key] = image;
        } finally { URL.revokeObjectURL(url); }
      }
    };
    await Promise.all(Array.from({length:6}, decode));
  }
  tinted(key,color){const id=key+color;if(this.tintCache.has(id))return this.tintCache.get(id);const img=this.images[key];if(!img)return null;const out=document.createElement('canvas');out.width=img.width;out.height=img.height;const c=out.getContext('2d');c.drawImage(img,0,0);c.globalCompositeOperation=key==='font:CourierFinalDraft20Bold'?'multiply':'source-in';c.fillStyle=color;c.fillRect(0,0,out.width,out.height);if(key==='font:CourierFinalDraft20Bold'){c.globalCompositeOperation='destination-in';c.drawImage(img,0,0);}this.tintCache.set(id,out);return out}
  image(name,x,y,w,h){const image=this.images[name];if(image)this.ctx.drawImage(image,x,y,w??image.width,h??image.height)}
  text(text,x,y,{font='Verdana14Bold',color=null,align='left',scale=1,maxWidth=Infinity}={}){
    text=String(text);const metrics=this.fonts[font];if(!metrics)return;
    const advance=ch=>metrics.glyphs[ch]?.advance??metrics.glyphs['?']?.advance??8;
    const kern=(a,b)=>metrics.kerning?.[a+b]??0;
    let width=[...text].reduce((s,ch,i)=>s+advance(ch)+(i?kern(text[i-1],ch):0),0)*scale;if(width>maxWidth){scale*=maxWidth/width;width=maxWidth}
    if(align==='center')x-=width/2;if(align==='right')x-=width;
    const img=color?this.tinted('font:'+font,color):this.images['font:'+font];
    let previous='';for(const ch of text){if(previous)x+=kern(previous,ch)*scale;const g=metrics.glyphs[ch]??metrics.glyphs['?'];if(g){const [sx,sy,w,h]=g.rect;if(w&&h)this.ctx.drawImage(img,sx,sy,w,h,x+g.offset[0]*scale,y-(metrics.ascent-g.offset[1])*scale,w*scale,h*scale)}x+=advance(ch)*scale;previous=ch}
    return width;
  }
  measure(text,font='MyriadWeb10',scale=1){const m=this.fonts[font];if(!m)return 0;let width=0,previous='';for(const ch of String(text)){width+=(m.glyphs[ch]?.advance??m.glyphs['?']?.advance??8)+(previous?(m.kerning?.[previous+ch]??0):0);previous=ch}return width*scale}
  paragraph(text,x,y,width,{font='MyriadWeb10',color='#342b21',lineHeight=13,maxLines=Infinity,align='left',scale=1,fit=false}={}){
    const wrap=()=>{const lines=[];for(const paragraph of String(text).split('\n')){let line='';for(const word of paragraph.split(/\s+/)){const next=line?line+' '+word:word;if(line&&this.measure(next,font,scale)>width){lines.push(line);line=word}else line=next}lines.push(line)}return lines};
    let lines=wrap();while(fit&&lines.length>maxLines&&scale>.55){scale-=.025;lines=wrap()}
    lines.slice(0,maxLines).forEach((line,i)=>this.text(line,x,y+i*lineHeight,{font,color,align,scale,maxWidth:width}));return lines.length*lineHeight;
  }
  begin(){this.ctx.setTransform(this.canvas.width/640,0,0,this.canvas.height/480,0,0);this.ctx.clearRect(0,0,640,480)}
  title(time){this.begin();this.image('backdrop_title',0,0);this.image('logo_title',26,8);this.text('Welkom in BookWorm',325,312,{align:'center',font:'Verdana16Bold'});this.image('backdrop_title_loadmeter',140,332);this.image('title_loadmeter',149,344,365,18);this.text('KLIK HIER OM TE SPELEN!',332,399,{align:'center',font:'Lockergnome14Outline'});this.text('Nederlandse versie',606,270,{align:'right',font:'Verdana10Bold'});}
  hall(){this.begin();this.image('backdrop_fame',0,0)}
  scores({classic=[],action=[],best=[],longest=[]}={},time=0){
    this.hall();
    const font='LegacySerifMdSCITCTT12',color='#000000';
    const pulse=entry=>this.ctx.globalAlpha=entry.highlight||entry.isNew?.valueOf()?(.62+Math.sin(time/180)*.38):1;
    classic.slice(0,10).forEach((entry,i)=>{const y=152+i*27;pulse(entry);this.text(Number(entry.score??0).toLocaleString('nl-NL'),96,y,{font,color,align:'right',maxWidth:74});this.text(entry.name??'',106,y,{font,color,maxWidth:90})});
    action.slice(0,10).forEach((entry,i)=>{const y=152+i*27;pulse(entry);this.text(entry.name??'',538,y,{font,color,align:'right',maxWidth:90});this.text(Number(entry.score??0).toLocaleString('nl-NL'),545,y,{font,color,maxWidth:74})});
    const words=(entries,kind,top)=>entries.slice(0,3).forEach((entry,i)=>{const record=entry[kind]??entry,y=top+i*36;pulse(entry);this.text(record.word??'',320,y,{font,color,align:'center',maxWidth:177});this.text(entry.name??'',242,y+18,{font,color,maxWidth:99});this.text(kind==='bestWord'?Number(record.score??0).toLocaleString('nl-NL'):String((record.word??'').length),400,y+18,{font,color,align:'right',maxWidth:56})});
    words(best,'bestWord',122);words(longest,'longestWord',287);this.ctx.globalAlpha=1;
    this.text('Klik hier om verder te gaan',320,452,{font:'ScrippsCollegeOS15Bold',align:'center',color:'#2b1c12',maxWidth:300});
  }
  tutorial(strings,tab=-1,time=0){
    this.begin();this.image('backdrop_help',0,0);
    (strings.HELP_TEXTS??[]).forEach((caption,i)=>this.paragraph(caption,130+i*128,222,114,{font:'MyriadWeb10',align:'center',lineHeight:12,maxLines:4,fit:true}));
    (strings.HELP_BUTTON_NAMES??[]).forEach((name,i)=>{this.image(i===tab?'button_help_topic_hilite':'button_help_topic',76,283+i*18);this.text(name,131,296+i*18,{font:'MyriadWeb10',color:'#3e301e',align:'center',maxWidth:105})});
    if(tab>=0){this.image('backdrop_help_box',188,283);this.paragraph(strings.HELP_BUTTON_TEXTS?.[tab]??'',199,297,357,{font:'MyriadWeb10',lineHeight:13,maxLines:6,fit:true})}
    else this.paragraph(strings.CLICK_MORE_HELP??'',378,329,355,{font:'MyriadWeb10',align:'center'});
    this.text(strings.CLICK_CONTINUE??'Klik hier om verder te gaan',320,453,{font:'ScrippsCollegeOS15Bold',align:'center',color:'#3c3124',maxWidth:370});
  }
  reactSequence(sequence,time=this.now(),loop=false){
    const frames=LEX_SEQUENCES[sequence];if(!frames)return 0;const duration=frames.reduce((n,f)=>n+f[1]*20,0);this.reaction={sequence,time,loop,duration};return duration;
  }
  reactVoice(name,time=this.now()){const sequence=LEX_VOICES[name];return sequence===undefined?0:this.reactSequence(sequence,time)}
  react(kind,time=this.now()){const sequence={scramble:26,speak:23,slurp:0}[kind];return sequence===undefined?0:this.reactSequence(sequence,time)}
  lexFrame(sequence,age,loop=false){const frames=LEX_SEQUENCES[sequence];if(!frames||age<0)return null;const duration=frames.reduce((n,f)=>n+f[1]*20,0);if(loop)age%=duration;for(const [name,ticks]of frames){if(age<ticks*20)return name;age-=ticks*20}return null}

  menu(profile,hover,time){
    this.begin();this.image('backdrop_menu',0,0);
    const buttons=[['classic',360,50],['action',340,145],['hall',376,240],['quit',352,350]];
    for(const [name,x,y] of buttons)this.image('gameselect_'+name+(hover===name?'_over':''),x,y);
    if(profile){this.image('gameselect_bubble',15,116);this.text('Welkom terug,',143,147,{align:'center',font:'Verdana14Bold'});this.text(profile.name,143,174,{align:'center',font:'Verdana18Bold',maxWidth:226});this.text('(Als je niet zo heet, klik dan hier.)',143,214,{align:'center',font:'MyriadWeb10',color:'#92ee24'})}
  }
  showFloatingLabel(text,y,time=this.now()){
    // Native4232c0 queues at x233 for200 ticks, avoiding the previous live label.
    const previous=this.countdownMessages.at(-1),ascent=this.fonts.LockergnomeSmallColor?.ascent??0;
    if(previous&&time-previous.time<2000)y=Math.max(y,previous.y-Math.floor((time-previous.time)/20)-ascent+36);
    const label={text:String(text),y,time};this.countdownMessages.push(label);return label;
  }
  showCountdown(seconds,time=this.now()){return this.showFloatingLabel(seconds,180,time)}
  showBonus(amount,text,time=this.now()){
    this.reactSequence(12,time);this.bonusPanel.finish(time);
    return this.showFloatingLabel(text??('+'+amount+' BONUS!'),(this.message?.y??180)+60,time);
  }
  animateBoard(board,removed=[],events=[]){
    const now=this.now(),live=new Set(board.map(t=>t.id)),eaten=new Set(removed.map(t=>t.id)),sounds=[],previousAnimations=new Map(this.animations);for(const id of this.animations.keys())if(!live.has(id))this.animations.delete(id);
    // Native falling uses v += 0.2; y += v every 10ms and clamps without bounce.
    if(!this.lastBoard.size){this.animations.clear();previousAnimations.clear();this.burning=[];this.fedTiles=[];this.feeding=null;this.reaction=null;this.countdownMessages=[];this.spin=null;this.visualEpoch=now;this.gameOverTransition=null;this.nativeParticles=[];this.lexTickTime=now;this.lexSpring=new LexSpring();this.lexSpring.time=now;}
    if(events.some(e=>e.type==='scramble'||e.type==='superbonus'))this.spin={time:now,old:new Map(this.previousTiles)};
    const burnedColumns=new Set([...this.lastBoard].filter(([id])=>!live.has(id)&&!eaten.has(id)).map(([,p])=>p.column));
    const spawn=Array.from({length:7},()=>-64-Math.floor(Math.random()*64));let duration=this.spin?.time===now?1000:0;
    for(let i=board.length-1;i>=0;i--){
      const tile=board[i],p=tilePosition(i);let old=this.lastBoard.get(tile.id),velocity=0;const current=previousAnimations.get(tile.id);
      if(current&&current.targetX===p.x&&current.targetY===p.y&&now<current.time+current.duration){duration=Math.max(duration,current.time+current.duration-now);continue}
      if(current&&now<current.time+current.duration){const n=Math.max(0,Math.floor((now-current.time)/10));old={x:current.fromX,y:Math.min(current.targetY,current.fromY+(current.velocity??0)*n+.1*n*(n+1))};velocity=(current.velocity??0)+.2*n;}
      if(!old||old.y!==p.y||old.x!==p.x){
        const fromY=old?.y??tile.spawnY??spawn[p.column];if(!old)spawn[p.column]-=57+Math.floor(Math.random()*80);
        const linear=10*velocity+1,ticks=Math.ceil((Math.sqrt(linear*linear+40*Math.max(0,p.y-fromY))-linear)/2),end=ticks*10;
        const burnDelay=burnedColumns.has(p.column)?770:0;this.animations.set(tile.id,{fromX:old?.x??p.x,fromY,time:now+burnDelay,duration:end,targetX:p.x,targetY:p.y,velocity});duration=Math.max(duration,end+burnDelay);
        if(velocity+ticks*.2>4)sounds.push({name:'piece_hit',delay:end+(burnedColumns.has(p.column)?770:0)});
      }
    }
    for(const [id,p]of this.lastBoard){if(!live.has(id)&&!eaten.has(id)){
      this.burning.push({...p,tile:this.previousTiles.get(id),time:now});duration=Math.max(duration,770);
      // 426936: eight sparks per native update, emitted along the eroding edge.
      for(let tick=0;tick<77;tick++)for(let n=0;n<8;n++){
        const offset=Math.floor(Math.random()*57)-28,kind=Math.floor(Math.random()*16)===0?3:0;
        this.nativeParticles.push({x:p.x+offset+28,y:p.y+Math.max(0,tick-20),vx:offset*(4/57),vy:(Math.floor(Math.random()*1000)-300)*.001,gravity:.01,life:1,decay:Math.floor(Math.random()*1000)*.001*.05+.02,frames:kind===3?10:6,kind,time:now+tick*10});
      }
    }}
    // Native 0x43cf90: tiles form a chain, shrink by .98 and accelerate toward
    // the previous tile. Precompute 10ms steps so playback is refresh independent.
    if(removed.length){
      const tiles=removed.flatMap(tile=>{const pos=this.lastBoard.get(tile.id);return pos?[{tile,...pos,size:1,speed:0,frames:[{...pos,size:1}],done:false}]:[]});
      let lastChomp=-4,tick=0,eatingAt=null;
      while(tiles.some(tile=>!tile.done)&&tick<1000){
        tick++;let previous=null;
        for(const tile of tiles){if(tile.done)continue;
          const target=previous?{x:Math.trunc(previous.x),y:Math.trunc(previous.y)}:{x:this.lexSpring.x+34,y:this.lexSpring.y+44};
          tile.size*=.98;const offset=Math.trunc(tile.size*-57),tx=target.x-offset,ty=target.y-offset;
          if(tile.x!==tx){tile.x+=Math.trunc(tx-tile.x)*tile.speed;tile.speed+=.003}
          if(tile.y!==ty)tile.y+=Math.trunc(ty-tile.y)*tile.speed;
          tile.frames.push({x:tile.x,y:tile.y,size:tile.size});
          if(eatingAt===null&&!previous&&tile.x<233)eatingAt=tick*10;
          if(Math.abs(tile.x-tx)<2&&Math.abs(tile.y-ty)<2){tile.done=true;tile.duration=tick*10;if(tick-lastChomp>=4){sounds.push({name:'chomp',delay:tick*10});lastChomp=tick}}
          if(!tile.done)previous=tile;
        }
      }
      this.fedTiles=tiles.map(tile=>({...tile,time:now,duration:tile.duration??tick*10}));
      this.feeding={time:now,duration:tick*10,eatingAt:eatingAt??tick*10};duration=Math.max(duration,tick*10+140);
    }
    for(const event of events){if(event.type==='heat'){const p=this.lastBoard.get(event.tile?.id);if(p)this.burning.push({...p,time:now,heatOnly:true})}}
    // Original landing/chomp sounds are rate limited to one per four ticks.
    sounds.sort((a,b)=>a.delay-b.delay);let lastHit=-40;
    const filtered=sounds.filter(sound=>sound.name!=='piece_hit'||(sound.delay-lastHit>=40&&(lastHit=sound.delay,true)));
    this.animationDuration=duration;return {duration,sounds:filtered,feedingDuration:this.feeding?.time===now?this.feeding.duration:0};
  }
  drawLex(state,danger,time){
    this.lexSpring.advance(time);
    const nativeTick=Math.max(0,Math.floor((time-this.visualEpoch)/10));if(danger!==this.lexDanger){this.sweatStartTick=nativeTick;this.lexDanger=danger;}
    if(this.lexTickTime===null)this.lexTickTime=time;
    const ticks=Math.max(0,Math.floor((time-this.lexTickTime)/10));
    for(let i=0;i<ticks;i++){
      const tickTime=this.lexTickTime+(i+1)*10;
      if(this.reaction&&!this.reaction.loop&&tickTime>=this.reaction.time+this.reaction.duration)this.reaction=null;
      const feedingAge=this.feeding?tickTime-this.feeding.time:Infinity;
      const idle=!this.reaction&&!this.lexSpring.moving;
      if(this.feeding&&feedingAge>=this.feeding.eatingAt&&feedingAge<this.feeding.duration&&(idle||this.reaction?.sequence===27))this.reactSequence(29,tickTime);
      if(this.feeding&&feedingAge>=this.feeding.duration&&!this.feeding.closed){this.feeding.closed=true;this.reactSequence(30,tickTime);}
      if(!this.reaction&&!this.lexSpring.moving){
        if(danger&&!state.gameOver)this.reactSequence(27,tickTime,true);
        else if(Math.floor(Math.random()*500)===0)this.reactSequence(state.gameOver?33:35,tickTime);
        else if(!state.gameOver&&Math.floor(Math.random()*4000)===0)this.reactSequence(34+Math.floor(Math.random()*2),tickTime);
      }
      if(this.reaction?.sequence===27&&(!danger||state.gameOver))this.reaction=null;
      if(state.gameOver&&this.gameOverTransition&&!this.gameOverTransition.lexBurnt){this.gameOverTransition.lexBurnt=true;this.reactSequence(33,tickTime);}
      this.lexGlow=Math.max(0,Math.min(1,this.lexGlow+(this.lexHover&&idle&&!state.gameOver ? .075 : -.075)));
    }
    this.lexTickTime+=ticks*10;
    let name=this.reaction?this.lexFrame(this.reaction.sequence,time-this.reaction.time,this.reaction.loop):null;
    if(!name)name=state.gameOver?'lex_burnt':'lex_smile_idle';
    // The native reference is lex_eating (208px); idle/body height is202px.
    const x=Math.trunc(this.lexSpring.x),y=Math.trunc(this.lexSpring.y)+(name==='lex_eating'?0:6);
    if(state.gameOver&&name!=='lex_burnt')this.image('lex_burnt',x,y);
    else if(name==='lex_smile_blink')this.image('lex_smile_idle',x,y);
    else if(name!=='lex_smile_idle'&&name!=='lex_eating'&&name!=='lex_burnt')this.image('lex_headless',x,y);
    if(this.lexGlow>0&&!this.reaction&&!state.gameOver){this.ctx.save();this.ctx.globalAlpha=this.lexGlow;this.image('lex_glow_idle',x,y-6);this.ctx.restore();}
    this.image(name,x,y);
    if(danger&&!state.gameOver&&this.reaction?.sequence===27){const frame=(Math.floor(nativeTick/6)-Math.floor(this.sweatStartTick/6))%8,img=this.images.fx_lex_sweat_seq;if(img)this.ctx.drawImage(img,0,frame*48,96,48,x,Math.trunc(this.lexSpring.y),96,48);}
  }
  fireEffects(x,y,time){
    const phase=glowPhases(time),c=this.ctx;
    this.additive('tile_fire_glow',x-7,y-7,phase.fire*phase.fire);
    c.save();c.beginPath();c.rect(x,y,57,57);c.clip();c.globalCompositeOperation='lighter';
    const a=this.images.tile_fire_fx1,b=this.images.tile_fire_fx2;
    c.drawImage(a,0,phase.fire1*57,57,57,x,y,57,57);c.drawImage(b,0,phase.fire2*57,57,57,x,y,57,57);
    c.drawImage(a,0,phase.fire1*57,28,57,x+28,y,28,57);c.drawImage(a,28,phase.fire1*57,28,57,x,y,28,57);c.restore();
  }
  additive(name,x,y,alpha=1,w,h){this.ctx.save();this.ctx.globalCompositeOperation='lighter';this.ctx.globalAlpha=alpha;this.image(name,x,y,w,h);this.ctx.restore()}
  tileFace(ctx,tile,x,y,selected,scorched){
      const type=scorched?'_charred':tile.type==='normal'?'':('_'+tile.type),gem=tile.type==='diamond'||tile.type==='sapphire';
      ctx.save();if(gem&&!scorched)ctx.globalAlpha=176/255;
      ctx.drawImage(this.images['tile'+type+(selected&&!scorched?'_hilite':'')],0,0,57,57,x,y,57,57);ctx.restore();
      const char=tile.letter==='QU'?'Q':tile.letter;
      const letters=this.tinted('font_tile_letters',scorched?'#b0b0b0':selected?(tile.type==='gold'?'#b0b0b0':'#ffffff'):'#000000');
      if(char.length===1&&letters){const n=char.charCodeAt(0)-65;ctx.drawImage(letters,0,n*59,59,59,x,y,59,59)}
      const value=tile.value??this.letterValues?.[char]??1;
      if(value>0){const digits=this.images.font_tile_digits;ctx.drawImage(digits,0,Math.min(9,value)*15,15,15,x+39,y+38,15,15)}
  }
  tileGlow(board,i,p,x,y,time,scorched,gem){
      const tile=board[i];
      const phase=glowPhases(time-this.visualEpoch);
      if(!scorched&&tile.type==='green')this.additive('tile_green_glow',x-7,y-7,phase.green);
      if(!scorched&&(tile.type==='gold'||gem))this.additive('tile_gold_glow',x-11,y-11,phase.gold);
      if(!scorched&&tile.type==='fire')this.fireEffects(x,y,time-this.visualEpoch);
      else if(!scorched&&p.row>0&&board[i-1]?.type==='fire'&&tile.heat>0)this.additive('tile_fire_glow',x-7,y-7,phase.fire*phase.fire);
      if(!scorched&&gem)this.additive('tile_gemhilite',x,y);
  }
  // Draw stationary faces once at the current backing resolution.
  // End each strip before an animated tile so additive glows remain behind
  // later letters, exactly as in the direct, moving-board path.
  stationary(board,time){
    const scale=this.canvas.width/640;
    let cache=this.strips;
    if(!cache || cache.scale!==scale || !board.every((t,i)=>{
      const old=cache.tiles[i];
      return old && t.id===old.id && t.type===old.type && t.letter===old.letter &&
        t.value===old.value && t.heat===old.heat;
    })){
      const tiles=board.map(t=>({...t}));
      cache=this.strips={tiles,scale,parts:[]};
      for(let i=0;i<tiles.length;){
        const p=tilePosition(i);
        const plain=k=>tiles[k].type==='normal' && !(tiles[k].heat>0);
        if(!plain(i)){
          cache.parts.push({i,p});
          i++;
          continue;
        }
        let end=i+1;
        while(end<tiles.length && tilePosition(end).column===p.column && plain(end))end++;
        const strip=document.createElement('canvas');
        strip.width=59*scale;
        strip.height=((end-i)*57+2)*scale;
        const ctx=strip.getContext('2d');
        ctx.scale(scale,scale);
        for(let k=i;k<end;k++)this.tileFace(ctx,tiles[k],0,(k-i)*57,false,false);
        cache.parts.push({p,strip});
        i=end;
      }
    }
    for(const {p,strip,i} of cache.parts){
      if(strip)this.ctx.drawImage(strip,p.x,p.y,59,strip.height/scale);
      else {
        const tile=board[i];
        this.tileFace(this.ctx,tile,p.x,p.y,false,false);
        this.tileGlow(board,i,p,p.x,p.y,time,false,tile.type==='diamond'||tile.type==='sapphire');
      }
    }
    if(this.lastStrips!==cache){
      this.lastBoard=new Map(cache.tiles.map((t,i)=>[t.id,tilePosition(i)]));
      this.previousTiles=new Map(cache.tiles.map(t=>[t.id,t]));
      this.lastStrips=cache;
    }
  }
  board(state,preview,time,highlight=''){
    this.setTime(time);const death=this.gameOverTransition,scorched=state.gameOver&&!!death&&time>=death.charAt;this.begin();this.image(scorched?'backdrop_board_scorched':'backdrop_board',0,0);
    this.text(state.score.toLocaleString('en-US'),109,30,{font:'GoldScore',align:'center',maxWidth:190});
    const floor=state.levelStartScore??state.currentLevelScore??0,ceil=state.nextLevelScore??3000;
    this.ctx.save();this.ctx.beginPath();this.ctx.rect(14,50,193*Math.max(0,Math.min(1,(state.score-floor)/Math.max(1,ceil-floor))),30);this.ctx.clip();this.image('progress_green',14,50);this.ctx.restore();
    this.text('LEVEL '+state.level,111,77,{font:'Lockergnome24',color:'#b99251',align:'center',maxWidth:195});
    this.text('VOER IN',111,121,{font:'Lockergnome14Outline',align:'center'});
    if(preview.word){this.text(preview.word,110,150,{font:'Verdana16Bold',align:'center',color:preview.valid?'#eaff70':'#f7ce81',maxWidth:195});if(preview.valid)this.text(preview.score+' punten',110,171,{font:'Verdana10Bold',align:'center',color:'#f7cf7d'})}
    this.text('OPTIES',110,205,{font:'Lockergnome14Outline',align:'center'});
    this.text('SPEL STOPPEN',110,467,{font:'Lockergnome14Outline',align:'center'});
    const danger=state.board.some((t,i)=>t.type==='fire'&&tilePosition(i).row===HEIGHTS[tilePosition(i).column]-1);
    this.drawLex({...state,gameOver:scorched},danger,time);
    const panel=this.bonusPanel.advance(time,state.bonusWord,state.gameOver);
    if(panel.y<480){this.image('backdrop_bonus',10,panel.y);if(panel.word)this.text(panel.word,112,panel.y+25,{font:'CourierFinalDraft20Bold',color:'#d8c22e',align:'center',maxWidth:194});
      if(panel.glow>0&&!state.gameOver){const wave=Math.cos((panel.tick%48)/48*-6.28318)*2.5;this.ctx.save();this.ctx.globalAlpha=Math.min(1,panel.glow);this.image('bonusarrow_left',Math.trunc(4+wave),panel.y);this.image('bonusarrow_right',Math.trunc(200-wave),panel.y);this.image('bonusarrow_top',100,Math.trunc(panel.y-38+wave));this.ctx.restore();}}

    if(!scorched && !highlight && !state.selected.length && !this.animations.size &&
        (!this.spin || time-this.spin.time>=1000)){
      this.stationary(state.board,time);
    }else{
      this.lastStrips=null;
      const boardPositions=new Map();
      for(let i=0;i<state.board.length;i++){
        let tile=state.board[i];const p=tilePosition(i);boardPositions.set(tile.id,p);let {x,y}=p;
        const anim=this.animations.get(tile.id);if(anim){const ticks=Math.max(0,Math.floor((time-anim.time)/10));x=anim.fromX;y=Math.min(p.y,anim.fromY+(anim.velocity??0)*ticks+.1*ticks*(ticks+1));if(time-anim.time>=anim.duration){x=p.x;y=p.y;this.animations.delete(tile.id)}}
        const selected=state.selected.includes(i),match=highlight&&tile.letter.startsWith(highlight);
        // Native even columns include an unused row0 above the visible seven tiles.
        const spin=this.spin&&tile.type!=='fire'?spinFrame(time-this.spin.time,p.column,p.row+(p.column%2?0:1)):0;
        if(this.spin&&time-this.spin.time<1000&&spin<=0)tile=this.spin.old.get(tile.id)??tile;
        if(this.spin&&time-this.spin.time<1000&&spin>0&&spin<8){this.ctx.drawImage(this.images.tile_spin_fx,0,(spin-1)*57,57,57,x,y,57,57);continue;}
        const gem=tile.type==='diamond'||tile.type==='sapphire';
        this.tileFace(this.ctx,tile,x,y,selected,scorched);
        if(match){this.ctx.strokeStyle='#ecff2f';this.ctx.lineWidth=3;this.ctx.strokeRect(x+3,y+3,51,51);this.ctx.fillStyle='#faff0033';this.ctx.fillRect(x+3,y+3,51,51)}
        this.tileGlow(state.board,i,p,x,y,time,scorched,gem);

      }
      this.lastBoard=boardPositions;
      this.previousTiles=new Map(state.board.map(t=>[t.id,{...t}]));
    }
    for(let j=1;j<state.selected.length;j++){
      const a=tilePosition(state.selected[j-1]),b=tilePosition(state.selected[j]),x=(a.x+b.x)/2+28,y=(a.y+b.y)/2+28;
      const up=b.y<a.y,rect=b.x===a.x?(up?[29,0,20,24]:[29,61,20,22]):b.x<a.x?(up?[0,15,20,20]:[0,50,21,20]):(up?[54,15,21,20]:[54,50,21,21]);
      const [sx,sy,w,h]=rect;this.ctx.drawImage(this.images.arrows,sx,sy,w,h,x-w/2,y-h/2,w,h);
    }
    for(const burn of this.burning){
      const age=time-burn.time;if(age<0||age>=770||burn.heatOnly)continue;
      const tile=burn.tile;if(!tile)continue;const {x,y}=burn,type=tile.type==='normal'?'':'_'+tile.type;
      this.ctx.drawImage(this.images['tile'+type],0,0,57,57,x,y,57,57);
      const letter=tile.letter==='QU'?'Q':tile.letter,letters=this.tinted('font_tile_letters','#000000');
      this.ctx.drawImage(letters,0,(letter.charCodeAt(0)-65)*59,59,59,x,y,59,59);
      const value=tile.value??this.letterValues?.[letter]??1;if(value>0)this.ctx.drawImage(this.images.font_tile_digits,0,Math.min(9,value)*15,15,15,x+39,y+38,15,15);
    }
    this.burning=this.burning.filter(b=>time-b.time<770);
    for(const particle of this.particles){const age=time-particle.time;if(age<0||age>particle.duration)continue;const t=age/1000;this.ctx.save();this.ctx.globalAlpha=1-age/particle.duration;this.ctx.globalCompositeOperation='lighter';const sprite=this.images.fx_spark_sm;this.ctx.drawImage(sprite,0,Math.min(5,Math.floor(age/80))*5,5,5,particle.x+particle.vx*t,particle.y+particle.vy*t+120*t*t,5,5);this.ctx.restore()}this.particles=this.particles.filter(p=>time-p.time<p.duration);
    for(const fed of this.fedTiles){const age=time-fed.time;if(age<0||age>=fed.duration)continue;const frame=fed.frames[Math.min(fed.frames.length-1,Math.floor(age/10))],{x,y,size}=frame;this.ctx.save();this.ctx.translate(x,y);this.ctx.scale(size,size);if(fed.tile.type==='fire')this.ctx.drawImage(this.images.tile_fire,0,0,57,57,0,0,57,57);else this.image('tile'+(fed.tile.type==='normal'?'':'_'+fed.tile.type),0,0);const letter=fed.tile.letter==='QU'?'Q':fed.tile.letter,letters=this.tinted('font_tile_letters','#000000');this.ctx.drawImage(letters,0,(letter.charCodeAt(0)-65)*59,59,59,0,0,59,59);const value=fed.tile.value??this.letterValues?.[letter]??1;if(value>0)this.ctx.drawImage(this.images.font_tile_digits,0,Math.min(9,value)*15,15,15,39,38,15,15);this.ctx.restore()}this.fedTiles=this.fedTiles.filter(f=>time-f.time<f.duration);
    for(const p of this.nativeParticles){if(time<p.time)continue;const q=particleState(p,time);if(q.life<=0||q.y>490)continue;const key=['fx_spark_sm','fx_spark_med','fx_spark_lrg','fx_ember_sm'][p.kind],img=this.images[key],horizontal=p.kind===3,w=horizontal?img.height:img.width;this.ctx.save();this.ctx.globalCompositeOperation='lighter';this.ctx.drawImage(img,horizontal?q.frame*w:0,horizontal?0:q.frame*w,w,w,Math.trunc(q.x)-Math.trunc(w/2),Math.trunc(q.y)-Math.trunc(w/2),w,w);this.ctx.restore();}
    this.nativeParticles=this.nativeParticles.filter(p=>time<p.time||particleState(p,time).life>0);
    if(death&&time>=death.charAt&&time<death.doneAt){this.ctx.save();this.ctx.globalCompositeOperation='lighter';const value=Math.max(0,255-Math.floor((time-death.charAt)/10)*2.55);this.ctx.fillStyle=`rgb(${value} ${value} ${value})`;this.ctx.fillRect(0,0,640,480);this.ctx.restore();}
    for(const label of this.countdownMessages){const age=time-label.time;if(age>=0&&age<2000){const width=this.measure(label.text,'LockergnomeSmallColor')+5,x=Math.max(226,Math.min(233,638-width));this.ctx.globalAlpha=floatingAlpha(age);this.text(label.text,x,label.y-Math.floor(age/20),{font:'LockergnomeSmallColor'});this.ctx.globalAlpha=1;}}this.countdownMessages=this.countdownMessages.filter(c=>time-c.time<2000);
    if(this.message){const age=time-this.message.time,lifetime=Math.max(150,Math.min(600,Math.trunc(this.message.score/3)))*10;if(age>=0&&age<lifetime){const label='+'+this.message.score,width=this.measure(label,'GoldScore')+5,x=Math.max(226,Math.min(638-width,(this.message.x??430)-Math.trunc(width/2)));this.ctx.globalAlpha=floatingAlpha(age,lifetime);this.text(label,x,(this.message.y??220)-Math.floor(age/20),{font:'GoldScore'});this.ctx.globalAlpha=1;}}
    this.drawHover(time,state);
  }
}
