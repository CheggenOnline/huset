import {prepareTexture} from './house-scene.js?v=25';
import {roomStats} from './house-labels.js?v=25';
import {unit} from './room-snap.js?v=20';
import {inRoom,power} from './room-glow.js?v=22';

const count=n=>n===1?'1 lampe':n+' lamper';
export const hasLights=r=>r.lights?.length||r.lamps?.length;

// The plan, viewport, zoom and save transaction belong to the area editor.
// This tool edits immutable sets of lamp points in its private floor draft.
export function lampEditor({get,key,tool,pin,paint,message,ctx,offline}){
  get('.areaFields').insertAdjacentHTML('afterend',
    '<label class="field">Lys i Homey<select name="lampSource"></select></label>');
  const select=get('[name=lampSource]'),pins=get('.areaPins'),status=get('.areaStatus');
  pins.className='areaPins lampPins';
  get('.areaStage').classList.add('placing');
  get('.areaWork').remove();
  key('auto').remove();
  get('.areaTools').innerHTML=tool('undoLamp','Angre')+tool('removeLamp','Fjern lampe')+
    tool('testGlow','Test glød','sun');
  select.parentElement.insertAdjacentHTML('afterend',
    '<div class="lampTest" hidden><label for="lampLevel">Lysstyrke i rommet <output for="lampLevel"></output></label>'+
    '<input id="lampLevel" type="range" min="0" max="100" step="1" value="60"></div>');
  const slider=get('#lampLevel'),test=key('testGlow');
  let floor,model,index,room,sources,source,selected=-1,testing=false;
  const histories=new WeakMap();
  const points=id=>room.lamps?.find(l=>l.id===id)?.points||[];
  const current=()=>points(source?.id);

  function open(f,m,i){
    floor=f;model=m;index=i;room=f.rooms[i];testing=false;
    if(!histories.has(room))histories.set(room,[]);
    sources=[...(room.lights||[])];
    // A deleted or moved device must remain removable from the drawing,
    // but must never illuminate the room or become a controllable device.
    let missing=0;
    for(const l of room.lamps||[])if(!sources.some(s=>s.id===l.id)){
      sources.push({id:l.id,name:'Tidligere lys '+(++missing),missing:true});
    }
    source=sources[0];selected=current().length-1;
    render();
  }
  function updateControls(){
    const n=current().length;
    select.replaceChildren(...(sources.length?sources.map(s=>{
      const len=points(s.id).length;
      return new Option(s.name+' · '+(len?count(len):'Automatisk'),s.id);
    }):[new Option('Ingen lys i rommet','')]));
    if(source)select.value=source.id;
    select.parentElement.hidden=testing;
    select.disabled=!source||testing;
    const state=offline||source?.missing||source?.available===false||source?.on==null?'Ukjent':
      !source.on?'Av':source.level==null&&source.dim==null?'På':Math.round(power(source)*100)+' %';
    status.textContent=testing?'Forhåndsvisning':!source?'Ingen lys':(n?count(n):'Automatisk')+' · '+state;
    key('undoLamp').disabled=!histories.get(room).length;
    key('removeLamp').disabled=selected<0;
    key('undoLamp').hidden=key('removeLamp').hidden=testing;
    test.disabled=!room.lights?.length;
    test.setAttribute('aria-pressed',String(testing));
    test.lastChild.textContent=testing?'Tilbake til plassering':'Test glød';
    get('.lampTest').hidden=!testing;
    pins.hidden=testing;
    if(testing)return message('Prøv lysstyrken på alle lampene i '+room.name+'. Testen endrer bare bildet.');
    if(!room.zoneId)return message('Koble rommet til en Homey-sone under Rediger oppsett først.');
    if(!source)return message('Ingen lys funnet i denne sonen. Velg et annet rom.');
    if(source.missing)return message('Dette lyset finnes ikke lenger i sonen. Du kan fjerne de gamle lampene her.',true);
    if(current().some(p=>!inRoom(model,index,p)))return message('En lampe ligger utenfor rommet. Flytt den røde markøren inn i det blå området.',true);
    message('Trykk én gang per lampe i det blå rommet. Dra en lampe for å flytte den.');
  }
  function preview(){
    const level=Number(slider.value);
    get('.lampTest output').textContent=level+' %';
    // Preview uses copies only. No slider value or simulated state is saved.
    const rooms=floor.rooms.map((r,i)=>i!==index?r:{...r,lights:r.lights.map(l=>({
      ...l,on:level>0,available:true,level,dim:level/100
    }))});
    prepareTexture(model,rooms,rooms.map((r,i)=>roomStats(r,offline&&i!==index)));
    ctx.drawImage(model.texture,0,0,model.w,model.h);
    ctx.drawImage(model.lines,0,0);
  }
  function mark(){
    for(const b of pins.children){
      const active=sources[b.dataset.source]===source;
      b.classList.toggle('chosen',active);
      b.setAttribute('aria-pressed',String(active&&Number(b.dataset.lamp)===selected));
    }
  }
  function render(){
    updateControls();
    if(testing)return preview();
    paint();
    const buttons=[];
    sources.forEach((s,j)=>points(s.id).forEach((at,n)=>{
      const b=pin(...at);
      b.dataset.source=j;b.dataset.lamp=n;b.textContent=n+1;
      b.classList.toggle('misplaced',!inRoom(model,index,at));
      b.setAttribute('aria-label',s.name+', lampe '+(n+1));
      buttons.push(b);
    }));
    pins.replaceChildren(...buttons);
    mark();
  }
  select.onchange=()=>{
    source=sources.find(s=>s.id===select.value);
    selected=current().length-1;
    updateControls();mark();
  };
  slider.oninput=preview;

  function change(next,position){
    const history=histories.get(room);
    if(history.length>=80)history.shift();
    history.push({lamps:room.lamps,source,selected});
    const lamps=(room.lamps||[]).filter(l=>l.id!==source.id);
    if(next.length)lamps.push({id:source.id,points:next});
    room.lamps=lamps.length?lamps:undefined;
    selected=position;
    render();
  }
  function action(id){
    if(id==='testGlow'){testing=!testing;render();return}
    if(testing)return;
    if(id==='undoLamp'){
      const previous=histories.get(room).pop();
      if(!previous)return;
      room.lamps=previous.lamps;source=previous.source;selected=previous.selected;
      render();
    }
    if(id==='removeLamp'&&selected>=0){
      const next=current().filter((p,i)=>i!==selected);
      change(next,Math.min(selected,next.length-1));
    }
  }
  function pick(b){
    if(testing||!b)return;
    source=sources[b.dataset.source];selected=Number(b.dataset.lamp);
    updateControls();mark();
    return {button:b,origin:current()[selected]};
  }
  // For wall fixtures, allow a small miss on the wall itself. Resolve it
  // to an inside cell on the selected side, even at high zoom.
  function position(raw){
    const at=raw.map(unit);
    if(inRoom(model,index,at))return at;
    const {cols,rows,zone}=model.areas;
    const {width,height}=pins.getBoundingClientRect();
    if(!width||!height)return null;
    const x=at[0]*cols,y=at[1]*rows,dx=7*cols/width,dy=7*rows/height;
    let best=null,distance=7;
    for(let j=Math.max(0,Math.floor(y-dy));j<Math.min(rows,y+dy);j++){
      for(let i=Math.max(0,Math.floor(x-dx));i<Math.min(cols,x+dx);i++){
        if(zone[j*cols+i]!==index)continue;
        const d=Math.hypot((i+.5-x)*width/cols,(j+.5-y)*height/rows);
        if(d<distance){distance=d;best=[unit((i+.5)/cols),unit((j+.5)/rows)]}
      }
    }
    return best;
  }
  function place(raw,replace=-1){
    if(testing||!source||source.missing)return;
    const at=position(raw);
    if(!at){
      message('Plasser lampen i det blå feltet. Du kan justere området under Romgrenser.',true);
      return;
    }
    const next=current().slice(),n=replace<0?next.length:replace;
    if(next.some(([x,y],i)=>i!==n&&x===at[0]&&y===at[1])){
      message('Det står allerede en lampe på dette punktet.',true);return;
    }
    next[n]=at;change(next,n);
  }
  function move(grab,dx,dy){
    if(source.missing)return;
    const at=[unit(grab.origin[0]+dx),unit(grab.origin[1]+dy)];
    grab.at=at;
    grab.button.style.left=at[0]*100+'%';grab.button.style.top=at[1]*100+'%';
    grab.button.classList.toggle('misplaced',!inRoom(model,index,at));
  }
  function drop(grab,cancelled){
    if(!grab.at)return;
    grab.button.style.left=grab.origin[0]*100+'%';grab.button.style.top=grab.origin[1]*100+'%';
    grab.button.classList.toggle('misplaced',!inRoom(model,index,grab.origin));
    if(!cancelled)place(grab.at,selected);
  }
  function nudge(button,dx,dy){
    const grab=pick(button);
    if(!grab||source.missing)return;
    place([grab.origin[0]+dx,grab.origin[1]+dy],selected);
    pins.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  return {open,action,place,pick,move,drop,nudge};
}
