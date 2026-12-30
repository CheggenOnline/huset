import {icon} from './icons.js';
import {cleanFloors,liveHouse,roomContent,sensorKey} from './house-model.js?v=25';
import {importPlan,planImage,sampleFloor} from './plan.js?v=25';
import {contains} from './room-areas.js?v=19';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(key,label,style='text',glyph='',i='')=>'<button type="button" class="'+style+'" data-plan="'+key+'" data-index="'+i+'">'+
  (glyph?icon(glyph,18):'')+esc(label)+'</button>';
const option=(v,label,selected)=>'<option value="'+esc(v)+'" '+(selected?'selected':'')+'>'+esc(label)+'</option>';
const nameField=(key,label,value,placeholder='')=>'<label class="field">'+label+'<input name="'+key+
  '" type="text" maxlength="40" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'"></label>';
const basement='Kjeller';
const emptyFloor=(name='1. etasje')=>({name,plan:null,rooms:[]});
const normalize=x=>x.toLocaleLowerCase('nb').trim();

const countText=n=>n+(n===1?' måling':' målinger');
const summary=({values,lights})=>countText(values.length)+' · '+lights.length+' lys';
const manual=':manual';
export function mountEditor(form,block,catalog,demo,error){
  const {zones,sensors}=catalog;
  const zoneName=id=>zones.find(z=>z.id===id)?.name.slice(0,40)||'';
  const root=form.querySelector('#floorEditor'),settings=form.querySelector('#houseSettings');
  const el=selector=>root.querySelector(selector);
  const floors=cleanFloors(block.floors);
  if(!floors.length)floors.push(emptyFloor());
  let index=0,editing=null,moving=null,loading=false;
  const floor=()=>floors[index];
  const message=()=>{const e=document.getElementById('formError');if(e)e.hidden=true};
  const isBasement=f=>normalize(f.name)===normalize(basement);
  function numberedName(except){
    const used=floors.filter(f=>f!==except&&!isBasement(f));
    let n=used.length+1;
    while(used.some(f=>normalize(f.name)===n+'. etasje'))n++;
    return n+'. etasje';
  }
  function floorOptions(){
    const current=floor();
    const list=floors.map((t,n)=>option(n,t.name||'Uten navn',n===index)).join('');
    if(!current.plan&&isBasement(current)){
      return list+'<optgroup label="Velg etasjenavn">'+option('numbered',numberedName(current))+'</optgroup>';
    }
    if(floors.some(isBasement)||current.plan&&(floors.length>=16||floors.some(f=>!f.plan)))return list;
    return list+'<optgroup label="'+(current.plan?'Legg til etasje':'Velg etasjenavn')+'">'+option('basement',basement)+'</optgroup>';
  }
  function showFloor(scroll=false){
    editing=null;settings.hidden=false;
    const f=floor();
    const tabs='<div class="floorRow"><select aria-label="Velg etasje" name="floor">'+
      floorOptions()+'</select>'+btn('add','Legg til etasje','text','plus')+'</div>';
    const upload='<label class="uploadPlan '+(f.plan?'replacePlan':'')+'">'+icon(f.plan?'reload':'plus',20)+
      '<span>'+(f.plan?'Bytt plantegning':'Last opp plantegning')+'</span>'+
      '<input type="file" name="plan" accept="image/jpeg,image/png,image/webp,image/heic,image/heif"></label>';
    const pins=f.rooms.map((r,n)=>'<button class="editPin" type="button" data-plan="room" data-index="'+n+
      '" style="left:'+r.x*100+'%;top:'+r.y*100+'%" aria-label="Rediger '+esc(r.name)+'"><span>'+(n+1)+'</span></button>').join('');
    const drawing=f.plan?'<div class="markPlan"><button type="button" data-plan="point" aria-label="Plasser rom på tegningen"></button>'+pins+'</div>':'';
    const help=moving!==null?'<p class="placeHint">Trykk på den nye plasseringen til «'+esc(f.rooms[moving].name)+'».</p>'+btn('cancelMove','Avbryt flytting'):
      '<p class="placeHint">'+icon('plus',16)+'Trykk på tegningen for å legge til et rom.</p>';
    const roomList=f.rooms.length?'<div class="menugroup roomList">'+f.rooms.map((r,n)=>
      '<button type="button" class="menu" data-plan="room" data-index="'+n+'"><b>'+(n+1)+'</b><span><strong>'+esc(r.name)+'</strong><small>'+
      (r.zoneId?summary(roomContent(r,catalog)):(r.sensors.length?countText(r.sensors.length):'Ingen målinger')+' · Manuelt')+'</small></span>'+icon('edit',17)+'</button>').join('')+'</div>':'';
    root.innerHTML=tabs+nameField('floorName','Navn på etasjen',f.name)+
      (f.plan?help+drawing+roomList:'<p class="hint">Bruk et bilde av én etasje med tydelige vegger. Har du en PDF, kan du ta et skjermbilde.</p>')+
      '<div class="floorTools">'+upload+(f.plan||floors.length>1?btn('removeFloor','Slett etasje','text removePlan','bin'):'')+'</div>'+
      (!f.plan&&demo?btn('sample','Prøv eksempel med fire rom','text samplePlan','home'):'')+
      '<div class="planConfirm"></div><p class="hint planPrivacy">'+(demo?'I demoen lagres tegningen på denne enheten.':
        'En forenklet tegning deles via Homey med dem som kan lese variablene. Fjern adresse og annen privat tekst fra bildet først.')+'</p>'+
      '<div class="stickyActions"><button class="primary" type="submit">Lagre husoversikt</button></div>';
    if(f.plan){
      el('.markPlan').style.width='min(100%, '+(52*f.plan.w/f.plan.h)+'dvh)';
      el('.markPlan [data-plan=point]').append(planImage(f.plan));
    }
    if(scroll)(el('.placeHint')||el('.floorRow')).scrollIntoView({block:'center'});
  }
  function editRoom(n,point){
    const r=point?{...point,name:'',sensors:[]}:floor().rooms[n];
    const chosen=new Set(r.sensors.map(sensorKey));
    const options=new Map(sensors);
    for(const s of r.sensors)if(!options.has(sensorKey(s)))options.set(sensorKey(s),{...s,source:'Utilgjengelig enhet',title:s.cap,zone:'',value:'—'});
    const selected=r.zoneId||(point&&zones.length?'':manual);
    const missing=r.zoneId&&!zoneName(r.zoneId);
    editing={n,r,chosen,options,zoneId:r.zoneId,primary:r.primary};
    settings.hidden=true;
    const picker='<label class="field">Sone eller rom i Homey<select name="roomZone">'+
      (!selected?'<option value="" selected disabled>Velg sone eller rom</option>':'')+
      (missing?option(r.zoneId,r.name+' · Lagret sone',true):'')+
      zones.map(z=>option(z.id,z.label,z.id===selected)).join('')+
      option(manual,'Velg målinger manuelt',selected===manual)+'</select></label>';
    const warning=catalog.noZones?'Kunne ikke hente sonene. Sjekk «Vis soner» i Homey.':
      missing?'Den lagrede sonen finnes ikke i listen. Velg en annen hvis den er slettet.':
      !zones.length?'Fant ingen soner. Du kan velge målinger manuelt.':'';
    root.innerHTML='<div class="roomHeading">'+btn('back','Tilbake til '+floor().name,'text','back')+'</div>'+
      picker+(warning?'<p class="hint zoneWarning">'+esc(warning)+'</p>':'')+
      '<p class="hint" id="linkHelp">Velg rommet for å hente alle lys og sensorer i sonen automatisk.</p>'+
      '<div id="roomSettings">'+nameField('roomName','Navn på kartet',r.name,'For eksempel Stue')+
      '<div id="primaryReading"></div><div id="zonePreview"></div>'+
      '<div id="manualSensors"><h3>Sensorer fra Homey</h3>'+
      '<p class="hint">Velg målingene du vil se i rommet. Første valg vises øverst blant målingene.</p>'+
      '<label class="search">'+icon('search',19)+'<input type="search" name="sensorSearch" placeholder="Søk etter rom, enhet eller måling" aria-label="Søk i sensorer"></label>'+
      '<div id="sensorOptions"></div></div></div>'+
      (!point?'<div class="floorTools">'+btn('move','Flytt markør','text','edit')+btn('removeRoom','Slett rom','text removePlan','bin')+'</div>':'')+
      '<div class="planConfirm"></div><div class="stickyActions">'+btn('done','Ferdig med rom','primary','check')+'</div>';
    renderLink(selected);
    form.closest('dialog').scrollTop=0;
  }
  function renderLink(choice){
    const id=choice===manual?'':choice;
    const field=el('[name=roomName]'),previous=editing.zoneId;
    if(id!==previous&&id&&(!field.value.trim()||field.value===zoneName(previous)))field.value=zoneName(id);
    editing.zoneId=id;
    if(id!==previous)editing.primary=editing.r.zoneId===id?editing.r.primary:undefined;
    el('#roomSettings').hidden=!choice;
    el('#linkHelp').hidden=!!choice;
    el('[data-plan=done]').disabled=!choice;
    el('#manualSensors').hidden=!!id;
    el('#zonePreview').replaceChildren();
    el('#primaryReading').replaceChildren();
    if(!choice)return;
    if(!id){updatePrimary();renderSensors();return}
    const group=roomContent({zoneId:id},catalog);
    const {lights,values}=group;
    const row=(glyph,title,info,value)=>'<div class="zoneDevice">'+icon(glyph,18)+'<span>'+esc(title)+
      (info?'<small>'+esc(info)+'</small>':'')+'</span><b>'+esc(value)+'</b></div>';
    el('#zonePreview').innerHTML=(!values.length&&!lights.length?
      '<p class="hint">Ingen lys eller målinger i sonen ennå. Nye enheter vises automatisk.</p>':
      '<details class="zoneDevices"><summary>'+icon('link',18)+summary(group)+icon('down',16)+'</summary><div>'+
      lights.map(t=>row('bulb',t.name,'',t.on===null?'—':t.on?'På':'Av')).join('')+
      values.map(s=>row('thermo',s.title,s.source,s.value)).join('')+'</div></details>'+
      '<p class="hint">Lys og sensorer oppdateres automatisk når du endrer sonen i Homey.</p>');
    if(values.length||editing.primary){
      const missing=editing.primary&&!values.some(s=>sensorKey(s)===editing.primary);
      const auto=values.length?'Automatisk · '+values[0].title:'Automatisk';
      el('#primaryReading').innerHTML='<label class="field">Første måling i romvinduet<select name="primaryReading">'+
        option('',auto,!editing.primary)+(missing?option(editing.primary,'Lagret måling · ikke tilgjengelig',true):'')+
        values.map(s=>option(sensorKey(s),s.title+' · '+s.source,sensorKey(s)===editing.primary)).join('')+'</select></label>';
    }
  }
  function updatePrimary(){
    const {chosen,options}=editing;
    el('#primaryReading').innerHTML=chosen.size>1?'<label class="field">Første måling i romvinduet<select name="primaryReading">'+
      Array.from(chosen,(id,i)=>{const s=options.get(id);return option(id,s.title+' · '+s.source+(s.zone?' · '+s.zone:''),!i)}).join('')+'</select></label>':'';
  }
  function renderSensors(){
    const {chosen,options}=editing;
    const query=normalize(el('[name=sensorSearch]').value),name=normalize(el('[name=roomName]').value);
    const label=s=>[s.zone,s.source,s.title].join(' ');
    const rank=s=>chosen.has(sensorKey(s))?0:name&&normalize(s.zone)===name?1:2;
    const list=[...options.values()].filter(s=>normalize(label(s)).includes(query))
      .sort((a,b)=>rank(a)-rank(b)||label(a).localeCompare(label(b),'nb'));
    el('#sensorOptions').innerHTML=list.length?'<div class="menugroup sensorPicks">'+list.map(s=>{
      const k=sensorKey(s);
      return '<label class="pickrow"><input type="checkbox" data-sensor="'+esc(k)+'" '+(chosen.has(k)?'checked':'')+'><span>'+
        esc(s.title)+'<small>'+esc([s.zone,s.source].filter(Boolean).join(' · '))+'</small></span><b>'+esc(s.value)+'</b></label>';
    }).join('')+'</div>':'<p class="hint">'+(query?'Ingen treff.':'Fant ingen målinger. Du kan fortsatt plassere rom på tegningen.')+'</p>';
  }
  function done(){
    const {n,r,chosen,options,zoneId,primary}=editing;
    if(!el('[name=roomZone]').value)return error('Velg en sone eller velg målinger manuelt.');
    const name=el('[name=roomName]').value.trim()||zoneName(zoneId);
    if(!name){error('Gi rommet et navn.');return}
    if(!zoneId&&chosen.size>30){error('Velg inntil 30 målinger per rom.');return}
    // Retain the prior manual selection when switching a marker to live mode.
    const manualSensors=zoneId?r.sensors:Array.from(chosen,id=>{
      const {device,cap}=options.get(id);return {device,cap};
    });
    floor().rooms[n]={x:r.x,y:r.y,name,sensors:manualSensors,...(r.area?{area:r.area}:{}),
      ...(r.lamps&&zoneId===r.zoneId?{lamps:r.lamps}:{}),
      ...(r.label?{label:r.label}:{}),...(zoneId?{zoneId,...(primary?{primary}:{})}:{})};
    moving=null;showFloor(true);
  }
  function confirm(key,question,label){
    const box=el('.planConfirm');
    box.innerHTML='<p>'+esc(question)+'</p>'+btn(key,label,'danger')+btn('cancel','Avbryt','secondary');
    box.scrollIntoView({block:'center'});
  }
  function setFloor(n){
    index=n;moving=null;showFloor(true);
  }
  root.addEventListener('input',e=>{
    if(e.target.name==='floorName'){
      floor().name=e.target.value;
      el('[name=floor]').innerHTML=floorOptions();
    }
    if(!editing?.zoneId&&(e.target.name==='sensorSearch'||e.target.name==='roomName'))renderSensors();
  });
  root.addEventListener('change',async e=>{
    if(loading||!form.isConnected)return;
    const target=e.target;
    message();
    if(target.name==='floor'){
      if(target.value==='basement'){
        if(floor().plan){
          floors.push(emptyFloor(basement));
          return setFloor(floors.length-1);
        }
        floor().name=basement;
        return setFloor(index);
      }
      if(target.value==='numbered'){
        floor().name=numberedName(floor());
        return setFloor(index);
      }
      return setFloor(Number(target.value));
    }
    if(target.name==='roomZone')return renderLink(target.value);
    if(target.dataset.sensor){
      const k=target.dataset.sensor;
      if(target.checked)editing.chosen.add(k);else editing.chosen.delete(k);
      return updatePrimary();
    }
    if(target.name==='primaryReading'){
      if(editing.zoneId)editing.primary=target.value;
      else editing.chosen=new Set([target.value,...editing.chosen]);
      return;
    }
    if(target.name!=='plan'||!target.files?.length)return;
    const button=el('.uploadPlan span'),old=button.textContent;
    button.textContent='Leser bildet …';loading=true;root.inert=true;
    try{
      const plan=await importPlan(target.files[0]);
      if(!form.isConnected)return;
      floor().plan=plan;moving=null;showFloor(true);
    }catch(ex){if(form.isConnected){button.textContent=old;target.value='';error(ex.message)}}
    finally{root.inert=false;loading=false}
  });
  root.addEventListener('click',e=>{
    const button=e.target.closest('button[data-plan]');
    if(!button||loading||document.body.classList.contains('busy'))return;
    message();
    const id=Number(button.dataset.index);
    switch(button.dataset.plan){
      case 'sample':
        if(demo&&!floor().plan){Object.assign(floor(),sampleFloor());showFloor(true)}
        break;
      case 'add':
        if(floors.length>=16)return error('Du kan ha opptil 16 etasjer.');
        if(!floor().plan||!floor().name.trim())return error('Gi etasjen et navn og velg en tegning først.');
        floors.push(emptyFloor(numberedName()));setFloor(floors.length-1);break;
      case 'room':moving=null;return editRoom(id);
      case 'point':{
        const box=button.getBoundingClientRect();
        const pos=v=>Math.round(Math.max(0,Math.min(1,v))*10000)/10000;
        const point=e.detail===0?{x:.5,y:.5}:{x:pos((e.clientX-box.left)/box.width),y:pos((e.clientY-box.top)/box.height)};
        const occupied=floor().rooms.find((r,i)=>i!==moving&&r.area&&contains(r.area,point,false));
        if(occupied)return error('Punktet ligger i '+occupied.name+'. Du kan justere grensen under Innstillinger → Romgrenser.');
        if(moving!==null){
          const area=floor().rooms[moving].area;
          if(area&&!contains(area,point))return error('Flytt markøren innenfor rommet, eller endre grensen under Innstillinger → Romgrenser.');
          Object.assign(floor().rooms[moving],point);moving=null;return showFloor();
        }
        if(floor().rooms.length>=60)return error('Du kan ha opptil 60 rom per etasje.');
        return editRoom(floor().rooms.length,point);
      }
      case 'move':moving=editing.n;return showFloor(true);
      case 'done':return done();
      case 'back':case 'cancelMove':moving=null;return showFloor(true);
      case 'removeRoom':return confirm('dropRoom','Slett «'+editing.r.name+'» fra tegningen?','Slett rom');
      case 'dropRoom':floor().rooms.splice(editing.n,1);return showFloor(true);
      case 'removeFloor':return confirm('dropFloor','Slett «'+floor().name+'» og alle rommene på denne etasjen?','Slett etasje');
      case 'dropFloor':
        floors.splice(index,1);
        if(!floors.length)floors.push(emptyFloor());
        return setFloor(Math.max(0,index-1));
      case 'cancel':el('.planConfirm').replaceChildren();break;
    }
  });
  form.addEventListener('submit',e=>{
    if(editing){e.preventDefault();e.stopPropagation();done()}
  });
  showFloor();
  return {back(){
    if(!editing&&moving===null)return false;
    moving=null;message();showFloor(true);
    return true;
  },build(data){
    if(loading||editing)throw new Error('Gjør ferdig rommet og vent til bildet er klart.');
    const name=data.get('sectionName').trim();
    if(!name)throw new Error('Gi seksjonen et navn.');
    const missingBasement=floors.findIndex(f=>isBasement(f)&&!f.plan);
    if(missingBasement>=0){
      setFloor(missingBasement);
      throw new Error('Last opp en plantegning for kjelleren før du lagrer.');
    }
    const used=floors.length===1&&!floors[0].plan?[]:floors;
    const missing=used.findIndex(f=>!f.name.trim()||!f.plan);
    if(missing>=0){setFloor(missing);throw new Error('Gi hver etasje et navn og last opp en plantegning.')}
    return liveHouse({...block,name,size:data.get('size'),floors:cleanFloors(used)},catalog);
  }};
}
