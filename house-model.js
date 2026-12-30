import {shapeError} from './room-areas.js?v=19';
import {heimdallMode,heimdallTriggered} from './house-sensors.js?v=25';

// A marker stores a Homey zone ID or a manual list. Device membership and
// values are resolved locally from each new Homey snapshot on both phones.
const deviceId=/^[a-zA-Z0-9_-]{1,100}$/;
const capabilityId=/^(?:measure_|meter_|alarm_)[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,109}$/;
const known={
  measure_temperature:['Temperatur','°C'], measure_humidity:['Luftfuktighet','%'],
  measure_co2:['CO₂','ppm'], measure_pm25:['PM2,5','µg/m³'], measure_pressure:['Lufttrykk','hPa'],
  measure_luminance:['Lysstyrke','lx'], measure_power:['Effekt','W'], meter_power:['Energi','kWh'],
  measure_battery:['Batteri','%'], measure_noise:['Lydnivå','dB'],
  alarm_motion:['Bevegelse','','Bevegelse','Ingen bevegelse'], alarm_presence:['Tilstedeværelse','','Tilstede','Tomt'],
  alarm_contact:['Kontakt','','Åpen','Lukket'], alarm_water:['Vann','','Vann registrert','Tørt'],
  alarm_smoke:['Røyk','','Røyk registrert','Ingen røyk'], alarm_battery:['Lavt batteri','','Lavt batteri','OK'],
  alarm_fire:['Brann','','Brannalarm','Ingen alarm'], alarm_heat:['Varme','','Varmealarm','Ingen alarm'],
  alarm_co:['Karbonmonoksid','','CO-alarm','Ingen alarm'], alarm_gas:['Gass','','Gassalarm','Ingen alarm'],
  alarm_co2:['CO₂','','CO₂-alarm','Ingen alarm'], alarm_leak:['Lekkasje','','Lekkasje','Tørt'],
  alarm_intrusion:['Innbrudd','','Innbruddsalarm','Ingen alarm'],alarm_burglar:['Innbrudd','','Innbruddsalarm','Ingen alarm'],
  alarm_generic:['Alarm','','Alarm utløst','Ingen alarm'], alarm_tamper:['Sabotasje','','Sabotasje','Ingen alarm'],
  alarm_vibration:['Vibrasjon','','Vibrasjon','Ingen vibrasjon'],alarm_occupancy:['Tilstedeværelse','','Tilstede','Tomt'],
  homealarm_state:['Alarmmodus']
};
const alarmModes=new Map([['armed','Aktivert'],['partially_armed','Delvis aktivert'],['disarmed','Deaktivert'],['triggered','Alarm utløst']]);
const numberFormat=new Intl.NumberFormat('nb-NO',{maximumFractionDigits:2});
const text=v=>String((typeof v==='string'?v:v?.no||v?.nb||v?.en)||'').trim().slice(0,65);
export const sensorKey=s=>s.device+':'+s.cap;
const validId=id=>typeof id==='string'&&deviceId.test(id);
const byName=new Intl.Collator('nb',{numeric:true,sensitivity:'base'}).compare;
const customId=/^[a-zA-Z][a-zA-Z0-9_.-]{0,119}$/;
function readings(raw,zones){
  const result=new Map();
  for(const d of Object.values(raw||{})){
    if(typeof d?.id!=='string'||!deviceId.test(d.id))continue;
    const caps=d.capabilitiesObj||{};
    // An unavailable alarm can still be listed by Homey without a reading.
    const listed=Array.isArray(d.capabilities)?d.capabilities.filter(k=>typeof k==='string'&&/^(alarm_|homealarm_state\b)/.test(k)):[];
    for(const cap of new Set([...Object.keys(caps),...listed])){
      const c=caps[cap]||{};
      if(c.getable===false)continue;
      const [base,...suffix]=cap.split('.'),meta=known[base],mode=base==='homealarm_state';
      const custom=d.class==='sensor'&&c.setable===false&&c.getable===true&&customId.test(cap)&&
        ['number','boolean'].includes(c.type)&&!/^button|^onoff|^target_/.test(cap);
      if(!capabilityId.test(cap)&&!custom&&!(mode&&customId.test(cap)))continue;
      const alarm=base.startsWith('alarm_');
      if(!mode&&!alarm){
        if(c.type&&!['number','boolean'].includes(c.type))continue;
        if(c.value!=null&&!Number.isFinite(c.value)&&typeof c.value!=='boolean')continue;
      }
      const unit=text(c.units)||meta?.[1]||'';
      const title=(meta?.[0]||text(c.title)||base.replaceAll('_',' '))+(suffix.length?' · '+suffix.join('.'):'');
      const missing=d.ready===false||d.available===false||c.value==null||
        (alarm&&typeof c.value!=='boolean'&&!Number.isFinite(c.value))||(mode&&!text(c.value));
      const value=missing?'—':mode?(alarmModes.get(c.value)||text(c.value)):typeof c.value==='boolean'?
        (meta?.[c.value?2:3]||text(c.value?c.titleTrue:c.titleFalse)||(c.value?'Ja':'Nei')):
        numberFormat.format(c.value)+(unit?' '+unit:'');
      const item={device:d.id,cap,title,source:text(d.name)||'Sensor',zoneId:d.zone,zone:zones.get(d.zone)?.name||text(d.zoneName),value,missing};
      // The map needs numbers for ranges and colour scales. Keep them out of cleanFloors.
      if(!missing&&Number.isFinite(c.value)){item.reading=c.value;item.unit=unit}
      if(!missing&&mode)item.active=c.value==='triggered';
      else if(!missing&&typeof c.value==='boolean')item.active=c.value;
      result.set(sensorKey(item),item);
    }
  }
  return result;
}
function zoneList(raw){
  const result=new Map();
  for(const [key,zone] of Object.entries(raw||{})){
    const id=zone?.id??key,name=text(zone?.name);
    if(!validId(id)||!name)continue;
    result.set(id,{id,name,parent:zone.parent??zone.parentId});
  }
  // A room name can occur on multiple floors. Only the ID is used for matching.
  for(const zone of result.values()){
    const seen=new Set([zone.id]),path=[zone.name];
    let parent=result.get(zone.parent);
    while(parent&&!seen.has(parent.id)){
      path.unshift(parent.name);seen.add(parent.id);parent=result.get(parent.parent);
    }
    zone.path=path.join(' › ');
    zone.label=path.length>2?path.slice(1).join(' › '):zone.path;
  }
  return result;
}
const priority=['measure_temperature','measure_humidity','measure_co2','alarm_motion','alarm_contact','measure_luminance'];
function rank(s){
  const n=priority.indexOf(s.cap.split('.')[0]);
  return (s.missing?20:0)+(n<0?priority.length:n);
}
function lightFor(d){
  const caps=d.capabilitiesObj||{},power=caps.onoff,dim=caps.dim;
  const type=d.virtualClass||d.class;
  if(type!=='light'||['lock','garagedoor','gate','alarm'].includes(d.class))return;
  const available=d.available!==false&&d.ready!==false;
  const level=available&&dim?.getable!==false&&Number.isFinite(dim?.value)?Math.round(Math.min(1,Math.max(0,dim.value))*100):null;
  const known=available&&power?.getable!==false&&typeof power?.value==='boolean';
  return {id:'d_'+d.id,kind:'switch',name:text(d.name)||'Lys',zoneId:d.zone,available,
    on:known?power.value:level!==null?level>0:null,level,writable:known&&power.setable!==false,
    dim:available&&dim&&dim.setable!==false?(level===null?null:level/100):undefined};
}
export function houseCatalog(raw,zones){
  const names=zoneList(zones),sensors=readings(raw,names),byZone=new Map();
  function group(id){
    if(!byZone.has(id))byZone.set(id,{values:[],lights:[]});
    return byZone.get(id);
  }
  for(const s of sensors.values())if(validId(s.zoneId))group(s.zoneId).values.push(s);
  const seen=new Set();
  for(const d of Object.values(raw||{})){
    if(!validId(d?.id)||!validId(d.zone)||seen.has(d.id))continue;
    const light=lightFor(d);
    if(light){group(d.zone).lights.push(light);seen.add(d.id)}
  }
  for(const {values,lights} of byZone.values()){
    values.sort((a,b)=>rank(a)-rank(b)||byName(a.title,b.title)||byName(a.source,b.source)||byName(sensorKey(a),sensorKey(b)));
    lights.sort((a,b)=>byName(a.name,b.name)||byName(a.id,b.id));
  }
  return {sensors,byZone,heimdall:heimdallMode(raw),heimdallTriggered:heimdallTriggered(raw),
    zones:[...names.values()].sort((a,b)=>byName(a.path,b.path)),noZones:zones===null};
}
export function demoCatalog(lights){
  const zones={home:{name:'Hjem'},living:{name:'Stue',parent:'home'},kitchen:{name:'Kjøkken',parent:'home'},
    bed:{name:'Soverom',parent:'home'},bath:{name:'Bad',parent:'home'},outside:{name:'Ute',parent:'home'}};
  function device(id,name,temp,rh,extra={}){
    return {id,name,zone:id,capabilitiesObj:{measure_temperature:{value:temp},measure_humidity:{value:rh},...extra}};
  }
  const catalog=houseCatalog([
    device('living','Inneklima',21.5,42,{measure_co2:{value:610}}),
    device('kitchen','Multisensor',22.3,46,{measure_power:{value:348}}),
    device('bed','Inneklima',18.6,38,{alarm_contact:{value:false}}),
    device('bath','Multisensor',24,58,{alarm_motion:{value:true}}),
    {id:'smoke',name:'Brannvarsler',zone:'living',capabilitiesObj:{alarm_smoke:{value:false},measure_battery:{value:91}}},
    {id:'leak',name:'Vannsensor',zone:'bath',capabilitiesObj:{alarm_water:{value:false}}}
  ],zones);
  for(const t of lights){
    const zone=catalog.zones.find(z=>z.name===t.room);
    if(!zone)continue;
    if(!catalog.byZone.has(zone.id))catalog.byZone.set(zone.id,{values:[],lights:[]});
    const group=catalog.byZone.get(zone.id);
    if(!group.lights.some(l=>l.id===t.id))group.lights.push({id:t.id,name:t.name,kind:'switch',zoneId:zone.id,
      on:t.on,dim:t.dim,level:t.dim!=null?Math.round(t.dim*100):null,available:true,writable:true});
  }
  return catalog;
}

