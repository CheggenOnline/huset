import {icon} from './icons.js';
import {createScene,paint} from './house-scene.js?v=11';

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
export function mountViews(blocks,offline){
  const active=new Map(blocks.filter(b=>b.floors?.length).map(b=>[b.id,b]));
  for(const stop of mounted.values())stop();
  mounted.clear();
  for(const id of views.keys())if(!active.has(id))views.delete(id);
  for(const root of document.querySelectorAll('.houseView')){
    const id=root.closest('[data-block]').dataset.block,block=active.get(id);
    if(!block)continue;
    if(!views.has(id))views.set(id,{...initial});
    const state=views.get(id);
    mounted.set(root,attach(root,block,state,offline));
  }
}

function attach(root,block,state,offline){
  const large=root.classList.contains('enlarged');
  if(!large&&!document.querySelector('.houseView.enlarged'))state.camera=null;
  const camera=large?(state.camera??={zoom:1,x:null,y:null}):null;
  const el=sel=>root.querySelector(sel);
  let frame=0,drag=null,model=null,pins=[],sizes=[];
  const value=s=>offline?'—':s.value||'—';
  const lit=r=>offline?0:r.lights.filter(l=>l.on===true).length;
  function lampSummary(r){
    const total=r.lights.length,count=lit(r);
    if(offline)return total+' lys · frakoblet';
    if(r.lights.every(l=>l.on===null))return 'Lysstatus ukjent';
    if(r.lights.some(l=>l.on===null))return total+' lys · '+count+' på';
    return total===1?(count?'Lys på':'Lys av'):count+' av '+total+' lys på';
  }
  function marker(r,i){
    const count=lit(r),bulb=count?icon('bulb',13):'';
    const lights=count?count+' på':offline||r.lights.some(l=>l.on===null)?'—':'Lys av';
    const label=r.values.length?value(r.values[0]):r.lights.length?lights:'';
    return '<button type="button" class="roomPin" data-room-index="'+i+'"><span>'+esc(r.name)+'</span>'+
      (label?'<strong>'+bulb+esc(label)+'</strong>':'')+'</button>';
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
  const floor=()=>block.floors[state.floor];
  function readings(){
    const rooms=floor().rooms;
    if(!rooms.length){
      el('.roomStats').innerHTML='<small>Ingen rom er markert på denne etasjen.</small>';
      return;
    }
    const r=rooms[state.room];
    const {values,lights}=r;
    const roomKey=state.floor+'-'+state.room;
    function group(rows,title,kind,format){
      if(!rows.length)return '';
      const fold=!large&&r.zoneId&&rows.length>4;
      const expanded=state[kind]===roomKey;
      const toggle=fold?'<button class="roomMore" type="button" data-reveal="'+kind+'" aria-expanded="'+expanded+'">'+
        (expanded?'Vis færre':'Vis alle '+rows.length+' '+title)+icon(expanded?'up':'down',15)+'</button>':'';
      return '<div class="'+kind+'">'+(fold&&!expanded?rows.slice(0,4):rows).map(format).join('')+'</div>'+toggle;
    }
    el('.roomStats').innerHTML='<div class="roomName">'+icon('room',17)+select('showRoom','Velg rom',rooms,state.room)+'</div>'+
      (lights.length?'<small class="lampCount">'+icon('bulb',15)+lampSummary(r)+'</small>':'')+
      (!values.length&&!lights.length?'<small>'+(r.zoneId?'Ingen lys eller målinger i sonen':'Ingen målinger valgt')+'</small>':'')+
      group(values,'målinger','roomValues',s=>{
        const title=s.title||s.cap.split('.')[0].replace(/^(measure|meter|alarm)_/,'');
        const subtitle=offline?'Frakoblet':s.missing?'Utilgjengelig':s.source;
        return '<div class="measurement"><small>'+esc(title)+'</small><strong>'+esc(value(s))+'</strong>'+
          (r.zoneId||large||s.missing||offline?'<small>'+esc(subtitle)+'</small>':'')+'</div>';
      })+group(lights,'lys','roomLights',lightButton);
    for(const btn of root.querySelectorAll('[data-reveal]'))btn.onclick=()=>{
      const kind=btn.dataset.reveal;
      state[kind]=state[kind]===roomKey?null:roomKey;
      readings();
    };
  }
  function draw(){
    frame=0;
    const stage=el('.planStage'),canvas=el('canvas');
    const width=stage.clientWidth,height=stage.clientHeight;
    if(width<45||height<60)return;
    const anchors=paint(canvas,model,{...state,camera},floor().rooms,width,height);
    const ctx=canvas.getContext('2d');
    const used=[];
    const indices=pins.map((_,i)=>i).sort((a,b)=>Number(b===state.room)-Number(a===state.room)||anchors[a][1]-anchors[b][1]);
    // Keep nearby labels legible, preserving the exact anchor point. If the
    // view is crowded, the dot and room menu remain available.
    for(const i of indices){
      const pin=pins[i],[x,y]=anchors[i],selected=i===state.room;
      if(x<0||x>width||y<0||y>height){pin.style.visibility='hidden';continue}
      const [w,h]=sizes[i],bottom=y-(state.flat?7:14);
      let place=null;
      for(const [dx,dy] of [[0,0],[-w*.55,0],[w*.55,0],[0,-h-3],[0,h+24],[-w*.65,-h],[w*.65,-h]]){
        const left=fit(x-w/2+dx,3,width-w-3),top=fit(bottom-h+dy,3,height-h-3);
        if(!used.some(t=>left<t.r+3&&left+w+3>t.l&&top<t.b+3&&top+h+3>t.t)){
          used.push({l:left,t:top,r:left+w,b:top+h});
          place={left,top};break;
        }
      }
      const accent=selected?'#ffcf82':'#e4f5ff';
      if(place){
        pin.style.visibility='visible';
        pin.style.left=place.left+'px';pin.style.top=place.top+'px';
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(place.left+w/2,place.top+h/2);
        ctx.lineWidth=2.5;ctx.strokeStyle='#19284480';ctx.stroke();
        ctx.lineWidth=1.1;ctx.strokeStyle=accent;ctx.stroke();
      }else pin.style.visibility='hidden';
      ctx.beginPath();ctx.arc(x,y,selected?4.8:3.5,0,Math.PI*2);
      ctx.fillStyle=accent;ctx.fill();ctx.lineWidth=1.6;ctx.strokeStyle='#243550';ctx.stroke();
    }
    stage.anchors=anchors;
  }
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw)};
  function choose(i){
    if(camera&&state.room!==i)camera.x=null;
    state.room=i;
    pins.forEach((p,n)=>p.setAttribute('aria-pressed',String(i===n)));
    readings();schedule();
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
  const observer=new ResizeObserver(()=>{sizes=pins.map(p=>[p.offsetWidth,p.offsetHeight]);schedule()});
  function show(){
    observer.disconnect();drag=null;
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
      '<div class="planStage" role="group" tabindex="0" aria-label="Plantegning. Dra sidelengs eller bruk piltastene for å rotere.">'+
      '<canvas aria-hidden="true"></canvas>'+rooms.map(marker).join('')+'</div>'+
      (large?'<div class="zoomTools"><button type="button" data-zoom="-1" aria-label="Zoom ut">−</button><output></output>'+
        '<button type="button" data-zoom="1" aria-label="Zoom inn">+</button></div>':'')+
      '<div class="cameraBar">'+(large?'<label>Vinkel<input type="range" name="tilt" min="15" max="68" value="'+Math.round(state.tilt*180/Math.PI)+'"></label>':'<small>Dra for å rotere</small>')+
      '<button type="button" aria-label="Roter mot venstre" data-turn="-1">'+icon('back',17)+'</button>'+
      '<button type="button" aria-label="Tilbakestill vinkelen" data-turn="0">'+icon('reload',17)+'</button>'+
      '<button type="button" aria-label="Roter mot høyre" data-turn="1">'+icon('next',17)+'</button></div><div class="roomStats"></div>';
    pins=Array.from(root.querySelectorAll('.roomPin'));
    sizes=pins.map(p=>[p.offsetWidth,p.offsetHeight]);
    const stage=el('.planStage');
    observer.observe(stage);
    stage.onkeydown=e=>{
      if(state.flat||!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();state.yaw+=e.key==='ArrowLeft'?-.2:.2;schedule();
    };
    stage.onpointerdown=e=>{
      if((state.flat&&!(camera?.zoom>1))||e.button!==0||!e.isPrimary||e.target.closest('button'))return;
      drag={x:e.clientX,y:e.clientY,px:camera?.x||0,py:camera?.y||0,yaw:state.yaw,id:e.pointerId};
      stage.setPointerCapture(e.pointerId);
    };
    stage.onpointermove=e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const delta=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(delta,dy)>3||drag.moved){
        drag.moved=true;
        if(camera?.zoom>1){camera.x=drag.px+delta;camera.y=drag.py+dy}
        else state.yaw=drag.yaw+delta*.013;
        schedule();
      }
    };
    stage.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return;
      if(!drag.moved)closestMarker(e);
      drag=null;
    };
    function closestMarker(e){
      const box=stage.getBoundingClientRect();
      const distances=(stage.anchors||[]).map(([x,y])=>Math.hypot(e.clientX-box.left-x,e.clientY-box.top-y));
      const near=Math.min(...distances);
      if(near<=20)choose(distances.indexOf(near));
    }
    stage.onpointercancel=stage.onlostpointercapture=()=>{drag=null};
    stage.onclick=e=>{
      const pin=e.target.closest('button');
      if(pin)choose(Number(pin.dataset.roomIndex));
      else if(state.flat&&!(camera?.zoom>1))closestMarker(e);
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
    if(e.target.name==='showRoom')choose(Number(e.target.value));
  };
  show();
  return ()=>{observer.disconnect();cancelAnimationFrame(frame);root.onchange=null};
}
