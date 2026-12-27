import {icon} from './icons.js';
import {floorOrder} from './house-labels.js?v=16';
import {createScene} from './house-scene.js?v=19';
import {maxCorners,boundaryError} from './room-areas.js?v=19';

const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const unit=x=>Math.round(clamp(x,0,1)*10000)/10000;
const tool=(key,label,glyph='')=>'<button type="button" data-area="'+key+'">'+(glyph?icon(glyph,17):'')+label+'</button>';
const path=points=>points.map(([x,y])=>x*10000+','+y*10000).join(' ');
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const copy=area=>area?.map(p=>p.slice());

// Draft only the outlines. Save them against the latest device readings,
// leaving Homey zone links, markers, sensors and lights untouched.
export function mountAreas(form,blocks){
  const houses=blocks.filter(b=>b.floors?.some(f=>f.rooms.length)).map(b=>({
    id:b.id,name:b.name,floors:b.floors.map(f=>({...f,rooms:f.rooms.map(r=>({...r,area:copy(r.area)}))}))
  }));
  let house,floor,model,index=0,edit=null,drag=null,scale=1,tx=0,ty=0;
  const get=sel=>form.querySelector(sel),key=id=>get('[data-area="'+id+'"]');
  const room=()=>floor.rooms[index];
  form.innerHTML='<label class="field" '+(houses.length>1?'':'hidden')+'>Husoversikt<select name="areaHouse"></select></label>'+
    '<div class="areaFields"><label class="field">Etasje<select name="areaFloor"></select></label>'+
    '<label class="field">Rom<select name="areaRoom"></select></label></div>'+
    '<div class="areaPanel"><div class="areaStage"><div class="areaPlane">'+
    '<canvas aria-hidden="true"></canvas><svg viewBox="0 0 10000 10000" preserveAspectRatio="none" aria-hidden="true">'+
    '<polygon/><polyline/></svg><div class="areaPins"></div><div class="areaKnots"></div></div></div>'+
    '<div class="areaBar"><span class="areaStatus"></span><div class="areaZoom">'+
    '<button type="button" data-area="out" aria-label="Zoom ut">−</button>'+
    '<button type="button" data-area="zoom" aria-label="Tilbakestill zoom">1×</button>'+
    '<button type="button" data-area="in" aria-label="Zoom inn">+</button></div></div></div>'+
    '<p class="areaHint" role="status"></p>'+
    '<div class="areaWork"><div class="areaTools">'+tool('undo','Angre')+tool('remove','Fjern hjørne')+tool('clear','Tegn på nytt')+'</div>'+
    '<div class="areaFinish">'+tool('cancel','Avbryt')+tool('finish','Ferdig','done')+'</div></div>'+
    '<div class="areaNormal"><div class="areaTools">'+tool('draw','Tegn grense','edit')+tool('auto','Automatisk','reload')+'</div>'+
    '<button class="primary" type="submit">Lagre romgrenser</button></div>';
  const [building,level,selector]=form.querySelectorAll('select');
  const stage=get('.areaStage'),plane=get('.areaPlane'),knots=get('.areaKnots'),hint=get('.areaHint');
  const canvas=get('canvas'),ctx=canvas.getContext('2d');
  const locked=()=>document.body.classList.contains('busy');
  function chooseHouse(){
    house=houses[Number(building.value)];
    const order=floorOrder(house.floors).filter(i=>house.floors[i].rooms.length);
    level.replaceChildren(...order.map(i=>new Option(house.floors[i].name,i)));
    level.value=String(order.find(i=>house.floors[i].name.toLowerCase().startsWith('1.'))??order[0]);
    chooseFloor();
  }
  function chooseFloor(){
    floor=house.floors[Number(level.value)];
    model=createScene(floor);
    const {w,h}=model;
    canvas.width=w;canvas.height=h;
    stage.style.aspectRatio=w+' / '+h;
    stage.style.width='min(100%, '+(46*w/h)+'dvh)';
    selector.replaceChildren(...floor.rooms.map((r,i)=>new Option((i+1)+' · '+r.name,i)));
    scale=1;tx=ty=0;transform();
    select(0);
  }
  function select(i){
    index=i;selector.value=String(index);
    if(scale>1)centre();
    show();
  }
  function transform(){
    tx=clamp(tx,1-scale,0);ty=clamp(ty,1-scale,0);
    plane.style.transform='translate('+tx*100+'%,'+ty*100+'%) scale('+scale+')';
    plane.style.setProperty('--inverse',1/scale);
    key('zoom').textContent=scale+'×';key('in').disabled=scale===4;key('out').disabled=scale===1;
  }
  function centre(){
    tx=.5-room().x*scale;ty=.5-room().y*scale;transform();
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
    for(const el of [building,selector,level])el.disabled=!!edit;
    get('.areaWork').hidden=!edit;get('.areaNormal').hidden=!!edit;
    key('draw').innerHTML=icon('edit',17)+(room().area?'Endre grense':'Tegn grense');
    key('auto').hidden=!room().area;
    stage.classList.toggle('drawing',!!edit);
    get('.areaPins').replaceChildren(...floor.rooms.map((r,i)=>{
      const p=pin(r.x,r.y);
      p.dataset.marker=i;p.textContent=i+1;p.disabled=!!edit;
      p.setAttribute('aria-label',r.name);p.setAttribute('aria-pressed',String(i===index));
      return p;
    }));
    paint();outline();
  }
  function outline(){
    const pts=edit?.points||room().area||[];
    const coords=path(pts);
    get('polygon').setAttribute('points',coords);
    get('polyline').setAttribute('points',coords);
    get('.areaStatus').textContent=edit?pts.length+' hjørner':room().area?'Egen grense':'Automatisk';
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
  function action(id){
    if(locked()||drag)return;
    if(id==='in'||id==='out'||id==='zoom'){
      const prev=scale;
      scale=id==='zoom'?1:clamp(scale+(id==='in'?1:-1),1,4);
      if(prev===1)centre();
      else{tx=.5-(.5-tx)*scale/prev;ty=.5-(.5-ty)*scale/prev;transform()}
      return;
    }
    if(!edit){
      if(id==='auto')apply(null);
      if(id==='draw'){
        edit={points:copy(room().area)||[],history:[],selected:-1,trace:!room().area};
        show();
      }
      return;
    }
    switch(id){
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
  function coord(x,y,rect){
    const px=(x-rect.left)/rect.width,py=(y-rect.top)/rect.height;
    // Share a corner with an adjoining room when tapping close to it.
    for(const [n,r] of floor.rooms.entries()){
      if(n===index)continue;
      for(const pair of r.area||[]){
        if(Math.hypot((pair[0]-px)*rect.width,(pair[1]-py)*rect.height)<8)return pair.slice();
      }
    }
    return [unit(px),unit(py)];
  }
  function tap(x,y,rect,marker){
    if(!edit){
      const i=marker??model.areas.at((x-rect.left)*model.w/rect.width,(y-rect.top)*model.h/rect.height);
      if(i>=0)select(i);
      return;
    }
    if(edit.points.length>=maxCorners)return message('Maksimalt '+maxCorners+' hjørner per rom.',true);
    const p=coord(x,y,rect),i=edit.trace?edit.points.length:nearEdge(p,rect);
    if(i<0)return message('Trykk nærmere kanten for å legge til et hjørne.',true);
    checkpoint();edit.points.splice(i,0,p);edit.selected=i;outline();
  }
  stage.addEventListener('pointerdown',e=>{
    if(locked()||drag||!e.isPrimary||e.button!==0)return;
    e.preventDefault();
    const corner=e.target.closest('[data-corner]'),marker=e.target.closest('[data-marker]');
    const i=corner?Number(corner.dataset.corner):-1;
    stage.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,tx,ty,rect:plane.getBoundingClientRect(),i,
      marker:marker?Number(marker.dataset.marker):null,moved:false};
    if(i>=0){edit.selected=i;outline()}
  });
  stage.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const {x,y,i,rect}=drag;
    if(!drag.moved&&distance([x,y],[e.clientX,e.clientY])<4)return;
    if(!drag.moved&&i>=0)checkpoint();
    drag.moved=true;
    if(i>=0){
      const origin=edit.history.at(-1).points[i];
      edit.points[i]=coord(rect.left+origin[0]*rect.width+e.clientX-x,rect.top+origin[1]*rect.height+e.clientY-y,rect);
      outline();
    }else if(scale>1){
      tx=drag.tx+(e.clientX-x)*scale/rect.width;ty=drag.ty+(e.clientY-y)*scale/rect.height;transform();
    }
  });
  for(const type of ['pointercancel','lostpointercapture','pointerup'])stage.addEventListener(type,e=>{
    if(drag?.id!==e.pointerId)return;
    const {x,y,i,rect,marker,moved}=drag;
    drag=null;
    if(type!=='pointerup'){
      if(i>=0&&moved)action('undo');
      return;
    }
    if(i<0&&!moved)tap(x,y,rect,marker);
  });
  stage.addEventListener('contextmenu',e=>e.preventDefault());
  stage.addEventListener('keydown',e=>{
    if(!edit||drag||locked()||!e.target.hasAttribute('data-corner'))return;
    const vec={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!vec)return;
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
    if(b.dataset.area)action(b.dataset.area);
    else if(!e.detail&&b.hasAttribute('data-marker')&&!edit)select(Number(b.dataset.marker));
    else if(!e.detail&&b.hasAttribute('data-corner')&&edit){edit.selected=Number(b.dataset.corner);outline()}
  });
  building.onchange=chooseHouse;
  level.onchange=chooseFloor;
  selector.onchange=()=>select(Number(selector.value));
  building.replaceChildren(...houses.map((b,i)=>new Option(b.name,i)));
  chooseHouse();
  return current=>{
    if(edit||drag)throw new Error('Avslutt tegningen med Ferdig før du lagrer.');
    return current.map(block=>{
      const draft=houses.find(h=>h.id===block.id);
      if(!draft)return block;
      return {...block,floors:block.floors.map((f,n)=>({...f,rooms:f.rooms.map((r,i)=>{
        const area=draft.floors[n].rooms[i].area;
        const result={...r};
        if(area)result.area=area;else delete result.area;
        return result;
      })}))};
    });
  };
}
