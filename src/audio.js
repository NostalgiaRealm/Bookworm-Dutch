import {fileBytes} from './download.js';
// Word notes are 100 ms apart. Skip missed cues instead of replaying a
// backlog of clicks and notes together when the effects pack finally loads.
const MAX_EFFECT_LATENESS = 0.1; // AudioContext seconds
export class AudioManager{
  constructor(settings){this.settings=settings;this.extension=new Audio().canPlayType('audio/ogg; codecs="vorbis"')?'ogg':'mp3';this.context=null;this.buffers=new Map();this.effects=new Set();this.music=null;this.track=null;this.unlocked=false;this.suspended=false;this.generation=0;this.effectGeneration=0}
  async unlock(){
    if(!this.context)this.context=new (window.AudioContext||window.webkitAudioContext)();
    await this.context.resume();this.unlocked=true;this.suspended=false;
    if(this.music&&!this.suspended)this.music.play().catch(()=>{});
    for(const name of ['nextselect','buttonclick','wordcomplete','bonuscomplete','bonusword','bad','chomp','piece_hit','flametile','tileburn','warning',...Array.from({length:9},(_,i)=>'up'+(i+1))])this.loadEffect(name).catch(()=>{});
  }
  loadEffect(name){
    if (!this.buffers.has(name)) {
      const decode = ext => fileBytes('sounds/'+name+'.'+ext).then(bytes => this.context.decodeAudioData(bytes));
      const loading = decode(this.extension).catch(error => {
        if (this.extension === 'ogg') return decode('mp3');
        throw error;
      }).catch(error => { this.buffers.delete(name); throw error; });
      this.buffers.set(name,loading);
    }
    return this.buffers.get(name);
  }
  async effect(name,volume=1,delay=0){
    if(!this.unlocked||!this.settings.sound||this.suspended)return;
    const at=this.context.currentTime+delay/1000,generation=this.effectGeneration;
    try{
      const buffer=await this.loadEffect(name);
      if(this.suspended||!this.settings.sound||generation!==this.effectGeneration)return;
      if(this.context.currentTime-at>=MAX_EFFECT_LATENESS)return;
      const source=this.context.createBufferSource(),gain=this.context.createGain();
      source.buffer=buffer;gain.gain.value=this.settings.sound*volume;source.connect(gain);gain.connect(this.context.destination);this.effects.add(source);source.start(Math.max(at,this.context.currentTime));source.onended=()=>{this.effects.delete(source);source.disconnect();gain.disconnect()};
    }catch(e){console.warn('Geluid niet geladen:',name,e.message)}
  }
  sequence(events=[]){for(const event of events)this.effect(event.name,event.volume??1,event.delay??0)}
  stopEffects(){this.effectGeneration++;for(const source of this.effects){try{source.stop()}catch{}}this.effects.clear()}
  playMusic(track){
    if (this.track===track) return;
    this.track=track;
    const generation = ++this.generation;
    if (this.music) {
      this.music.pause();
      this.music.removeAttribute('src');
      this.music.load();
    }
    if (this.musicURL) URL.revokeObjectURL(this.musicURL);
    this.musicURL = null;
    const music = this.music = new Audio();
    music.volume=this.settings.music;
    const load = async (name,ext) => {
      const bytes = await fileBytes('music/'+name+'.'+ext);
      if (this.generation !== generation) return;
      if (this.musicURL) URL.revokeObjectURL(this.musicURL);
      this.musicURL = URL.createObjectURL(new Blob([bytes],{type:ext==='ogg'?'audio/ogg':'audio/mpeg'}));
      music.loop = name!=='menu' && !name.endsWith('gameover');
      music.onended = name==='menu' ? () => load('menu-loop',ext) : null;
      music.onerror = () => {
        if (generation !== this.generation) return;
        if (ext==='ogg') void load(name,'mp3');
        else { this.track = null; console.warn('Muziek niet geladen:',name); }
      };
      music.src=this.musicURL;
      if (this.unlocked&&!this.suspended) music.play().catch(()=>{});
    };
    void load(track,this.extension);
  }
  update(){
    if(!this.settings.sound)this.stopEffects();
    if(this.music)this.music.volume=this.settings.music;
  }
  pause(){this.suspended=true;this.music?.pause();this.context?.suspend()}
  resume(){this.suspended=false;if(this.unlocked){this.context?.resume();this.music?.play().catch(()=>{})}}
}
