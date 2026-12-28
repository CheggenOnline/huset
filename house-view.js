import {icon,roomIcon} from './icons.js';
import {createScene,prepareTexture,paint,drawMini} from './house-scene.js?v=23';
import {roomStats,lightsFor,rangeOf,sortedFloors,floorOrder,placeLabels} from './house-labels.js?v=20';
import {bindGestures,homeCamera,orientation} from './house-gestures.js?v=23';
import {sensorLevels,activeAlarms,sensorRooms,sensorToolbar,sensorList,sensorPin} from './house-sensors.js?v=23';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fit=(n,min,max)=>Math.max(min,Math.min(n,max));
const modes=[['map','Kart','Etasjekart'],['floors','Etasjer','Alle etasjer'],['list','Rom','Romliste'],['sensors','Sensorer','Sensorer og alarmer'],['3d','3D','Hele huset i 3D']];
const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const initial=()=>({mode:'floors',floor:0,room:-1,scenes:[],camera:homeCamera(),...orientation,
  sensorFilter:'all',sensorRoom:-1,sensorOpen:'',sensorMore:false});
const views=new Map(),mounted=new Map();
const expand='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/></svg>';
const select=(name,label,items,selected,order=items.map((_,i)=>i))=>'<select name="'+name+'" aria-label="'+label+'">'+
  order.map(i=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>'+esc(items[i].name)+'</option>').join('')+'</select>';

export function resetViews(){
  for(const stop of mounted.values())stop();
  mounted.clear();views.clear();
}
export function mountViews(blocks,offline=false,zoneMoods=[],mapRoomNames=true){
  const active=new Map(blocks.filter(b=>b.floors?.length).map(b=>[b.id,b]));
  for(const stop of mounted.values())stop();
  mounted.clear();
  for(const id of views.keys())if(!active.has(id))views.delete(id);
  for(const root of document.querySelectorAll('.houseView')){
    const id=root.closest('[data-block]').dataset.block,block=active.get(id);
    if(!block)continue;
    if(!views.has(id))views.set(id,initial());
    const state=views.get(id);
    const large=root.classList.contains('enlarged');
    const shadow=!large&&document.querySelector('.houseView.enlarged[data-block="'+id+'"]');
    const view=shadow?{...state,camera:homeCamera()}:state;
    // 3D lives in the expanded view. Keep the dashboard where it was
    // unless the user navigated to a floor or another mode in that view.
    if(!large&&view.mode==='3d'){
      view.mode=view.returnMode||'floors';
      view.camera=homeCamera();
    }
    mounted.set(root,attach(root,block,view,offline,zoneMoods,mapRoomNames));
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

function picker(name,label,choices,value,order){
  return '<label class="housePick"><span>'+esc(choices[value].name)+'</span>'+icon('down',15)+
    select(name,label,choices,value,order)+'</label>';
}
function bulb(lights,showTotal=false){
  if(!lights.total)return '';
  return '<span class="lampTally'+(lights.on?' lit':lights.unknown?' uncertain':'')+'" title="'+esc(lights.text)+'">'+
    icon('bulb',14)+lights.count+(showTotal?'<small>/ '+lights.total+'</small>':'')+'</span>';
}
function bar(block,state,large,offline,order,alertCount){
  const {mode,floor}=state;
  const floors=block.floors;
  const tools=modes.map(([key,text,title])=>'<button type="button" data-mode="'+key+'" '+
    (key==='3d'&&!large?'data-do="houseFull" aria-haspopup="dialog" ':'')+'aria-label="'+title+
    (key==='sensors'&&alertCount?', utløst alarm" data-alert="true':'')+
    '" title="'+title+'" aria-pressed="'+(mode===key)+'">'+text+'</button>').join('');
  let context;
  if(mode==='3d'){
    const lights=lightsFor(floors.flatMap(f=>f.rooms),offline);
    context='<span class="houseCount" title="'+esc(lights.text)+'">'+icon('bulb',17)+
      (offline?'Frakoblet':!lights.total?'Ingen lys':lights.unknown===lights.total?'Ukjent':lights.count+' på')+'</span>';
  }else if(mode==='floors'){
    context='<span class="houseCount">'+icon('bulb',17)+'Lys</span>';
  }else context=floors.length>1?picker('showFloor','Velg etasje',floors,floor,order):
    '<span class="onlyFloor" title="'+esc(floors[floor].name)+'">'+esc(floors[floor].name)+'</span>';
  return '<div class="planTop"><div class="levelSelect">'+context+'</div>'+
    '<div class="planModes" role="group" aria-label="Velg husvisning">'+tools+'</div>'+
    (large?'':'<button class="fullPlan" type="button" data-do="houseFull" aria-label="Forstørr husoversikt">'+expand+'</button>')+'</div>';
}

function cameraTools(space,large){
  if(!space&&!large)return '';
  const button=(key,label,html)=>'<button type="button" data-camera="'+key+'" aria-label="'+label+'" title="'+label+'">'+html+'</button>';
  return '<div class="houseCamera">'+
    (space?button('left','Roter mot venstre',icon('back',17))+button('right','Roter mot høyre',icon('next',17)):'')+
    (space&&large?'<label><span>Vinkel</span><input type="range" min="25" max="71" name="tilt" aria-label="Kameravinkel"></label>':'')+
    '<span class="zoomPair">'+button('out','Zoom ut','−')+button('reset','Tilbakestill vinkel og zoom','1×')+button('in','Zoom inn','+')+'</span></div>';
}
function listing(item){
  if(!item.rooms.length)return '<p class="houseEmpty">Ingen rom er markert i denne etasjen.</p>';
  return '<div class="zoneList"><div class="zoneHead"><span>Rom</span><span>Temp.</span><span>Fukt</span><span>Lys på</span></div>'+
    item.stats.map((s,i)=>'<button type="button" data-do="houseRoom" aria-haspopup="dialog" data-room-index="'+i+'" class="zoneRow">'+
      '<span>'+roomIcon(s.name)+'<span>'+esc(s.name)+(s.alert?'<small>'+s.alert+'</small>':'')+'</span></span>'+
      '<span>'+s.degrees+'</span><span>'+s.percent+'</span><span aria-label="'+esc(s.lights.text)+'">'+(bulb(s.lights)||'–')+'</span></button>').join('')+'</div>';
}
function overview(items,offline){
  return '<div class="allFloors">'+items.map(item=>{
    const lights=lightsFor(item.rooms,offline);
    const temp=rangeOf(item.stats,'temp');
    const alert=item.stats.find(s=>s.alert)?.alert;
    const label=offline?'Frakoblet':alert||item.rooms.length+' rom';
    return '<button type="button" data-open-floor="'+item.index+'" class="floorPreview">'+
      '<canvas aria-hidden="true"></canvas><span class="floorText"><strong>'+esc(item.name)+'</strong>'+
      '<small class="'+(alert?'floorAlert':'')+'">'+icon(offline?'wifi':alert?'warn':'room',14)+esc(label)+'</small></span>'+
      '<span class="floorTemp">'+(temp==='–'?'':temp)+'</span>'+
      '<span class="floorReading" aria-label="'+esc(lights.text)+'">'+(bulb(lights,true)||'–')+'</span>'+icon('next',15)+'</button>';
  }).join('')+'</div>';
}
function pin(s,item,i,space){
  const title=esc(s.name),temp=Number.isFinite(s.temp)?s.degrees:'';
  const facts=(temp?'<span>'+temp+'</span>':'')+bulb(s.lights);
  if(!item.showNames&&!facts&&!s.alert)return '';
  const lights=item.rooms[i].lights||[];
  const switches=lights.filter(l=>l.writable);
  const known=switches.length?switches:lights.filter(l=>typeof l.on==='boolean');
  const on=known.some(l=>l.on);
  const mood=item.zoneMoods.find(m=>m.zone===item.rooms[i].zoneId)?.[on?'off':'on'];
  const canSwitch=!item.offline&&(switches.length||known.length&&mood);
  const canDim=!item.offline&&lights.some(l=>l.dim!==undefined);
  const action=canSwitch?(on?'Slå av lys':'Slå på lys'):'';
  const summary=esc([s.name,temp,s.lights.text,s.alert,action,canDim?'Hold inne for å dimme':''].filter(Boolean).join(', '));
  const control=item.preview?'data-label="'+i+'" aria-label="Flytt '+title+'"':
    'data-do="roomPower" aria-label="'+summary+'"'+(canDim?' aria-keyshortcuts="Shift+Enter"':'')+
    (!canSwitch&&!canDim?' aria-disabled="true"':'');
  return '<button type="button" class="zonePin'+(item.showNames?'':' valuesOnly')+(s.lights.on?' glowing':s.lights.unknown?' uncertain':'')+
    '" data-room-index="'+i+'" data-level="'+item.index+'" '+(item.showNames?'title="'+title+'" ':'')+
    (space?'aria-label="Vis '+title+' på kartet for '+esc(item.name)+', '+esc(s.lights.text)+'"':control)+'>'+
    (item.showNames?'<span class="pinName">'+title+'</span>':'')+
    (space||!facts?'':'<span class="pinFacts">'+facts+'</span>')+
    (s.alert&&!space?'<span class="pinAlert" title="'+esc(s.alert)+'">'+icon('warn',13)+'</span>':'')+'</button>';
}
function pinWidth(ctx,s,showNames,space,large){
  const name=showNames?Math.ceil(ctx.measureText(s.name).width)+(space?26:14):0;
  const facts=Math.ceil(ctx.measureText(Number.isFinite(s.temp)?s.degrees:'').width)+(s.lights.total?43:14);
  return space?fit(name,47,large?155:110):fit(Math.max(name,facts),showNames?55:44,large?170:120);
}
// Use the same badges as the map, without any light or dimmer commands.
export function previewPins(container,rooms,showNames,offline){
  const item={showNames,rooms,offline,preview:true,zoneMoods:[],index:0,name:''};
  const stats=rooms.map(r=>roomStats(r,offline));
  // Rooms without readings still need a handle when map names are hidden.
  container.innerHTML=stats.map((s,i)=>pin(s,item,i,false)||pin(s,{...item,showNames:true},i,false)).join('');
  const ctx=document.createElement('canvas').getContext('2d');
  ctx.font='600 13px '+getComputedStyle(container).fontFamily;
  return Array.from(container.children,button=>{
    const i=Number(button.dataset.label),named=!button.classList.contains('valuesOnly');
    return {i,button,w:pinWidth(ctx,stats[i],named,false,false),h:named?43:36};
  });
}
function labels(item,space){
  const label=space?'<button type="button" class="layerName" data-open-floor="'+item.index+'">'+esc(item.name)+'</button>':'';
  return '<div class="levelMarkers" data-level="'+item.index+'">'+label+
    item.stats.map((s,i)=>item.signals?sensorPin(item,i):pin(s,item,i,space)).join('')+'</div>';
}

function floorPager(track,index,count,drawPage,select){
  const viewport=track.parentElement;
  let side=0,offset=0,width=0,neighbor=null,slide=null,resize=null;
  const translate=x=>'translate3d('+x+'px,0,0)';
  function reset(){
    slide?.cancel();resize?.cancel();
    slide=resize=null;
    neighbor?.remove();neighbor=null;
    viewport.classList.remove('tracking');
    track.style.transform='';
    width=side=offset=0;
  }
  function move(dx){
    if(slide||(!dx&&!width))return;
    if(!width){
      width=track.clientWidth;
      viewport.classList.add('tracking');
    }
    const direction=-Math.sign(dx);
    if(direction!==side){
      neighbor?.remove();neighbor=null;
      side=direction;
      if(side&&index+side>=0&&index+side<count){
        neighbor=document.createElement('div');
        neighbor.className='nextFloor';
        neighbor.inert=true;neighbor.setAttribute('aria-hidden','true');
        neighbor.style.left=(side*100)+'%';
        track.append(neighbor);
        drawPage(neighbor,index+side);
      }
    }
    offset=neighbor?fit(dx,-width,width):fit(dx*.2,-54,54);
    track.style.transform=translate(offset);
  }
  function finish(advance){
    if(!width||slide)return;
    const commit=!!neighbor&&advance,destination=index+side;
    const end=commit?-side*width:0;
    const done=()=>{reset();if(commit)select(destination)};
    if(reducedMotion()||Math.abs(end-offset)<1){done();return}
    const options={duration:commit?175:145,easing:'cubic-bezier(.2,.72,.26,1)',fill:'forwards'};
    slide=track.animate([{transform:translate(offset)},{transform:translate(end)}],options);
    if(commit&&neighbor.offsetHeight!==track.offsetHeight){
      resize=viewport.animate([{height:track.offsetHeight+'px'},{height:neighbor.offsetHeight+'px'}],options);
    }
    slide.onfinish=done;
  }
  return {move,finish,reset,get settling(){return !!slide}};
}

function attach(root,block,state,offline,zoneMoods,mapRoomNames){
  const large=root.classList.contains('enlarged'),floors=block.floors,order=floorOrder(floors);
  const levels=sensorLevels(floors,offline),alerts=activeAlarms(levels);
  if(!large&&(state.mode==='map'||state.mode==='sensors'))state.camera=homeCamera();
  const size=large?'expanded':root.closest('[data-size]')?.dataset.size||'standard';
  const el=sel=>root.querySelector(sel);
  const stacked=()=>state.mode==='3d';
  let frame=0,stage,canvas,items,projected=[],lastWidth=0,flight=null,stopGesture;
  const observer=new ResizeObserver(entries=>{
    if(entries.some(e=>e.target.clientWidth!==lastWidth||e.target===root&&large&&stacked()))schedule();
  });
  state.scenes.length=floors.length;
  state.floor=fit(state.floor,0,floors.length-1);
  const itemsFor=index=>{
    const f=floors[index];
    const stats=f.rooms.map(r=>roomStats(r,offline));
    const item={index,name:f.name,rooms:f.rooms,stats,offline,zoneMoods,showNames:stacked()||mapRoomNames};
    if(state.mode==='list')return item;
    const {w,h,ink}=f.plan,coords=JSON.stringify(f.rooms.map(r=>[r.x,r.y,r.area]));
    let entry=state.scenes[index];
    if(!entry||entry.w!==w||entry.h!==h||entry.ink!==ink||entry.coords!==coords){
      entry=state.scenes[index]={w,h,ink,coords,model:createScene(f)};
    }
    item.model=entry.model;
    if(state.mode==='sensors'){
      item.signals=sensorRooms(levels[index],state.sensorFilter);
      item.selected=index===state.floor?state.sensorRoom:-1;
      prepareTexture(item.model,item.rooms,item.signals,'sensor');
    }else prepareTexture(item.model,item.rooms,stats);
    return item;
  };
  function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
  function roomHeight(width,model){
    const cap=large?Math.max(230,window.innerHeight*.61):size==='compact'?320:size==='large'?600:455;
    const {bounds}=model;
    return Math.round(fit((width-4)*bounds.height/bounds.width+4,142,cap));
  }
  function stackHeight(width){
    const n=items.length;
    if(large)return Math.max(110,root.clientHeight-stage.offsetTop-6);
    const cap=size==='compact'?180:size==='large'?330:235;
    return Math.round(n*fit(width*(n===1 ? .65 : .50),n===1?185:145,cap));
  }
  function draw(now){
    frame=0;
    if(state.mode==='floors'){
      lastWidth=root.clientWidth;
      const thumbs=root.querySelectorAll('.floorPreview canvas');
      items.forEach((item,i)=>drawMini(thumbs[i],item));
      return;
    }
    if(!stage||!stage.isConnected)return;
    const width=lastWidth=stage.clientWidth;
    if(!width)return;
    let height=stacked()?stackHeight(width):roomHeight(width,items[0].model);
    if(flight){
      const t=fit((now-flight.start)/580,0,1);
      flight.progress=t*t*(3-2*t);
      if(t===1){arrive(flight.floor,flight.room,flight.keyboard);return}
      const u=flight.progress;
      height=Math.round(flight.fromH+(flight.toH-flight.fromH)*u);
      // The compact 2D map has no camera row and slightly wider side margins.
      // Collapse the controls during the flight so the last frame stays put.
      if(!large){
        flight.tools.style.height=flight.toolsH*(1-u)+'px';
        flight.tools.style.marginTop=-4*(1-u)+'px';
        flight.tools.style.opacity=Math.max(0,1-3*u);
      }
      stage.style.marginBottom=(6+4*u)+'px';
    }
    if(stage.style.height!==height+'px')stage.style.height=height+'px';
    projected=paint(canvas,items,state,width,height,flight);
    positionPins(width,height,canvas,items,projected);
    if(flight)schedule();
  }
  function positionPins(width,height,surface,levels,layers){
    const ctx=surface.getContext('2d'),space=stacked();
    const boxes=[];
    for(const item of levels){
      const layer=layers.find(p=>p.item===item);
      const {group,pins,title}=item;
      group.hidden=!layer;
      if(!layer)continue;
      const {anchors,slot,span}=layer;
      const fade=flight?Math.max(0,1-flight.progress*2.4):1;
      group.style.opacity=fade;
      if(!fade)continue;
      if(title){
        const top=Math.max(0,slot+2),left=Math.max(2,(width-690)/2);
        title.style.top=top+'px';title.style.left=left+'px';
        title.hidden=top+24>height||slot+span<26;
        if(!title.hidden)boxes.push({t:top,l:left,w:item.titleWidth,h:25});
      }
      const h=space?24:item.showNames?43:36;
      const points=anchors.flatMap(([x,y],i)=>pins[i]?[{x,y,i,w:item.widths[i],h,
        fixed:!space&&!!item.rooms[i].label,owns:(u,v)=>layer.hit(u,v)===i}]:[]);
      if(item.signals)points.sort((a,b)=>item.signals[a.i].primary.rank-item.signals[b.i].primary.rank);
      const places=placeLabels(points,width,height,slot+1,slot+span-1,space,boxes);
      const visible=new Set();
      for(const mark of places){
        const {i,x,y,box}=mark,button=pins[i],s=item.stats[i];
        visible.add(i);
        button.classList.toggle('dotOnly',!box);
        if(box){
          button.style.left=box.l+'px';button.style.top=box.t+'px';
          button.style.width=box.w+'px';
          button.classList.toggle('short',box.w<65);
        }else{
          // Keep the titled point tappable even when its full label won't fit.
          button.style.left=(x-12)+'px';button.style.top=(y-12)+'px';button.style.width='24px';
        }
        if(!space&&box)continue;
        ctx.save();ctx.globalAlpha=fade;
        const color=item.signals?getComputedStyle(button).getPropertyValue('--tone'):
          s.lights.on?'#ffce69':s.lights.unknown?'#e5cdae':'#b4d0ec';
        if(box){
          const px=fit(x,box.l+4,box.l+box.w-4),py=fit(y,box.t+4,box.t+box.h-4);
          if(Math.hypot(px-x,py-y)>5){
            ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(px,py);
            ctx.strokeStyle=color;ctx.lineWidth=1.25;ctx.stroke();
          }
        }
        if(!box||y<box.t||y>box.t+box.h||x<box.l||x>box.l+box.w){
          ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#172332';ctx.lineWidth=1.5;ctx.stroke();
        }
        ctx.restore();
      }
      pins.forEach((p,i)=>p.hidden=!visible.has(i));
    }
  }
  function chooseMode(mode,focus){
    if(mode==='3d')state.returnMode=state.mode;
    if(mode==='sensors')selectRoom(-1);
    state.mode=mode;
    state.camera=homeCamera();
    // The same click opens the standard expanded view via data-do.
    if(!large&&mode==='3d')return;
    show();
    if(focus)el('[data-mode="'+mode+'"]')?.focus({preventScroll:true});
  }
  function arrive(index,i,keyboard=false){
    const animated=!!flight;
    state.floor=index;state.room=i;
    flight=null;state.flight=null;
    chooseMode('map',false);
    if(animated)stage.classList.add('landed');
    if(i>=0){
      const pin=el('[data-room-index="'+i+'"]');
      pin?.classList.add('arrived');
      if(keyboard)pin?.focus({preventScroll:true});
    }else if(keyboard)el('[data-mode="map"]')?.focus({preventScroll:true});
  }
  function fly(index,i,keyboard){
    const source=projected.find(p=>p.item.index===index);
    // A user may have scrolled past the header to reach the lowest floor.
    if(!large&&root.getBoundingClientRect().top<0){
      root.scrollIntoView({block:'start',behavior:reducedMotion()?'instant':'smooth'});
    }
    if(!source||reducedMotion())return arrive(index,i,keyboard);
    state.flight={floor:index,room:i};
    const tools=el('.houseCamera'),toW=stage.clientWidth-14;
    flight={floor:index,room:i,keyboard,source,fromH:stage.clientHeight,
      toW,toH:roomHeight(toW,source.item.model),tools,toolsH:tools.clientHeight,start:performance.now(),progress:0};
    // Reuse one backing store throughout the transition. Only the clipping
    // window changes height, avoiding a canvas allocation for every frame.
    flight.bufferHeight=Math.max(flight.fromH,flight.toH);
    canvas.style.height=flight.bufferHeight+'px';
    root.classList.add('flying');
    schedule();
  }
  function selectRoom(i){
    state.sensorRoom=i;state.sensorOpen='';state.sensorMore=false;
  }
  function sensorClick(d,keyboard){
    let focus;
    if(d.sensorFilter){
      state.sensorFilter=d.sensorFilter;selectRoom(-1);
      focus='[data-sensor-filter="'+d.sensorFilter+'"]';
    }else if(d.sensorJump!==undefined){
      const alarm=alerts[Number(d.sensorJump)];
      state.floor=alarm.floor;state.camera=homeCamera();state.sensorFilter='all';
      selectRoom(alarm.index);state.sensorOpen=alarm.key;
      focus='[data-sensor-device="'+alarm.key+'"]';
    }else if(d.roomIndex!==undefined||d.sensorClear!==undefined){
      const i=d.roomIndex===undefined?state.sensorRoom:Number(d.roomIndex);
      selectRoom(i===state.sensorRoom?-1:i);
      focus='[data-room-index="'+i+'"]';
    }else if(d.sensorDevice){
      state.sensorOpen=state.sensorOpen===d.sensorDevice?'':d.sensorDevice;
      focus='[data-sensor-device="'+d.sensorDevice+'"]';
    }else if(d.sensorMore!==undefined){
      state.sensorMore=!state.sensorMore;
      focus='[data-sensor-more]';
    }else return;
    show();
    if(keyboard)el(focus)?.focus({preventScroll:true});
  }
  function click(event){
    if(flight||document.body.classList.contains('busy'))return;
    const btn=event.target.closest('button');
    if(btn){
      const d=btn.dataset;
      if(d.mode){if(d.mode!==state.mode)chooseMode(d.mode,event.detail===0);return}
      if(state.mode==='sensors')return sensorClick(d,event.detail===0);
      if(d.openFloor!==undefined){
        const index=Number(d.openFloor);
        if(stacked())fly(index,-1,event.detail===0);
        else arrive(index,-1,event.detail===0);
        return;
      }
      if(d.roomIndex!==undefined){
        const i=Number(d.roomIndex);
        if(stacked())fly(Number(d.level),i,event.detail===0);
        else state.room=i;
      }
      return;
    }
    // A tap on a bare floor must never switch the nearest light.
    if(!stacked()||!stage||!stage.contains(event.target))return;
    const rect=stage.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
    for(const layer of projected){
      let i=layer.hit(x,y);
      if(i<0){
        let reach=17;
        layer.anchors.forEach(([u,v],j)=>{
          const distance=Math.hypot(x-u,y-v);
          if(distance<reach){i=j;reach=distance}
        });
      }
      if(i>=0){
        fly(layer.item.index,i,false);
        return;
      }
    }
  }
  function changeFloor(index){
    if(index<0||index>=floors.length)return;
    state.floor=index;state.room=-1;state.camera=homeCamera();
    selectRoom(-1);
    show();
  }
  function preparePins(page,levels,space){
    const ctx=page.querySelector('canvas').getContext('2d');
    ctx.font=(space?'600 12px ':'600 13px ')+getComputedStyle(root).fontFamily;
    for(const item of levels){
      item.group=page.querySelector('.levelMarkers[data-level="'+item.index+'"]');
      item.title=item.group.querySelector('.layerName');
      item.titleWidth=item.title?.offsetWidth;
      // A room without readings may have no pin. Keep the original room indices.
      item.pins=[];
      for(const pin of item.group.querySelectorAll('.zonePin'))item.pins[Number(pin.dataset.roomIndex)]=pin;
      item.widths=item.stats.map((s,i)=>{
        const reading=item.signals?.[i].primary;
        if(!reading)return pinWidth(ctx,s,item.showNames,space,large);
        const name=item.showNames?ctx.measureText(s.name).width+14:0;
        return fit(Math.ceil(Math.max(name,ctx.measureText(reading.short).width+32)),58,large?165:120);
      });
    }
  }
  // Both pages use the same drawing and label layout. Only the track moves
  // while dragging, so no canvas needs to be repainted on pointermove.
  function drawNeighbor(page,index){
    const item=itemsFor(index);
    if(state.mode==='list'){page.innerHTML=listing(item);return}
    page.innerHTML='<div class="planStage"><canvas></canvas>'+labels(item,false)+'</div>';
    const preview=page.firstElementChild,surface=preview.querySelector('canvas');
    const width=preview.clientWidth,height=roomHeight(width,item.model);
    preview.style.height=height+'px';
    preparePins(preview,[item],false);
    const layers=paint(surface,[item],{mode:'map',camera:homeCamera()},width,height,null);
    positionPins(width,height,surface,[item],layers);
  }
  const wrapPage=body=>'<div class="floorWindow"><div class="floorTrack">'+body+'</div></div>';
  function swipeControls(){
    if(stacked()||floors.length<2)return null;
    return floorPager(el('.floorTrack'),order.indexOf(state.floor),order.length,
      (page,position)=>drawNeighbor(page,order[position]),position=>changeFloor(order[position]));
  }
  function show(){
    stopGesture?.();
    observer.disconnect();cancelAnimationFrame(frame);frame=0;
    projected=[];stage=canvas=null;lastWidth=0;
    const space=stacked();
    root.classList.remove('flying','zoomed');
    root.dataset.view=state.mode;
    root.dataset.density=size;
    items=(space||state.mode==='floors'?sortedFloors(floors):[state.floor]).map(itemsFor);
    const sensors=state.mode==='sensors';
    const header=bar(block,state,large,offline,order,alerts.length);
    if(state.mode==='list'){
      root.innerHTML=header+wrapPage(listing(items[0]));
      stopGesture=bindGestures(el('.zoneList,.houseEmpty'),state,schedule,large,swipeControls());
      return;
    }
    if(state.mode==='floors'){
      root.innerHTML=header+overview(items,offline);
      observer.observe(root);schedule();return;
    }
    if(sensors&&state.sensorRoom>=0&&!items[0].signals[state.sensorRoom]?.primary)selectRoom(-1);
    const hint=sensors?'Velg et rom for å se sensorene. Sveip for å bytte etasje.':
      space?'Dra for å rotere, knip for å zoome. Velg et rom for å åpne etasjekartet.':'Trykk på rommarkøren for å slå lyset av eller på. Hold inne for å dimme.';
    const scene=
      '<div class="planStage" role="group" aria-label="'+hint+'"'+(space||large?' tabindex="0"':'')+'>'+
      '<canvas aria-hidden="true"></canvas>'+items.map(t=>labels(t,space)).join('')+'</div>';
    root.innerHTML=header+(sensors?sensorToolbar(state,alerts,floors,offline):'')+
      cameraTools(space,large)+(space?scene:wrapPage(scene))+(sensors?sensorList(items[0],state):'');
    stage=el('.planStage');canvas=el('canvas');
    preparePins(stage,items,space);
    stopGesture=bindGestures(stage,state,schedule,large,swipeControls());
    observer.observe(stage);
    if(space&&large)observer.observe(root);
    draw(performance.now());
  }
  root.onchange=e=>{
    if(e.target.name!=='showFloor')return;
    changeFloor(Number(e.target.value));
    el('[name="showFloor"]')?.focus({preventScroll:true});
  };
  root.onclick=click;
  show();
  return ()=>{
    // A live refresh during the flight must still land on the chosen floor.
    if(flight){
      state.mode='map';state.floor=flight.floor;state.room=flight.room;state.camera=homeCamera();state.flight=null;
    }
    stopGesture?.();observer.disconnect();cancelAnimationFrame(frame);
    root.onchange=root.onclick=null;
  };
}
