// Showing a dialog can replace the pressed control. On release a browser
// may target the new dialog or its backdrop with a compatibility click.
export function consumeRelease(){
  const controller=new AbortController();
  const opts={capture:true,signal:controller.signal};
  const clear=()=>controller.abort();
  document.addEventListener('pointerdown',clear,opts);
  // A compatibility mousedown can move a newly opened range input before
  // its click fires. A real new press always clears this guard above.
  document.addEventListener('mousedown',e=>{
    e.preventDefault();e.stopImmediatePropagation();
  },opts);
  document.addEventListener('click',e=>{
    if(e.detail>0){e.preventDefault();e.stopImmediatePropagation()}
    clear();
  },opts);
}

// Keep native single taps and page scrolling. Handle long presses on the
// tile, including its power switch, without issuing the normal click.
export function bindDeviceHold(root,open){
  const selector='[data-section="devices"] .tile';
  let hold=null;
  function cancel(){
    if(!hold)return;
    clearTimeout(hold.timer);hold=null;
  }
  function show(tile){
    const id=tile.dataset.id||tile.querySelector('[data-id]')?.dataset.id;
    const block=tile.closest('[data-block]')?.dataset.block;
    if(id&&block&&tile.isConnected)open(block,id);
  }
  document.addEventListener('pointerdown',e=>{
    if(hold){cancel();return}
    const tile=e.target.closest(selector);
    if(!e.isPrimary||e.button!==0||!tile||!root.contains(tile)||document.body.classList.contains('busy'))return;
    hold={id:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
      hold=null;
      if(document.hidden||document.body.matches('.busy,.pulling')||!tile.isConnected)return;
      consumeRelease();show(tile);
    },480)};
  },true);
  document.addEventListener('pointermove',e=>{
    if(hold?.id===e.pointerId&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>10){
      cancel();consumeRelease();
    }
  },true);
  for(const type of ['pointercancel','pointerup'])document.addEventListener(type,cancel,true);
  document.addEventListener('visibilitychange',cancel);
  window.addEventListener('blur',cancel);
  window.addEventListener('scroll',cancel,{passive:true});
  // The sheet can open under the finger before iOS starts selecting text.
  // Cover both targets without cancelling touchstart, so the page can scroll.
  function deviceText(node){
    const el=node?.nodeType===Node.TEXT_NODE?node.parentElement:node;
    return el?.closest?.('[data-section="devices"],dialog:has(#deviceQuick)')&&
      !el.closest('input,textarea,select,[contenteditable]');
  }
  for(const type of ['selectstart','contextmenu'])document.addEventListener(type,e=>{
    if(deviceText(e.target))e.preventDefault();
  },true);
  document.addEventListener('selectionchange',()=>{
    const s=document.getSelection();
    if(s&&!s.isCollapsed&&(deviceText(s.anchorNode)||deviceText(s.focusNode)))s.removeAllRanges();
  });
  root.addEventListener('keydown',e=>{
    const tile=e.target.closest(selector);
    if(tile&&e.shiftKey&&e.key==='Enter'){
      e.preventDefault();cancel();show(tile);
    }
  });
  return ()=>!!hold;
}
