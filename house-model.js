// Only the simplified plan, marker positions and sensor references are shared.
// Live values are always looked up on the receiving phone.
const deviceId=/^[a-zA-Z0-9_-]{1,100}$/;
const capabilityId=/^(?:measure_|meter_|alarm_)[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,109}$/;
const known={
  measure_temperature:['Temperatur','°C'], measure_humidity:['Luftfuktighet','%'],
  measure_co2:['CO₂','ppm'], measure_pm25:['PM2,5','µg/m³'], measure_pressure:['Lufttrykk','hPa'],
  measure_luminance:['Lysstyrke','lx'], measure_power:['Effekt','W'], meter_power:['Energi','kWh'],
  measure_battery:['Batteri','%'], measure_noise:['Lydnivå','dB'],
  alarm_motion:['Bevegelse','','Bevegelse','Ingen bevegelse'], alarm_presence:['Tilstedeværelse','','Tilstede','Tomt'],
  alarm_contact:['Kontakt','','Åpen','Lukket'], alarm_water:['Vann','','Vann registrert','Tørt'],
  alarm_smoke:['Røyk','','Røyk registrert','Ingen røyk'], alarm_battery:['Lavt batteri','','Lavt','OK']
};
const numberFormat=new Intl.NumberFormat('nb-NO',{maximumFractionDigits:2});
const text=v=>String((typeof v==='string'?v:v?.no||v?.nb||v?.en)||'').trim().slice(0,65);
export const sensorKey=s=>s.device+':'+s.cap;
export function readings(raw,zones){
  const result=new Map();
  for(const d of Object.values(raw||{})){
    if(typeof d?.id!=='string'||!deviceId.test(d.id))continue;
    for(const [cap,c] of Object.entries(d.capabilitiesObj||{})){
      if(!capabilityId.test(cap)||!c||c.getable===false)continue;
      if(c.type&&!['number','boolean'].includes(c.type))continue;
      if(c.value!=null&&!Number.isFinite(c.value)&&typeof c.value!=='boolean')continue;
      const [base,...suffix]=cap.split('.'),meta=known[base];
      const unit=text(c.units)||meta?.[1]||'';
      const title=(meta?.[0]||text(c.title)||base.replaceAll('_',' '))+(suffix.length?' · '+suffix.join('.'):'');
      const missing=d.ready===false||d.available===false||c.value==null;
      const value=missing?'—':typeof c.value==='boolean'?
        (text(c.value?c.titleTrue:c.titleFalse)||meta?.[c.value?2:3]||(c.value?'Ja':'Nei')):
        numberFormat.format(c.value)+(unit?' '+unit:'');
      const item={device:d.id,cap,title,source:text(d.name)||'Sensor',zone:text(zones?.[d.zone]?.name||d.zoneName),value,missing};
      result.set(sensorKey(item),item);
    }
  }
  return result;
}
export function demoReadings(){
  function device(id,name,zoneName,temp,rh,extra={}){
    return {id,name,zoneName,capabilitiesObj:{measure_temperature:{value:temp},measure_humidity:{value:rh},...extra}};
  }
  return readings([
    device('living','Inneklima','Stue',21.5,42,{measure_co2:{value:610}}),
    device('kitchen','Multisensor','Kjøkken',22.3,46,{measure_power:{value:348}}),
    device('bed','Inneklima','Soverom',18.6,38,{alarm_contact:{value:false}}),
    device('bath','Multisensor','Bad',24,58,{alarm_motion:{value:true}})
  ]);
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
        valid(typeof s?.device==='string'&&deviceId.test(s.device)&&typeof s.cap==='string'&&capabilityId.test(s.cap));
        return {device:s.device,cap:s.cap};
      });
      valid(new Set(sensors.map(sensorKey)).size===sensors.length);
      return {name:r.name.trim(),x:r.x,y:r.y,sensors};
    });
    return {name:f.name.trim(),plan:{w,h,ink},rooms};
  });
}
export function liveHouse(block,available){
  const live={};
  for(const f of block.floors)for(const r of f.rooms)for(const sensor of r.sensors){
    const k=sensorKey(sensor);
    if(available.has(k))live[k]=available.get(k);
  }
  return {...block,live};
}
