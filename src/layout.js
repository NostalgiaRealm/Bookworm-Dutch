export const PORTRAIT = {width:420,height:664,boardX:0,boardY:176,boardScale:420/415};
export function usePortrait(width,height,screen){return width<height&&width<760&&['title','menu','board','tutorial','scores'].includes(screen)}
export function boardToPortrait(x,y){return {x:(x-225)*PORTRAIT.boardScale,y:PORTRAIT.boardY+y*PORTRAIT.boardScale}}
export function portraitToBoard(x,y){return {x:x/PORTRAIT.boardScale+225,y:(y-PORTRAIT.boardY)/PORTRAIT.boardScale}}
export function fitStage(width,height,portrait=false,screen='board'){const w=portrait?PORTRAIT.width:640,h=portrait?(screen==='tutorial'?730:screen==='scores'?600:PORTRAIT.height):480;return {width:w,height:h,scale:Math.min(width/w,height/h)}}

// Keep the original Dutch artwork at native resolution on small landscape
// touch screens. The portrait compositor uses crops from a 2x surface.
export function backingScale(portrait,scale,touchPoints){
  return !portrait && scale<=1 && touchPoints>0 ? 1 : 2;
}