// Alternate runs of 0/1 in the difference between consecutive scanlines.
// Each length is stored in little-endian groups of 7 bits. Long straight
// lines and whitespace cost very little, even in tall floor plans.
export function encodePlan(w,h,bits){
  let code='',last=0,count=0;
  function emit(n){
    while(n>=128){code+=String.fromCharCode((n&127)|128);n>>>=7}
    code+=String.fromCharCode(n);
  }
  for(let i=0;i<w*h;i++){
    const diff=bits[i]^(bits[i-w]||0);
    if(diff!==last){emit(count);count=0;last=diff}
    count++;
  }
  emit(count);
  return {w,h,ink:btoa(code)};
}
const validName=n=>typeof n==='string'&&n.trim()&&n.length<=40;
const coordinate=v=>Number.isFinite(v)&&v>=0&&v<=1;
function valid(condition){
  if(!condition)throw new Error('Ugyldig plantegning eller rom i Oversikt hus. Sjekk oppsettet.');
}
export function decodePlan(plan,checkOnly=false){
  const {w,h,ink}=plan;
  valid(Number.isInteger(w)&&Number.isInteger(h)&&w>=8&&h>=8&&w<=900&&h<=900&&
    typeof ink==='string'&&ink.length<=24000&&/^[a-zA-Z0-9+/]+={0,2}$/.test(ink));
  let code;
  try{code=atob(ink)}catch{valid(false)}
  const bits=checkOnly?null:new Uint8Array(w*h);
  let pos=0,bit=0,shift=0,length=0;
  for(let i=0;i<code.length;i++){
    const byte=code.charCodeAt(i);
    length|=(byte&127)<<shift;
    if(byte&128){shift+=7;valid(shift<=14);continue}
    const end=pos+length;
    valid(end<=w*h&&(i===0||length>0));
    if(bits&&bit)bits.fill(1,pos,end);
    pos=end;bit^=1;length=0;shift=0;
  }
  valid(pos===w*h&&shift===0);
  if(bits)for(let i=w;i<bits.length;i++)bits[i]^=bits[i-w];
  return bits;
}
export function cleanFloors(floors){
  valid(Array.isArray(floors)&&floors.length<=16);
  return floors.map(f=>{
    valid(validName(f?.name)&&f.plan&&Array.isArray(f.rooms)&&f.rooms.length<=60);
    decodePlan(f.plan,true);
    const {w,h,ink}=f.plan;
    const rooms=f.rooms.map(r=>{
      valid(validName(r?.name)&&coordinate(r.x)&&coordinate(r.y)&&Array.isArray(r.sensors)&&r.sensors.length<=30);
      const sensors=r.sensors.map(s=>{
        valid(validId(s?.device)&&typeof s.cap==='string'&&(capabilityId.test(s.cap)||customId.test(s.cap)));
        return {device:s.device,cap:s.cap};
      });
      valid(new Set(sensors.map(sensorKey)).size===sensors.length);
      const room={name:r.name.trim(),x:r.x,y:r.y,sensors};
      if(r.label!==undefined){
        valid(Array.isArray(r.label)&&r.label.length===2&&r.label.every(coordinate));
        room.label=r.label.slice();
      }
      if(r.area!==undefined){
        valid(!shapeError(r.area));
        room.area=r.area.map(([x,y])=>[x,y]);
      }
      if(r.zoneId!==undefined){
        valid(validId(r.zoneId));
        room.zoneId=r.zoneId;
        if(r.primary!==undefined){
          valid(typeof r.primary==='string'&&/^[a-zA-Z0-9_-]{1,100}:[a-zA-Z][a-zA-Z0-9_.-]{0,119}$/.test(r.primary));
          room.primary=r.primary;
        }
      }
      // Only references and floor coordinates are shared. A saved point
      // never adds a light to a zone or grants control of a device.
      if(r.lamps!==undefined){
        valid(room.zoneId&&Array.isArray(r.lamps));
        const seen=new Set();
        const lamps=r.lamps.map(l=>{
          valid(typeof l?.id==='string'&&/^(?:d_)?[a-zA-Z0-9_-]{1,100}$/.test(l.id)&&!seen.has(l.id));
          seen.add(l.id);
          valid(Array.isArray(l.points)&&l.points.length>0);
          const points=l.points.map(p=>{
            valid(Array.isArray(p)&&p.length===2&&p.every(coordinate));
            return p.slice();
          });
          return {id:l.id,points};
        });
        if(lamps.length)room.lamps=lamps;
      }
      return room;
    });
    return {name:f.name.trim(),plan:{w,h,ink},rooms};
  });
}
export function roomContent(room,catalog){
  if(!room.zoneId)return {lights:[],values:room.sensors.map(s=>catalog.sensors.get(sensorKey(s))||{...s,missing:true,value:'—'})};
  const group=catalog.byZone.get(room.zoneId);
  if(!group)return {values:[],lights:[]};
  const {values,lights}=group;
  const first=room.primary&&values.find(s=>sensorKey(s)===room.primary);
  return {values:first?[first,...values.filter(s=>s!==first)]:values,lights};
}
export function liveHouse(block,catalog){
  return {...block,heimdall:catalog.heimdall,heimdallTriggered:catalog.heimdallTriggered,
    floors:block.floors.map(f=>({...f,rooms:f.rooms.map(r=>({...r,...roomContent(r,catalog)}))}))};
}
