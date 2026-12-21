import {fileBytes} from './download.js';
// Word notes are 100 ms apart. Skip missed cues instead of replaying a
// backlog of clicks and notes together when the effects pack finally loads.
const MAX_EFFECT_LATENESS = 0.1; // AudioContext seconds
export class AudioManager{
  constructor(settings) {
    this.settings = settings;
    this.extension = new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3';
    // WebKit can silently jump into the middle of a Blob after a music
    // change, even when play() succeeds. Both Ogg and MP3 are affected.
    const ua = globalThis.navigator?.userAgent ?? '';
    this.decodeMusic = ua.includes('AppleWebKit/') && !/\b(?:Chrome|Chromium)\//.test(ua);
    this.context = null;
    this.buffers = new Map();
    this.effects = new Set();
    this.music = null;
    this.track = null;
    this.unlocked = false;
    this.suspended = false;
    this.effectGeneration = 0;
  }
  async unlock(){
    if(!this.context)this.context=new (window.AudioContext||window.webkitAudioContext)();
    await this.context.resume();this.unlocked=true;this.suspended=false;
    this.resumeMusic();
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
  playMusic(track) {
    if (this.track === track) return;
    this.track = track;
    this.loadMusic(track, this.extension);
  }

  stopMusic() {
    const current = this.music;
    this.music = null;
    if (!current) return;
    const {media, url, source, gain} = current;
    if (media) {
      media.onended = media.onerror = null;
      media.pause();
      media.removeAttribute('src');
      media.load();
      URL.revokeObjectURL(url);
    }
    if (source) {
      source.onended = null;
      if (current.started) source.stop();
      source.disconnect();
      gain.disconnect();
    }
  }

  async loadMusic(name, ext) {
    this.stopMusic();
    // A track change invalidates every callback belonging to the old request,
    // including errors delivered both by play() and by a media error event.
    const current = this.music = {};
    const loop = name !== 'menu' && !name.endsWith('gameover');
    const ended = () => {
      if (current !== this.music) return;
      if (name === 'menu') this.loadMusic('menu-loop', ext);
      else this.stopMusic();
    };
    current.failed = () => {
      if (current !== this.music) return;
      if (ext === 'ogg') this.loadMusic(name, 'mp3');
      else {
        this.stopMusic();
        this.track = null;
        console.warn('Muziek niet geladen:', name);
      }
    };
    try {
      const bytes = await fileBytes('music/' + name + '.' + ext);
      if (current !== this.music) return;
      if (this.decodeMusic && this.context) {
        // Decode one track at a time. Never cache decoded songs with the
        // short effects: the longest song occupies about 67 MiB at 44.1 kHz.
        if (this.musicDecode) await this.musicDecode;
        if (current !== this.music) return;
        const decoding = this.context.decodeAudioData(bytes);
        this.musicDecode = decoding.then(() => {}, () => {});
        const buffer = await decoding;
        if (current !== this.music) return;
        const source = current.source = this.context.createBufferSource();
        const gain = current.gain = this.context.createGain();
        source.buffer = buffer;
        source.loop = loop;
        source.onended = ended;
        gain.gain.value = this.settings.music;
        source.connect(gain);
        gain.connect(this.context.destination);
      } else {
        const media = current.media = new Audio();
        media.volume = this.settings.music;
        media.loop = loop;
        media.onended = ended;
        media.onerror = current.failed;
        const type = ext === 'ogg' ? 'audio/ogg' : 'audio/mpeg';
        current.url = URL.createObjectURL(new Blob([bytes], {type}));
        media.src = current.url;
      }
      this.resumeMusic();
    } catch {
      current.failed();
    }
  }

  resumeMusic() {
    const current = this.music;
    if (!current || !this.unlocked || this.suspended) return;
    if (current.media) {
      current.media.play().catch(error => {
        if (error.name === 'NotSupportedError') current.failed();
      });
    } else if (current.source && !current.started) {
      // The context clock freezes on pause. A resumed source keeps its offset.
      current.source.start();
      current.started = true;
    }
  }

  update() {
    if (!this.settings.sound) this.stopEffects();
    if (this.music?.media) this.music.media.volume = this.settings.music;
    if (this.music?.gain) this.music.gain.gain.value = this.settings.music;
  }

  pause() {
    this.suspended = true;
    this.music?.media?.pause();
    this.context?.suspend();
  }

  resume() {
    this.suspended = false;
    if (!this.unlocked) return;
    this.context?.resume();
    this.resumeMusic();
  }
}
