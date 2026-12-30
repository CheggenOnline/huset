import {icon} from './icons.js';
import {floorOrder,placeLabels} from './house-labels.js?v=24';
import {createScene,editingWalls} from './house-scene.js?v=24';
import {previewPins} from './house-view.js?v=24';
import {maxCorners,boundaryError} from './room-areas.js?v=19';
import {snapTargets,snapTo,unit} from './room-snap.js?v=20';
import {lampEditor,hasLights} from './lamp-editor.js?v=24';

const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const tool=(key,label,glyph='')=>'<button type="button" data-area="'+key+'">'+(glyph?icon(glyph,17):'')+label+'</button>';
const path=points=>points.map(([x,y])=>x*10000+','+y*10000).join(' ');
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const copy=area=>area?.map(p=>p.slice());

// Draft outlines and label or lamp positions against the latest device readings,
// leaving Homey zone links, markers, sensors and lights untouched.
export function mountAreas(form,blocks,{showNames=true,offline=false,lighting=false}={}){
  const houses=blocks.filter(b=>b.floors?.some(f=>f.rooms.length)).map(b=>({
    id:b.id,name:b.name,floors:b.floors.map(f=>({...f,rooms:f.rooms.map(r=>({...r,area:copy(r.area)}))}))
  }));
  let house,floor,model,index=0,edit=null,drag=null,scale=1,tx=0,ty=0;
  let labels=null,snapping=true;
  const get=sel=>form.querySelector(sel),key=id=>get('[data-area="'+id+'"]');
  const room=()=>floor.rooms[index];
  form.innerHTML='<label class="field" '+(houses.length>1?'':'hidden')+'>Husoversikt<select name="areaHouse"></select></label>'+
    '<div class="areaFields"><label class="field">Etasje<select name="areaFloor"></select></label>'+
    '<label class="field">Rom<select name="areaRoom"></select></label></div>'+
    '<div class="areaPanel"><div class="areaStage"><div class="areaPlane">'+
    '<canvas aria-hidden="true"></canvas><svg viewBox="0 0 10000 10000" preserveAspectRatio="none" aria-hidden="true">'+
    '<polygon/><polyline/></svg><div class="areaPins"></div><div class="areaKnots"></div><div class="areaLabels"></div></div></div>'+
    '<div class="areaBar"><span class="areaStatus"></span>'+
    '<button type="button" data-area="snap" aria-label="Fest til hjørner og vegger" aria-pressed="true" hidden>'+
    '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M2 3h5v8a3 3 0 0 0 6 0V3h5v8a8 8 0 0 1-16 0ZM2 7h5m6 0h5"/></svg>Fest</button>'+
    '<div class="areaZoom">'+
    '<button type="button" data-area="out" aria-label="Zoom ut">−</button>'+
    '<button type="button" data-area="zoom" aria-label="Tilbakestill zoom">1×</button>'+
    '<button type="button" data-area="in" aria-label="Zoom inn">+</button></div></div></div>'+
    '<p class="areaHint" role="status"></p>'+
    '<div class="areaWork"><div class="areaTools">'+tool('undo','Angre')+tool('remove','Fjern hjørne')+tool('clear','Tegn på nytt')+tool('resetLabel','Automatisk plassering')+'</div>'+
    '<div class="areaFinish">'+tool('cancel','Avbryt')+tool('finish','Ferdig','done')+'</div></div>'+
    '<div class="areaNormal"><div class="areaTools">'+tool('draw','Tegn grense','edit')+tool('label','Flytt etikett','sort')+'</div>'+
    tool('auto','Bruk automatisk grense','reload')+
    '<button class="primary" type="submit">Lagre endringer</button></div>';
  const [building,level,selector]=form.querySelectorAll('select');
  const stage=get('.areaStage'),plane=get('.areaPlane'),knots=get('.areaKnots'),hint=get('.areaHint');
  const canvas=get('canvas'),ctx=canvas.getContext('2d');
  const locked=()=>document.body.classList.contains('busy');
  const lamps=lighting?lampEditor({get,key,tool,pin,paint,message,ctx,offline}):null;
  function chooseHouse(){
    house=houses[Number(building.value)];
    const order=floorOrder(house.floors).filter(i=>house.floors[i].rooms.length);
    level.replaceChildren(...order.map(i=>new Option(house.floors[i].name,i)));
    const lit=lamps?order.filter(i=>house.floors[i].rooms.some(hasLights)):[];
    const choices=lit.length?lit:order;
    level.value=String(choices.find(i=>house.floors[i].name.toLowerCase().startsWith('1.'))??choices[0]);
    chooseFloor();
  }
  function chooseFloor(){
    floor=house.floors[Number(level.value)];
    model=createScene(floor);
    const {w,h}=model;
    canvas.width=w;canvas.height=h;
    stage.style.aspectRatio=w+' / '+h;
    stage.style.width='min(100%, '+(46*w/h)+'dvh)';
    selector.replaceChildren(...floor.rooms.map((r,i)=>new Option(lamps?r.name:(i+1)+' · '+r.name,i)));
    scale=1;tx=ty=0;transform();
    select(lamps?Math.max(0,floor.rooms.findIndex(hasLights)):0);
  }
  function select(i){
    index=i;selector.value=String(index);
    if(scale>1)centre();
    if(lamps)return lamps.open(floor,model,index);
    show();
  }
  function transform(){
    tx=clamp(tx,1-scale,0);ty=clamp(ty,1-scale,0);
    plane.style.transform='translate('+tx*100+'%,'+ty*100+'%) scale('+scale+')';
    plane.style.setProperty('--inverse',1/scale);
    key('zoom').textContent=scale+'×';key('in').disabled=scale===4;key('out').disabled=scale===1;
  }
  function centre(){
    const [x,y]=(labels&&room().label)||[room().x,room().y];
    tx=.5-x*scale;ty=.5-y*scale;transform();
  }
  function paint(){
    const {zone,cols,rows}=model.areas;
    const colors=document.createElement('canvas');
    colors.width=cols;colors.height=rows;
    const c=colors.getContext('2d'),img=c.createImageData(cols,rows);
    const active=edit?[43,65,89,255]:[51,108,160,255],empty=[24,40,59,255],normal=[37,55,76,255];
    zone.forEach((v,i)=>img.data.set(v===index?active:v<0?empty:normal,i*4));
    c.putImageData(img,0,0);
    ctx.drawImage(colors,0,0,model.w,model.h);
    ctx.drawImage(model.lines,0,0);
    ctx.strokeStyle='#8ec3ff99';ctx.lineWidth=Math.max(model.w,model.h)/300;
    for(const [n,r] of floor.rooms.entries()){
      if(!r.area||n===index)continue;
      ctx.beginPath();for(const [x,y] of r.area)ctx.lineTo(x*model.w,y*model.h);
      ctx.closePath();ctx.stroke();
    }
  }
  function pin(x,y){
    const marker=document.createElement('button');
    marker.type='button';marker.style.left=x*100+'%';marker.style.top=y*100+'%';
    return marker;
  }
  function show(){
    building.disabled=level.disabled=!!(edit||labels);selector.disabled=!!edit;
    get('.areaWork').hidden=!edit&&!labels;get('.areaNormal').hidden=!!(edit||labels);
    key('remove').hidden=key('clear').hidden=key('snap').hidden=!edit;
    key('resetLabel').hidden=!labels;
    key('draw').innerHTML=icon('edit',17)+(room().area?'Endre grense':'Tegn grense');
    key('auto').hidden=!room().area;
    stage.classList.toggle('drawing',!!edit);
    stage.classList.toggle('labelling',!!labels);
    get('.areaPins').hidden=!!labels;
    if(!labels)get('.areaLabels').replaceChildren();
    get('.areaPins').replaceChildren(...floor.rooms.map((r,i)=>{
      const p=pin(r.x,r.y);
      p.dataset.marker=i;p.textContent=i+1;p.disabled=!!edit;
      p.setAttribute('aria-label',r.name);p.setAttribute('aria-pressed',String(i===index));
      return p;
    }));
    paint();outline();
  }
  function outline(snapped=''){
    const pts=edit?.points||room().area||[];
    const coords=path(pts);
    get('polygon').setAttribute('points',coords);
    get('polyline').setAttribute('points',coords);
    const count=pts.length===1?'1 hjørne':pts.length+' hjørner';
    get('.areaStatus').textContent=snapped||(edit?count:room().area?'Egen grense':'Automatisk');
    stage.classList.toggle('snapped',!!snapped);
    if(labels)return arrangeLabels();
    if(!edit){
      knots.replaceChildren();
      message('Det blå området tilhører '+room().name+'. Trykk på kartet for å velge et annet rom.');
      return;
    }
    key('undo').disabled=!edit.history.length;key('remove').disabled=edit.selected<0;
    key('clear').disabled=!pts.length;key('finish').disabled=pts.length<3;
    for(let i=0;i<pts.length;i++){
      const [x,y]=pts[i];
      let p=knots.children[i];
      if(!p){
        p=pin(x,y);p.dataset.corner=i;
        p.setAttribute('aria-label','Hjørne '+(i+1));
        knots.append(p);
      }
      p.style.left=x*100+'%';p.style.top=y*100+'%';
      p.setAttribute('aria-pressed',String(i===edit.selected));
      p.classList.toggle('attached',!!snapped&&i===edit.selected);
    }
    while(knots.children.length>pts.length)knots.lastChild.remove();
    message(edit.trace?'Trykk på hjørnene rundt markør '+(index+1)+' i rekkefølge. Dra punktene for å finjustere.':
      'Dra hjørnene for å flytte dem. Trykk på en kant for å legge til et hjørne.');
  }
  function message(s,warn=false){
    hint.textContent=s;hint.classList.toggle('areaWarning',warn);
  }
  function checkpoint(){
    if(edit.history.length>=80)edit.history.shift();
    edit.history.push({points:copy(edit.points),selected:edit.selected,trace:edit.trace});
  }
  function apply(points){
    if(points)room().area=points;
    else delete room().area;
    edit=null;model=createScene(floor);show();
  }
  function selectLabel(i){
    if(i===index)return;
    index=i;selector.value=String(i);
    paint();outline();
  }
  function arrangeLabels(){
    const {width:w,height:h}=plane.getBoundingClientRect();
    if(!w||!h)return;
    const requests=labels.pins.map(pin=>{
      const {i}=pin,r=floor.rooms[i];
      const [x,y]=r.label||[r.x,r.y];
      return {...pin,x:x*w,y:y*h,fixed:r.label?1:0,
        owns:(u,v)=>model.areas.at(u*model.w/w,v*model.h/h)===i};
    });
    for(const {i,button,x,y,box} of placeLabels(requests,w,h,1,h-1,false)){
      button.style.left=(box?(box.l+box.w/2):x)*100/w+'%';
      button.style.top=(box?(box.t+box.h/2):y)*100/h+'%';
      button.style.width=(box?.w??52)+'px';
      button.classList.toggle('short',!box||box.w<65);
      button.setAttribute('aria-pressed',String(i===index));
    }
    key('undo').disabled=!labels.history.length;
    key('resetLabel').disabled=!room().label;
    key('finish').disabled=false;
    get('.areaStatus').textContent=room().label?'Egen plassering':'Automatisk';
    message('Dra etikettene dit du vil ha dem. Trykk på et ledig sted for å flytte den valgte etiketten.');
  }
  function rememberLabel(){
    if(labels.history.length>=80)labels.history.shift();
    labels.history.push({i:index,prior:room().label});
  }
  function moveLabel(x,y,button){
    const {w,h,bounds:b}=model;
    const pos=[unit(clamp(x,b.left/w,b.right/w)),unit(clamp(y,b.top/h,b.bottom/h))];
    room().label=pos;
    if(button){
      // Move only the grabbed badge until release. Avoid recomputing the
      // collision layout while the user's finger is still on it.
      button.style.left=pos[0]*100+'%';button.style.top=pos[1]*100+'%';
    }else arrangeLabels();
  }
  function labelAction(id){
    if(id==='undo'&&labels.history.length){
      const {i,prior}=labels.history.pop();
      floor.rooms[i].label=prior;selectLabel(i);
    }
    if(id==='resetLabel'){rememberLabel();delete room().label}
    if(id==='cancel')floor.rooms.forEach((r,i)=>r.label=labels.initial[i]);
    if(id==='finish'||id==='cancel'){labels=null;return show()}
    arrangeLabels();
  }
  function action(id){
    if(locked()||drag)return;
    if(id==='in'||id==='out'||id==='zoom'){
      const prev=scale;
      scale=id==='zoom'?1:clamp(scale+(id==='in'?1:-1),1,4);
      if(prev===1)centre();
      else{tx=.5-(.5-tx)*scale/prev;ty=.5-(.5-ty)*scale/prev;transform()}
      if(labels)arrangeLabels();
      return;
    }
    if(lamps)return lamps.action(id);
    if(labels)return labelAction(id);
    if(!edit){
      if(id==='auto')apply(null);
      if(id==='label'){
        labels={initial:floor.rooms.map(r=>r.label),history:[],
          pins:previewPins(get('.areaLabels'),floor.rooms,showNames,offline)};
        show();
      }
      if(id==='draw'){
        edit={points:copy(room().area)||[],history:[],selected:-1,trace:!room().area,
          targets:snapTargets(editingWalls(floor.plan),floor.rooms,index)};
        show();
      }
      return;
    }
    switch(id){
      case 'snap':
        snapping=!snapping;key('snap').setAttribute('aria-pressed',String(snapping));break;
      case 'undo':if(edit.history.length)Object.assign(edit,edit.history.pop());break;
      case 'clear':checkpoint();edit.points=[];edit.selected=-1;edit.trace=true;break;
      case 'remove':if(edit.selected>=0){checkpoint();edit.points.splice(edit.selected,1);edit.selected=-1;if(edit.points.length<3)edit.trace=true}break;
      case 'cancel':edit=null;return show();
      case 'finish':{
        const issue=boundaryError(floor,index,edit.points);
        if(issue)return message(issue,true);
        return apply(edit.points);
      }
    }
    outline();
  }
  function nearEdge(point,rect){
    let best=18,slot=-1;
    const pts=edit.points;
    for(let i=0;i<pts.length;i++){
      const a=pts[i],b=pts[(i+1)%pts.length];
      const dx=(b[0]-a[0])*rect.width,dy=(b[1]-a[1])*rect.height;
      const u=(point[0]-a[0])*rect.width,v=(point[1]-a[1])*rect.height;
      const p=clamp((u*dx+v*dy)/(dx*dx+dy*dy||1),0,1);
      const d=Math.hypot(u-p*dx,v-p*dy);
      if(d<best){best=d;slot=i+1}
    }
    return slot;
  }
  function coord(raw,rect,moving=-1){
    const match=snapping&&snapTo(edit.targets,raw,rect,edit.points,moving,drag?.snap);
    if(drag)drag.snap=match;
    return match||{at:raw.map(unit),kind:''};
  }
  function tap(x,y,rect,marker){
    const raw=[(x-rect.left)/rect.width,(y-rect.top)/rect.height];
    if(lamps)return lamps.place(raw);
    if(labels){rememberLabel();moveLabel(...raw);return}
    if(!edit){
      const i=marker??model.areas.at((x-rect.left)*model.w/rect.width,(y-rect.top)*model.h/rect.height);
      if(i>=0)select(i);
      return;
    }
    if(edit.points.length>=maxCorners)return message('Maksimalt '+maxCorners+' hjørner per rom.',true);
    const i=edit.trace?edit.points.length:nearEdge(raw,rect);
    if(i<0)return message('Trykk nærmere kanten for å legge til et hjørne.',true);
    const {at,kind}=coord(raw,rect);
    checkpoint();edit.points.splice(i,0,at);edit.selected=i;outline(kind);
  }
  stage.addEventListener('pointerdown',e=>{
    if(locked()||drag||!e.isPrimary||e.button!==0)return;
    e.preventDefault();
    const corner=e.target.closest('[data-corner]'),marker=e.target.closest('[data-marker]');
    const i=corner?Number(corner.dataset.corner):-1,badge=e.target.closest('[data-label]');
    stage.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,tx,ty,rect:plane.getBoundingClientRect(),i,
      marker:marker?Number(marker.dataset.marker):null,moved:false};
    if(lamps)drag.lamp=lamps.pick(e.target.closest('[data-lamp]'));
    if(i>=0){edit.selected=i;outline()}
    if(labels&&badge){
      const b=badge.getBoundingClientRect();
      drag.badge=badge;
      drag.cx=b.left+b.width/2-drag.rect.left;drag.cy=b.top+b.height/2-drag.rect.top;
      selectLabel(Number(badge.dataset.label));
    }
  });
  stage.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const {x,y,i,rect}=drag;
    if(!drag.moved&&distance([x,y],[e.clientX,e.clientY])<4)return;
    if(!drag.moved&&i>=0)checkpoint();
    if(!drag.moved&&drag.badge)rememberLabel();
    drag.moved=true;
    if(drag.lamp){
      lamps.move(drag.lamp,(e.clientX-x)/rect.width,(e.clientY-y)/rect.height);
    }else if(drag.badge){
      moveLabel((drag.cx+e.clientX-x)/rect.width,(drag.cy+e.clientY-y)/rect.height,drag.badge);
    }else if(i>=0){
      const origin=edit.history.at(-1).points[i];
      const raw=[origin[0]+(e.clientX-x)/rect.width,origin[1]+(e.clientY-y)/rect.height];
      const {at,kind}=coord(raw,rect,i);
      edit.points[i]=at;outline(kind);
    }else if(scale>1){
      tx=drag.tx+(e.clientX-x)*scale/rect.width;ty=drag.ty+(e.clientY-y)*scale/rect.height;transform();
    }
  });
  for(const type of ['pointercancel','lostpointercapture','pointerup'])stage.addEventListener(type,e=>{
    if(drag?.id!==e.pointerId)return;
    const {x,y,i,rect,marker,moved,badge,lamp}=drag;
    drag=null;
    if(lamp)return lamps.drop(lamp,type!=='pointerup');
    if(type!=='pointerup'){
      if((i>=0||badge)&&moved)action('undo');
      return;
    }
    if(badge){arrangeLabels();return}
    if(i<0&&!moved)tap(x,y,rect,marker);
  });
  stage.addEventListener('contextmenu',e=>e.preventDefault());
  stage.addEventListener('keydown',e=>{
    if(drag||locked())return;
    const vec={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!vec)return;
    if(lamps&&e.target.hasAttribute('data-lamp')){
      e.preventDefault();
      const rect=plane.getBoundingClientRect(),step=e.shiftKey?10:1;
      lamps.nudge(e.target,vec[0]*step/rect.width,vec[1]*step/rect.height);
      return;
    }
    if(labels&&e.target.hasAttribute('data-label')){
      e.preventDefault();
      const b=e.target.getBoundingClientRect(),rect=plane.getBoundingClientRect(),step=e.shiftKey?10:1;
      selectLabel(Number(e.target.dataset.label));rememberLabel();
      moveLabel((b.left+b.width/2-rect.left+vec[0]*step)/rect.width,(b.top+b.height/2-rect.top+vec[1]*step)/rect.height);
      return;
    }
    if(!edit||!e.target.hasAttribute('data-corner'))return;
    e.preventDefault();
    const i=Number(e.target.dataset.corner);
    checkpoint();edit.selected=i;
    edit.points[i]=edit.points[i].map((v,k)=>unit(v+vec[k]*(e.shiftKey ? .01 : .001)));
    outline();
  });
  form.addEventListener('click',e=>{
    if(locked())return;
    const b=e.target.closest('button[type=button]');
    if(!b)return;
    if(b.dataset.area)return action(b.dataset.area);
    // Pointer gestures are already handled. A touch can also generate a
    // click on the newly inserted corner after pointer capture is released.
    if(e.detail||e.pointerType)return;
    if(lamps)return lamps.pick(b.closest('[data-lamp]'));
    if(b.hasAttribute('data-label')&&labels)selectLabel(Number(b.dataset.label));
    else if(b.hasAttribute('data-marker')&&!edit&&!labels)select(Number(b.dataset.marker));
    else if(b.hasAttribute('data-corner')&&edit&&edit.selected!==Number(b.dataset.corner)){
      edit.selected=Number(b.dataset.corner);outline();
    }
  });
  building.onchange=chooseHouse;
  level.onchange=chooseFloor;
  selector.onchange=()=>select(Number(selector.value));
  building.replaceChildren(...houses.map((b,i)=>new Option(b.name,i)));
  chooseHouse();
  return current=>{
    if(edit||drag||labels)throw new Error('Trykk på Ferdig før du lagrer.');
    return current.map(block=>{
      const draft=houses.find(h=>h.id===block.id);
      if(!draft)return block;
      return {...block,floors:block.floors.map((f,n)=>({...f,rooms:f.rooms.map((r,i)=>{
        const {area,label,lamps}=draft.floors[n].rooms[i];
        const result={...r};
        if(area)result.area=area;else delete result.area;
        if(label)result.label=label;else delete result.label;
        if(lamps?.length)result.lamps=lamps;else delete result.lamps;
        return result;
      })}))};
    });
  };
}
