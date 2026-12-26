import {icon} from './icons.js';
import {createScene,paint} from './house-scene.js?v=12';
import {labelFrame,placeLabels} from './house-labels.js?v=12';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fit=(n,min,max)=>Math.max(min,Math.min(n,max));
const initial={floor:0,room:0,flat:false,yaw:-.37,tilt:.91};
const views=new Map(),mounted=new Map();
const expand='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/></svg>';
const select=(name,label,items,selected)=>'<select name="'+name+'" aria-label="'+label+'">'+
  items.map((t,i)=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select>';

export function resetViews(){
  for(const stop of mounted.values())stop();
  mounted.clear();views.clear();
}
export function mountViews(blocks){
  const active=new Map(blocks.filter(b=>b.floors?.length).map(b=>[b.id,b]));
  for(const stop of mounted.values())stop();
  mounted.clear();
  for(const id of views.keys())if(!active.has(id))views.delete(id);
  for(const root of document.querySelectorAll('.houseView')){
    const id=root.closest('[data-block]').dataset.block,block=active.get(id);
    if(!block)continue;
    if(!views.has(id))views.set(id,{...initial});
    const state=views.get(id);
    mounted.set(root,attach(root,block,state));
  }
}

export function roomDetails(block,offline){
  const state=views.get(block?.id),floor=block?.floors?.[state?.floor],room=floor?.rooms[state?.room];
  if(!room)return null;
  const {values,lights}=room;
  function lampSummary(){
    const total=lights.length,count=lights.filter(l=>l.on===true).length;
    if(offline)return 'Frakoblet';
    if(lights.every(l=>l.on===null))return 'Lysstatus ukjent';
    if(lights.some(l=>l.on===null))return total+' lys · '+count+' på';
    return total===1?(count?'Lys på':'Lys av'):count+' av '+total+' lys på';
  }
  function measurement(s){
    const title=s.title||s.cap.split('.')[0].replace(/^(measure|meter|alarm)_/,'');
    const subtitle=offline?'Frakoblet':s.missing?'Utilgjengelig':s.source;
    return '<div class="measurement"><small>'+esc(title)+'</small><strong>'+esc(offline?'—':s.value||'—')+'</strong>'+
      '<small>'+esc(subtitle)+'</small></div>';
  }
  function lightButton(t){
    const current=!offline&&t.on!==null;
    const enabled=current&&t.writable;
    const status=offline?'Frakoblet':!t.available?'Utilgjengelig':!current?'Ukjent':
      t.on?(t.level!==null&&t.level>0?t.level+' %':'På'):'Av';
    return '<button type="button" class="roomLight'+(current?'':' unknownLight')+'" data-do="houseLight" data-id="'+esc(t.id)+'" data-zone="'+esc(t.zoneId)+'" '+
      (current?'aria-pressed="'+t.on+'" ':'')+(enabled?'':'disabled')+'>'+icon('bulb',18)+
      '<span>'+esc(t.name)+'</span><small>'+status+'</small></button>';
  }
  const html='<div class="roomSummary"><small>'+icon('blocks',16)+esc(floor.name)+'</small>'+
    (lights.length?'<small class="lampCount">'+icon('bulb',15)+lampSummary()+'</small>':'')+'</div>'+
    (!values.length&&!lights.length?'<p class="hint">'+(room.zoneId?'Ingen lys eller målinger i sonen.':'Ingen målinger valgt.')+'</p>':'')+
    (lights.length?'<h3>Lys</h3><div class="roomLights">'+lights.map(lightButton).join('')+'</div>':'')+
    (values.length?'<h3>Målinger</h3><div class="roomValues">'+values.map(measurement).join('')+'</div>':'');
  return {name:room.name,html};
}

function marker(r,i){
  return '<button type="button" class="roomPin" data-do="houseRoom" data-room-index="'+i+'" aria-haspopup="dialog" title="'+
    esc(r.name)+'"><span>'+esc(r.name)+'</span></button>';
}
function attach(root,block,state){
  const large=root.classList.contains('enlarged');
  if(!large&&!document.querySelector('.houseView.enlarged,.roomStats[data-enlarged]'))state.camera=null;
  const camera=large?(state.camera??={zoom:1,x:null,y:null}):null;
  const el=sel=>root.querySelector(sel);
  let frame=0,drag=null,moved=false,model=null,pins=[],capacity=0;
  const floor=()=>block.floors[state.floor];
  function draw(){
    frame=0;
    const stage=el('.planStage'),canvas=el('canvas');
    const width=stage.clientWidth,height=stage.clientHeight;
    if(width<200||height<155)return;
    const borders=labelFrame(width,height,pins.length,model.w/model.h,large);
    const {slots,insetX,insetY}=borders;
    const {anchors,roomAt}=paint(canvas,model,{...state,camera,frame:borders},floor().rooms,width,height);
    stage.anchors=anchors;stage.roomAt=roomAt;
    if(!pins.length)return;
    capacity=slots.length;
    const start=Math.floor(state.room/capacity)*capacity;
    const pager=el('.roomPages');
    pager.hidden=pins.length<=capacity;
    if(!pager.hidden){
      pager.querySelector('span').textContent='Rom '+(start+1)+'–'+Math.min(pins.length,start+capacity)+' av '+pins.length;
      pager.firstElementChild.disabled=!start;
      pager.lastElementChild.disabled=start+capacity>=pins.length;
    }
    const ctx=canvas.getContext('2d');
    const visible=[],indices=[];
    for(const [i,[x,y]] of anchors.entries()){
      const inside=x>=insetX&&x<=width-insetX&&y>=insetY&&y<=height-insetY;
      if(inside)visible.push(i);
      if(inside&&i>=start&&i<start+capacity)indices.push(i);
      else pins[i].style.visibility='hidden';
    }
    stage.visible=visible;
    const places=placeLabels(indices.map(i=>anchors[i]),slots);
    const color=i=>i===state.room?'#ffce7c':'#d6edff';
    ctx.lineCap='round';
    indices.forEach((i,j)=>{
      const p=pins[i],slot=places[j];
      p.style.visibility='visible';
      p.classList.toggle('shortLabel',slot.w<78);
      p.style.left=(slot.x-slot.w/2)+'px';p.style.top=(slot.y-slot.h/2)+'px';
      p.style.width=slot.w+'px';p.style.height=slot.h+'px';
      ctx.beginPath();ctx.moveTo(...slot.port);ctx.lineTo(...anchors[i]);
      ctx.strokeStyle='#14253dd9';ctx.lineWidth=3.2;ctx.stroke();
      ctx.strokeStyle=color(i);ctx.lineWidth=i===state.room?1.8:1.25;ctx.stroke();
    });
    for(const i of visible){
      const [x,y]=anchors[i];
      ctx.beginPath();ctx.arc(x,y,i===state.room?5.5:4.5,0,Math.PI*2);
      ctx.fillStyle=color(i);ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#172a43';ctx.stroke();
    }
  }
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw)};
  function choose(i){
    state.room=i;
    pins.forEach((p,n)=>p.setAttribute('aria-current',String(i===n)));
    schedule();
  }
  function zoom(delta){
    camera.zoom=fit(camera.zoom+delta,1,3);
    if(delta)camera.x=null;
    root.classList.toggle('zoomed',camera.zoom>1);
    el('[data-zoom="-1"]').disabled=camera.zoom<=1;
    el('[data-zoom="1"]').disabled=camera.zoom>=3;
    el('.zoomTools output').textContent=camera.zoom.toLocaleString('nb-NO')+'×';
    schedule();
  }
  function mode(){
    root.classList.toggle('flat',state.flat);
    for(const b of root.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String((b.dataset.mode==='2d')===state.flat));
    schedule();
  }
  const observer=new ResizeObserver(schedule);
  function show(){
    observer.disconnect();drag=null;moved=false;
    state.floor=fit(state.floor,0,block.floors.length-1);
    const {rooms,plan}=floor();
    state.room=fit(state.room,0,rooms.length-1);
    if(!state.plan||state.plan.ink!==plan.ink||state.plan.w!==plan.w||state.plan.h!==plan.h){
      state.model=createScene(plan);state.plan=plan;
    }
    model=state.model;
    root.innerHTML='<div class="planTop"><div class="levelSelect">'+icon('blocks',18)+
      (block.floors.length===1?'<strong>'+esc(floor().name)+'</strong>':select('showFloor','Velg etasje',block.floors,state.floor))+'</div>'+
      '<div class="planModes"><button type="button" data-mode="2d">2D</button><button type="button" data-mode="3d">3D</button></div>'+
      (large?'':'<button class="fullPlan" type="button" data-do="houseFull" aria-label="Forstørr husoversikt">'+expand+'</button>')+'</div>'+
      '<div class="planStage" role="group" tabindex="0" aria-label="Plantegning. Trykk på et rom for detaljer. Dra sidelengs eller bruk piltastene for å rotere.">'+
      '<canvas aria-hidden="true"></canvas>'+rooms.map(marker).join('')+'</div>'+
      '<div class="roomPages" hidden><button type="button" aria-label="Forrige romgruppe" data-page="-1">'+icon('back',17)+'</button>'+
      '<span></span><button type="button" aria-label="Neste romgruppe" data-page="1">'+icon('next',17)+'</button></div>'+
      (large?'<div class="zoomTools"><button type="button" data-zoom="-1" aria-label="Zoom ut">−</button><output></output>'+
        '<button type="button" data-zoom="1" aria-label="Zoom inn">+</button></div>':'')+
      '<div class="cameraBar">'+(large?'<label>Vinkel<input type="range" name="tilt" min="15" max="68" value="'+Math.round(state.tilt*180/Math.PI)+'"></label>':'<small>Dra for å rotere</small>')+
      '<button type="button" aria-label="Roter mot venstre" data-turn="-1">'+icon('back',17)+'</button>'+
      '<button type="button" aria-label="Tilbakestill vinkelen" data-turn="0">'+icon('reload',17)+'</button>'+
      '<button type="button" aria-label="Roter mot høyre" data-turn="1">'+icon('next',17)+'</button></div>';
    pins=Array.from(root.querySelectorAll('.roomPin'));
    for(const btn of root.querySelectorAll('[data-page]'))btn.onclick=()=>{
      if(camera)zoom(1-camera.zoom);
      choose(fit((Math.floor(state.room/capacity)+Number(btn.dataset.page))*capacity,0,pins.length-1));
    };
    const stage=el('.planStage');
    observer.observe(stage);
    stage.onkeydown=e=>{
      if(state.flat||!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();state.yaw+=e.key==='ArrowLeft'?-.2:.2;schedule();
    };
    stage.onpointerdown=e=>{
      moved=false;
      if((state.flat&&!(camera?.zoom>1))||e.button!==0||!e.isPrimary||e.target.closest('button'))return;
      drag={x:e.clientX,y:e.clientY,px:camera?.x||0,py:camera?.y||0,yaw:state.yaw,id:e.pointerId};
      stage.setPointerCapture(e.pointerId);
    };
    stage.onpointermove=e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const delta=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(delta,dy)>5||moved){
        moved=true;
        if(camera?.zoom>1){camera.x=drag.px+delta;camera.y=drag.py+dy}
        else state.yaw=drag.yaw+delta*.013;
        schedule();
      }
    };
    stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=()=>{drag=null};
    stage.onclick=e=>{
      if(document.body.classList.contains('busy'))return;
      const pin=e.target.closest('button');
      if(pin)return choose(Number(pin.dataset.roomIndex));
      if(moved||!stage.visible)return;
      const box=stage.getBoundingClientRect();
      const xTap=e.clientX-box.left,yTap=e.clientY-box.top;
      let best=-1,distance=22;
      for(const i of stage.visible){
        const [x,y]=stage.anchors[i];
        const d=Math.hypot(xTap-x,yTap-y);
        if(d<distance){best=i;distance=d}
      }
      if(best<0)best=stage.roomAt(xTap,yTap,stage.visible);
      if(best>=0)pins[best].click();
    };
    for(const btn of root.querySelectorAll('[data-mode]'))btn.onclick=()=>{state.flat=btn.dataset.mode==='2d';if(camera)camera.x=null;mode()};
    for(const btn of root.querySelectorAll('[data-turn]'))btn.onclick=()=>{
      if(camera)camera.x=null;
      const turn=Number(btn.dataset.turn);
      if(turn)state.yaw+=turn*Math.PI/6;
      else{state.yaw=initial.yaw;state.tilt=initial.tilt;if(large)el('[name=tilt]').value=Math.round(state.tilt*180/Math.PI)}
      schedule();
    };
    if(large){
      el('[name=tilt]').oninput=e=>{state.tilt=Number(e.target.value)*Math.PI/180;camera.x=null;schedule()};
      for(const button of root.querySelectorAll('[data-zoom]'))button.onclick=()=>zoom(Number(button.dataset.zoom)*.5);
      zoom(0);
    }
    mode();choose(state.room);
  }
  root.onchange=e=>{
    if(e.target.name==='showFloor'){state.floor=Number(e.target.value);state.room=0;if(camera)camera.x=null;show()}
  };
  show();
  return ()=>{observer.disconnect();cancelAnimationFrame(frame);root.onchange=null};
}
