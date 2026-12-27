const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const homeCamera=()=>({zoom:1,x:0,y:0});
export const orientation={yaw:-.28,tilt:1.08};

// Opening the dimmer can replace the pressed pin. On release a browser
// may target the new dialog or its backdrop with a compatibility click.
function consumeRelease(){
  const controller=new AbortController();
  const opts={capture:true,signal:controller.signal};
  const clear=()=>controller.abort();
  document.addEventListener('pointerdown',clear,opts);
  document.addEventListener('click',e=>{
    if(e.detail>0){e.preventDefault();e.stopImmediatePropagation()}
    clear();
  },opts);
}

// Pointer coordinates and pan offsets are in CSS pixels. Pinching keeps
// the same part of the home between the user's fingers, including after a pan.
export function bindGestures(stage,state,render,large,pager){
  const camera=state.camera;
  const pointers=new Map();
  const stack=state.mode==='3d';
  const canZoom=stack||large&&state.mode==='map';
  let base=null,moved=false,swipe=null,hold;
  const cancelHold=()=>{clearTimeout(hold);hold=null};
  const openDimmer=btn=>btn.dispatchEvent(new CustomEvent('roomdim',{bubbles:true}));
  const blocked=()=>!!state.flight||pager?.settling||document.body.matches('.busy,.pulling');
  function controls(){
    const box=stage.closest('.houseView');
    box.classList.toggle('zoomed',camera.zoom>1);
    const zoom=box.querySelector('[data-camera="in"]');
    if(!zoom)return;
    zoom.disabled=camera.zoom>=4;
    box.querySelector('[data-camera="out"]').disabled=camera.zoom<=1;
    const angle=box.querySelector('[name="tilt"]');
    if(angle)angle.value=Math.round(state.tilt*180/Math.PI);
    box.querySelector('[data-camera="reset"]').textContent=Number(camera.zoom.toFixed(1)).toLocaleString('nb-NO')+'×';
  }
  function zoom(value,from={x:0,y:0},to=from,start=camera){
    const next=clamp(value,1,4),ratio=next/start.zoom;
    camera.x=next===1?0:to.x-(from.x-start.x)*ratio;
    camera.y=next===1?0:to.y-(from.y-start.y)*ratio;
    camera.zoom=next;
    controls();render();
  }
  function command(key){
    if(blocked())return;
    if(key==='reset'){
      Object.assign(state,orientation);
      zoom(1);
    }else if(key==='in'||key==='out')zoom(camera.zoom+(key==='in' ? .5 : -.5));
    else if(stack){
      state.yaw+=(key==='left'?-1:1)*Math.PI/8;
      render();
    }
  }
  const coords=e=>{
    const b=stage.getBoundingClientRect();
    return {x:e.clientX-b.left-b.width/2,y:e.clientY-b.top-b.height/2};
  };
  function gesture(){
    const [a,b]=pointers.values();
    if(!a)return null;
    return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y))}:a;
  }
  function rebase(){base={point:gesture(),camera:{...camera},yaw:state.yaw,tilt:state.tilt}}
  stage.onpointerdown=e=>{
    if(e.button!==0||blocked())return;
    if(pointers.size>=2)return;
    const button=e.target.closest('button');
    cancelHold();
    if(!pointers.size){
      moved=false;
      swipe=pager&&camera.zoom===1&&e.isPrimary?{x:e.clientX,y:e.clientY}:null;
      if(e.isPrimary&&button?.dataset.do==='roomPower'){
        hold=setTimeout(()=>{
          if(!stage.isConnected||document.hidden||blocked()||moved)return;
          moved=true;swipe=null;
          consumeRelease();openDimmer(button);
        },480);
      }
    }else{moved=true;swipe=null;pager?.reset()}
    pointers.set(e.pointerId,coords(e));
    if(e.isTrusted)(button||stage).setPointerCapture(e.pointerId);
    rebase();
  };
  stage.onpointermove=e=>{
    if(!pointers.has(e.pointerId)||blocked())return;
    // Measure against the original screen coordinate, not the moving map.
    if(swipe){
      const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
      pointers.set(e.pointerId,{x:base.point.x+dx,y:base.point.y+dy});
      if(Math.abs(dx)>=4||Math.abs(dy)>=9){moved=true;cancelHold()}
      if(moved)pager.move(dx);
      return;
    }
    pointers.set(e.pointerId,coords(e));
    const p=gesture(),dx=p.x-base.point.x,dy=p.y-base.point.y;
    if(p.d){if(canZoom)zoom(base.camera.zoom*p.d/base.point.d,base.point,p,base.camera);return}
    if(!moved&&Math.hypot(dx,dy)<(stack?5:9))return;
    moved=true;cancelHold();
    if(!canZoom)return;
    if(camera.zoom>1){
      camera.x=base.camera.x+dx;camera.y=base.camera.y+dy;
    }else if(stack){
      state.yaw=base.yaw+dx*.011;state.tilt=clamp(base.tilt+dy*.004,.44,1.24);
      controls();
    }else return;
    render();
  };
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{
    if(!pointers.delete(e.pointerId))return;
    cancelHold();rebase();
    const start=swipe;
    swipe=null;
    if(e.type!=='pointerup'||blocked()||pointers.size||camera.zoom!==1){
      if(start)pager.finish(false);
      if(e.type!=='pointerup'||blocked())moved=true;
      return;
    }
    if(!start)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    if(Math.hypot(dx,dy)>=9)moved=true;
    if(!moved)return;
    e.preventDefault();consumeRelease();
    pager.move(dx);
    const farEnough=Math.abs(dx)>=clamp(stage.clientWidth*.13,36,70);
    pager.finish(farEnough&&(state.mode==='map'||Math.abs(dx)>Math.abs(dy)));
  };
  stage.addEventListener('contextmenu',e=>{
    if(e.target.closest('[data-do="roomPower"]'))e.preventDefault();
  });
  stage.addEventListener('keydown',e=>{
    const pin=e.target.closest('[data-do="roomPower"]');
    if(pin&&e.key==='Enter'&&e.shiftKey&&!blocked()){
      e.preventDefault();
      if(!e.repeat)openDimmer(pin);
    }
  });
  // A click after a drag or the second half of a pinch must not select a room.
  stage.addEventListener('click',e=>{
    if(blocked()||moved&&e.detail>0){
      e.stopImmediatePropagation();e.preventDefault();
    }
  },true);
  if(canZoom){
    stage.addEventListener('wheel',e=>{
      if(blocked()||!large&&!e.ctrlKey&&!e.metaKey&&e.deltaMode===0&&camera.zoom===1&&e.deltaY>0)return;
      e.preventDefault();
      zoom(camera.zoom*Math.exp(-e.deltaY*(e.deltaMode===0 ? .003 : .055)),coords(e));
    },{passive:false});
    stage.onkeydown=e=>{
      const key={ArrowLeft:'left',ArrowRight:'right','+':'in','=':'in','-':'out','0':'reset'}[e.key];
      if(key){e.preventDefault();command(key)}
    };
    const box=stage.closest('.houseView');
    for(const btn of box.querySelectorAll('[data-camera]'))btn.onclick=()=>command(btn.dataset.camera);
    const tilt=box.querySelector('[name="tilt"]');
    if(tilt)tilt.oninput=()=>{state.tilt=Number(tilt.value)*Math.PI/180;render()};
    controls();
  }
  return ()=>{cancelHold();pager?.reset()};
}
