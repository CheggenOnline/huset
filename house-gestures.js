const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const homeCamera=()=>({zoom:1,x:0,y:0});
export const orientation={yaw:-.28,tilt:1.08};

// Pointer coordinates and pan offsets are in CSS pixels. Pinching keeps
// the same part of the home between the user's fingers, including after a pan.
export function bindCamera(stage,state,render,large){
  const camera=state.camera;
  const pointers=new Map();
  const stack=state.mode==='3d';
  let base=null,moved=false;
  const blocked=()=>!!state.flight||document.body.classList.contains('busy');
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
    if(!pointers.size)moved=false;
    if(!stack&&!large)return;
    if(pointers.size>=2)return;
    pointers.set(e.pointerId,coords(e));
    if(pointers.size>1)moved=true;
    (e.target.closest('button')||stage).setPointerCapture(e.pointerId);
    rebase();
  };
  stage.onpointermove=e=>{
    if(!pointers.has(e.pointerId)||blocked())return;
    pointers.set(e.pointerId,coords(e));
    const p=gesture(),dx=p.x-base.point.x,dy=p.y-base.point.y;
    if(p.d){zoom(base.camera.zoom*p.d/base.point.d,base.point,p,base.camera);return}
    if(!moved&&Math.hypot(dx,dy)<5)return;
    moved=true;
    if(camera.zoom>1){
      camera.x=base.camera.x+dx;camera.y=base.camera.y+dy;
    }else if(stack){
      state.yaw=base.yaw+dx*.011;state.tilt=clamp(base.tilt+dy*.004,.44,1.24);
      controls();
    }
    render();
  };
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{
    if(pointers.delete(e.pointerId))rebase();
  };
  // A click after a drag or the second half of a pinch must not select a room.
  stage.addEventListener('click',e=>{
    if(blocked()||moved&&e.detail>0){
      e.stopImmediatePropagation();e.preventDefault();
    }
  },true);
  if(stack||large){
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
}
