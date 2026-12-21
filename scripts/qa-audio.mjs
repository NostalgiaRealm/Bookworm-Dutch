// Passive meters. Observe the actual effects at the destination connection and
// advancing music playback. Do not fetch test samples or replace the audio path.
export function audioProbe() {
  const meter = window.routeAudio = {peak:0, connections:0, music:false, seconds:0};
  // The longest effect is under 4 s. The shortest music track is 7.8 s.
  // Observe each gain separately so music cannot satisfy the effects check.
  const songs = new WeakSet(), meters = new Map(), buffer = new Float32Array(2048);
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(...args) {
    const value = connect.apply(this,args);
    if (this instanceof AudioBufferSourceNode && this.buffer?.duration > 5) songs.add(args[0]);
    if (args[0] === this.context.destination) {
      const song = songs.has(this);
      if (!meters.has(song)) meters.set(song, this.context.createAnalyser());
      const analyser = meters.get(song);
      connect.call(this, analyser);
      if (song) analyser.startTime = this.context.currentTime;
      else meter.connections++;
    }
    return value;
  };
  setInterval(() => {
    for (const [song, node] of meters) {
      node.getFloatTimeDomainData(buffer);
      if (song) {
        if (buffer.some(v => v !== 0)) {
          meter.music = true;
          meter.path = "Web Audio";
          meter.seconds = Math.max(meter.seconds, node.context.currentTime - node.startTime);
        }
      } else {
        for (const v of buffer) meter.peak = Math.max(meter.peak,Math.abs(v));
      }
    }
  },50);
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function(...args) {
    this.addEventListener('timeupdate', () => {
      if (this.volume>0 && !this.muted && !this.paused && this.currentTime>0) {
        meter.music = true;
        meter.path = "media";
        meter.seconds = Math.max(meter.seconds,this.currentTime);
      }
    });
    return play.apply(this,args);
  };
}
