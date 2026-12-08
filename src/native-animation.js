// Recovered from the activated Dutch executable. All times use its 10ms tick.
export const TICK=10;
export function glowPhases(time){const tick=Math.max(0,Math.floor(time/TICK));return {green:(176-Math.abs((tick*2%256)-128))/255,gold:(128-Math.abs((tick%128)-64))/255,fire:(255-Math.abs((tick*4%510)-255))/255,fire1:Math.floor(tick/6)%5,fire2:Math.floor(tick/8)%5};}
export function spinFrame(age,column,row){return Math.trunc((Math.min(1,Math.max(0,Math.floor(age/TICK)/100))*4.75-(column+row)*.25)*8);}
export function fallingY(from,velocity,age){const ticks=Math.max(0,Math.floor(age/TICK));return from+velocity*ticks+.1*ticks*(ticks+1);}
export function floatingAlpha(age,lifetime=2000){return Math.max(0,Math.min(1,(lifetime-Math.floor(age/TICK)*TICK)/100));}
export function pageSlide(age){return 1-Math.sin(Math.min(Math.PI/2,Math.floor(Math.max(0,age)/TICK)*.055));}
export function particleState(particle,time){const n=Math.max(0,Math.floor((time-particle.time)/TICK)),life=particle.life-n*particle.decay;return {x:particle.x+particle.vx*n,y:particle.y+particle.vy*n+particle.gravity*n*(n+1)/2,life,frame:Math.max(0,Math.min(particle.frames-1,particle.frames-Math.trunc(particle.frames*life-1)-1))};}
export class LexSpring{
  constructor(x=60,y=210){this.x=x;this.y=y;this.targetX=x;this.targetY=y;this.vx=0;this.vy=0;this.angle=0;this.angleVelocity=.004;this.time=null;}
  target(x,y){this.targetX=x;this.targetY=y;}
  get moving(){return this.x!==this.targetX||this.y!==this.targetY;}
  advance(time){if(this.time===null){this.time=time;return;}const ticks=Math.max(0,Math.floor((time-this.time)/TICK));this.time+=ticks*TICK;for(let n=0;n<ticks;n++){
    this.angle+=this.angleVelocity;this.angleVelocity-=this.angle*.0004;this.angle*=.99;
    const ax=(this.targetX-this.x)*.0515;this.vx+=ax;if(Math.abs(this.vx)>.1)this.vx*=.54;else {this.x=this.targetX;this.vx=0;}this.angle+=ax*.01;
    this.vy+=(this.targetY-this.y)*.0515;if(Math.abs(this.vy)>.1)this.vy*=.54;else {this.y=this.targetY;this.vy=0;}
    this.x+=this.vx;this.y+=this.vy;
  }}
}
export class BonusPanel{
  constructor(){this.y=480;this.target=480;this.word='';this.phase='hidden';this.glow=0;this.time=null;this.tick=0;}
  finish(time){this.advance(time,this.word);this.word='';this.target=480;this.phase='leaving';this.glow=10;}
  advance(time,nextWord='',gameOver=false){
    if(this.time===null)this.time=time;
    const ticks=Math.max(0,Math.floor((time-this.time)/10));this.time+=ticks*10;
    const enter=()=>{this.word=nextWord;this.target=410;this.phase='entering';this.glow=10;};
    if(gameOver){this.word='';this.target=480;this.phase='leaving';}
    else if(this.phase==='hidden'&&nextWord)enter();
    for(let n=0;n<ticks;n++){
      this.tick++;this.glow=Math.max(0,this.glow-.025);
      if(this.tick%2===0&&this.y!==this.target){this.y+=Math.sign(this.target-this.y)*2;if(Math.abs(this.y-this.target)<2)this.y=this.target;}
      if(this.phase==='leaving'&&this.y===480){this.phase='hidden';if(nextWord&&!gameOver)enter();}
      else if(this.phase==='entering'&&this.y===410)this.phase='visible';
    }
    return this;
  }
}
