// Some touch UAs deliver down/up on the next button after a swipe but
// suppress its compatibility click. Honour a completed tap exactly once.
export function boardButton(el, action, onPress) {
  let finger, handledAt=-Infinity;
  el.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.pointerType==='touch') finger=e.pointerId;
    if (e.isPrimary && e.button===0) onPress?.();
  });
  el.addEventListener('pointercancel', e => { if (finger===e.pointerId) finger=undefined; });
  el.addEventListener('pointerup', e => {
    if (finger===undefined || finger!==e.pointerId) return;
    finger=undefined;
    const rect=el.getBoundingClientRect();
    if (e.clientX<rect.left || e.clientX>=rect.right || e.clientY<rect.top || e.clientY>=rect.bottom) return;
    handledAt=e.timeStamp;
    action(e);
  });
  el.addEventListener('click', e => {
    if (e.detail && e.timeStamp-handledAt<650 &&
        (e.pointerType==='touch' || e.sourceCapabilities?.firesTouchEvents || !e.pointerType)) return;
    action(e);
  });
}
