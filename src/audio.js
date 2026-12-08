const BASE=import.meta.env.BASE_URL+'assets/';
export class AudioManager{
  constructor(settings){this.settings=settings;this.extension=new Audio().canPlayType('audio/ogg; codecs="vorbis"')?'ogg':'mp3';this.context=null;this.buffers=new Map();this.effects=new Set();this.music=null;this.track=null;this.unlocked=false;this.suspended=false;this.generation=0;this.effectGeneration=0}
  async unlock(){
    if(!this.context)this.context=new (window.AudioContext||window.webkitAudioContext)();
    await this.context.resume();this.unlocked=true;this.suspended=false;
    if(this.music&&!this.suspended)this.music.play().catch(()=>{});
    for(const name of ['nextselect','buttonclick','wordcomplete','bonuscomplete','bonusword','bad','chomp','piece_hit','flametile','tileburn','warning',...Array.from({length:9},(_,i)=>'up'+(i+1))])this.loadEffect(name).catch(()=>{});
  }
  loadEffect(name){if(!this.buffers.has(name))this.buffers.set(name,fetch(BASE+'sounds/'+name+'.'+this.extension).then(r=>{if(!r.ok)throw Error(name);return r.arrayBuffer()}).then(b=>this.context.decodeAudioData(b)));return this.buffers.get(name)}
  async effect(name,volume=1,delay=0){
    if(!this.unlocked||!this.settings.sound||this.suspended)return;
    const at=this.context.currentTime+delay/1000,generation=this.effectGeneration;
    try{
      const buffer=await this.loadEffect(name);
      if(this.suspended||generation!==this.effectGeneration)return;
      const source=this.context.createBufferSource(),gain=this.context.createGain();
      source.buffer=buffer;gain.gain.value=this.settings.sound*volume;source.connect(gain);gain.connect(this.context.destination);this.effects.add(source);source.start(Math.max(at,this.context.currentTime));source.onended=()=>{this.effects.delete(source);source.disconnect();gain.disconnect()};
    }catch(e){console.warn('Geluid niet geladen:',name,e.message)}
  }
  sequence(events=[]){for(const event of events)this.effect(event.name,event.volume??1,event.delay??0)}
  stopEffects(){this.effectGeneration++;for(const source of this.effects){try{source.stop()}catch{}}this.effects.clear()}
  playMusic(track){
    if(this.track===track)return;
    this.track=track;this.generation++;
    if(this.music){this.music.pause();this.music.removeAttribute('src');this.music.load()}
    this.music=new Audio(BASE+'music/'+track+'.'+this.extension);
    this.music.volume=this.settings.music;this.music.loop=track!=='menu'&&!track.endsWith('gameover');
    if(track==='menu')this.music.onended=()=>{if(this.track==='menu'){this.music.src=BASE+'music/menu-loop.'+this.extension;this.music.loop=true;if(!this.suspended)this.music.play().catch(()=>{})}};
    if(this.unlocked&&!this.suspended)this.music.play().catch(()=>{});
  }
  update(){if(this.music)this.music.volume=this.settings.music}
  pause(){this.suspended=true;this.music?.pause();this.context?.suspend()}
  resume(){this.suspended=false;if(this.unlocked){this.context?.resume();this.music?.play().catch(()=>{})}}
}
