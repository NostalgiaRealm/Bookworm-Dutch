import {position} from './engine.js';

// Native board handlers: down 423520, drag 423750, up 429970.
// DOM pointer ownership/capture stays in main.js; this models one gesture.
export class SelectionGesture {
  constructor(engine){this.engine=engine;this.active=false;this.mode='select';}
  begin(index,clickCount=1){
    if(!position(index))return false;
    this.active=true;this.mode='select';
    const selected=this.engine.state.selected;
    if(selected.length>1&&(clickCount>1||index===selected.at(-1)))this.mode='submit';
    else if(clickCount>1&&selected.length)this.engine.clearSelection();
    else this.engine.select(index);
    return true;
  }
  move(index){
    const selected=this.engine.state.selected;
    if(!this.active||!position(index)||!selected.length||index===selected.at(-1))return;
    // Native arms release even if this tile cannot extend the path.
    this.mode='drag';
    this.engine.select(index,{drag:true});
  }
  end(index){
    if(!this.active)return 'none';
    // The native message loop delivers the release coordinates as a final drag.
    this.move(index);
    this.active=false;
    if(!position(index)){this.engine.clearSelection();return 'clear';}
    if(this.mode==='select'||!this.engine.state.selected.length)return 'none';
    if(this.engine.preview().valid)return 'submit';
    return this.mode==='submit'?'reject':'none';
  }
  cancel(){this.active=false;}
}
