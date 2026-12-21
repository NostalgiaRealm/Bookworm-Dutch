import {position} from './engine.js';
import {nativePointerEvent} from './native-input.js';

// DOM capture stays in main.js. The original Board handlers mutate selection
// and request submission; the browser controller owns the resulting animation.
export class SelectionGesture {
  constructor(engine,onSound){this.engine=engine;this.onSound=onSound;this.active=false;this.nativeMode=0;}
  dispatch(phase,index,clickCount=1){
    const result=nativePointerEvent(this.engine.state,phase,index,{
      mode:this.nativeMode,clickCount,dictionary:this.engine.dictionary,
    });
    this.nativeMode=result.mode;
    if(this.onSound)result.sounds.forEach(this.onSound);
    return result;
  }
  begin(index,clickCount=1){
    if(!position(index))return false;
    this.active=true;this.nativeMode=this.engine.state.selected.length?1:0;
    this.dispatch('down',index,clickCount);
    return true;
  }
  move(index){if(this.active)this.dispatch('drag',index);}
  end(index,onAnchor){
    if(!this.active)return 'none';
    const result=this.dispatch('up',index);this.active=false;
    if(!position(index))return 'clear';
    if(!result.submitRequested)return 'none';
    if(this.engine.preview().valid){
      // The native SubmitWord callback uses the selected tail, even when
      // the release hit a different tile. Preserve its logical coordinates.
      onAnchor?.(result.anchor);
      return 'submit';
    }
    return result.submissionMode===3?'reject':'none';
  }
  cancel(){this.active=false;}
}
