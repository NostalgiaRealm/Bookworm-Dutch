// REA 440c20/440db0. Two independently bouncing edges tilt the arriving book.
const frames=[{y:-150,angle:0,reveal:0}];
let left=-150,right=-174,lv=0,rv=0,settled=false,phase=0;
while(frames.length<1000&&phase<Math.PI/2){
  if(!settled){
    lv+=.15;left+=lv;if(left>75){left=75;lv*=-.4;if(lv>-.5)lv=0}
    rv+=.15;right+=rv;if(right>75){right=75;rv*=-.4;if(rv>-.5)rv=0}
    settled=lv===0&&rv===0;
  }else phase=Math.min(Math.PI/2,phase+.03);
  frames.push({y:(left+right)/2,angle:settled?0:Math.atan2(right-left,490),reveal:Math.sin(phase)});
}
export const BOOK_ENTRANCE_MS=(frames.length-1)*10;
export function bookMotion(elapsed){return frames[Math.min(frames.length-1,Math.max(0,Math.floor(elapsed/10)))];}
