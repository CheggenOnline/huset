import {icon} from './icons.js';

// Only values already matched to the floor plan are shown. In particular,
// a Homey alarm clock or an armed system is not a triggered device alarm.
const categories={all:'Alle',values:'Målinger',fire:'Brannvarslere',alarms:'Alarmer'};
const fire=new Set(['alarm_smoke','alarm_fire','alarm_heat']);
const events=new Set(['alarm_motion','alarm_presence','alarm_contact','alarm_vibration','alarm_occupancy']);
const urgent=new Set(['alarm_generic','alarm_water','alarm_leak','alarm_co','alarm_co2','alarm_gas','alarm_intrusion','alarm_burglar','alarm_tamper','homealarm_state']);
const symbols={alarm_smoke:'smoke',alarm_fire:'smoke',alarm_heat:'heat',alarm_water:'water',alarm_leak:'water',
  alarm_battery:'battery',measure_battery:'battery',measure_humidity:'water',measure_temperature:'thermo',
  measure_luminance:'sun',measure_power:'bolt',meter_power:'bolt',alarm_contact:'contact',alarm_motion:'motion',alarm_presence:'motion'};
const shortAlerts={alarm_smoke:'Røyk',alarm_fire:'Brann',alarm_heat:'Varme',alarm_water:'Vann',alarm_co:'CO',alarm_gas:'Gass',
  alarm_battery:'Lavt batt.',alarm_tamper:'Sabotasje',alarm_motion:'Bevegelse',alarm_contact:'Åpen'};
const names=new Intl.Collator('nb',{sensitivity:'base',numeric:true}).compare;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shapes={
  smoke:'<ellipse cx="12" cy="7" rx="9" ry="3"/><path d="M3 7v4c1 4 17 4 18 0V7M8 11v2m4-2v2m4-2v2M8 17q2 2 0 4m7-4q2 2 0 4"/>',
  water:'<path d="M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13ZM9 15q0 2 2 3"/>',
  battery:'<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2M6 10v4"/>',
  contact:'<rect x="4" y="3" width="9" height="18" rx="2"/><rect x="16" y="5" width="4" height="12" rx="1"/>',
  motion:'<circle cx="14" cy="4" r="2"/><path d="m5 12 3-4 4 1 4 4h4M3 20l5-2 4-9m-2 5 5 2 2 5"/>'
};
function glyph(key,size){
  if(!shapes[key])return icon(key,size);
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+shapes[key]+'</svg>';
}
function reading(s,offline){
  const base=s.cap.split('.')[0],detector=fire.has(base),event=events.has(base);
  const alarm=detector||base==='homealarm_state'||base.startsWith('alarm_')&&!event;
  const missing=offline||s.missing,active=!missing&&s.active===true;
  const category=detector?'fire':base==='alarm_battery'&&!active?'battery':alarm?'alarms':'values';
  const danger=active&&(detector||urgent.has(base));
  const tone=missing?'unknown':danger?'danger':active&&alarm?'warning':active?'event':'normal';
  const rank=danger?(detector?0:1):active&&alarm?2:missing&&alarm&&category!=='battery'?3:active?4:missing?10:
    base==='measure_temperature'?5:detector||base==='homealarm_state'?6:base.includes('battery')?9:alarm?8:7;
  const title=s.title||(detector?'Brannvarsler':alarm?'Alarm':'Måling');
  const value=offline?'Frakoblet':s.missing?'Utilgjengelig':s.value;
  const short=missing?'Ukjent':active?(shortAlerts[base]||(danger?'Alarm':value)):value.replace(/ °C$/,'°');
  return {category,rank,tone,title,value,short,symbol:symbols[base]||(alarm?'shield':'signal')};
}
const byRank=(a,b)=>a.rank-b.rank;
const byDevice=(a,b)=>byRank(a.primary,b.primary)||names(a.name,b.name)||names(a.room,b.room);

export function sensorLevels(floors,offline){
  return floors.map((f,floor)=>f.rooms.map((r,index)=>{
    const devices=new Map();
    for(const s of r.values||[]){
      if(!devices.has(s.device))devices.set(s.device,{key:index+':'+s.device,name:s.source||'Sensor',room:r.name,index,floor,rows:[]});
      devices.get(s.device).rows.push(reading(s,offline));
    }
    return [...devices.values()].map(d=>{
      d.rows.sort(byRank);
      return {...d,primary:d.rows[0]};
    });
  }));
}
export function activeAlarms(levels){
  return levels.flat(2).filter(d=>d.primary.tone==='danger').sort(byDevice);
}
export function sensorRooms(level,filter){
  return level.map(devices=>{
    const groups=[];
    for(const d of devices){
      const match=filter==='all'?d.primary:d.rows.find(s=>s.category===filter||filter==='alarms'&&s.category==='fire');
      if(!match)continue;
      // Keep battery warnings and active alarms visible on a matched detector.
      const primary=filter==='fire'&&d.primary.rank<3?d.primary:match;
      groups.push({...d,primary});
    }
    groups.sort(byDevice);
    const primary=groups[0]?.primary;
    return {groups,primary,sensor:primary?.tone};
  });
}
export function sensorPin(item,i){
  const signal=item.signals[i],s=signal.primary;
  if(!s)return '';
  const name=esc(item.rooms[i].name);
  return '<button type="button" class="zonePin sensorPin'+(item.showNames?'':' valuesOnly')+'" data-tone="'+s.tone+
    '" data-room-index="'+i+'" aria-pressed="'+(item.selected===i)+'" aria-label="'+name+', '+esc(s.title+', '+s.value)+
    '" title="'+name+'">'+(item.showNames?'<span class="pinName">'+name+'</span>':'')+
    '<span class="pinFacts">'+glyph(s.symbol,14)+'<span>'+esc(s.short)+'</span></span></button>';
}
export function sensorToolbar(state,alerts,floors,offline){
  const buttons=Object.entries(categories).map(([id,text])=>
    '<button type="button" data-sensor-filter="'+id+'" aria-pressed="'+(state.sensorFilter===id)+'">'+text+'</button>').join('');
  const notices=offline?'<div class="sensorOffline">'+icon('wifi',16)+'Frakoblet · Status ukjent</div>':
    alerts.map((d,i)=>'<button type="button" class="sensorAlarm" data-sensor-jump="'+i+'">'+icon('warn',21)+
      '<span><strong>'+esc(d.primary.value)+' · '+esc(d.room)+'</strong><small>'+esc(floors[d.floor].name)+' · '+esc(d.name)+'</small></span>'+icon('next',16)+'</button>').join('');
  return '<div class="sensorFilters" role="group" aria-label="Velg sensortype">'+buttons+'</div>'+notices;
}
function sensorRow(d,open){
  const s=d.primary;
  const details=open?'<dl>'+d.rows.map(row=>'<div data-tone="'+row.tone+'"><dt>'+esc(row.title)+'</dt><dd>'+esc(row.value)+'</dd></div>').join('')+'</dl>':'';
  return '<div class="sensorDevice"><button type="button" data-sensor-device="'+esc(d.key)+'" data-tone="'+s.tone+'" aria-expanded="'+open+'">'+
    '<span class="sensorSymbol">'+glyph(s.symbol,20)+'</span><span><strong>'+esc(d.name)+'</strong><small>'+esc(d.room)+'</small></span>'+
    '<span class="sensorReading">'+esc(s.value)+'</span>'+icon(open?'up':'down',15)+'</button>'+details+'</div>';
}
export function sensorList(item,state){
  const room=state.sensorRoom;
  const all=(room<0?item.signals:[item.signals[room]]).flatMap(s=>s.groups).sort(byDevice);
  if(!all.length){
    const what={all:'sensorer',values:'målinger',fire:'brannvarslere',alarms:'alarmer'};
    return '<p class="houseEmpty">Ingen '+what[state.sensorFilter]+' i rommene i denne etasjen.</p>';
  }
  const heading=room<0?'Alle rom':esc(item.rooms[room].name);
  const count=all.length+' '+(all.length===1?'enhet':'enheter');
  const limit=Math.max(4,all.filter(d=>d.primary.tone==='danger').length);
  const visible=state.sensorMore?all:all.slice(0,limit);
  return '<div class="sensorList"><div class="sensorHeading"><strong>'+heading+'</strong><span>'+count+'</span>'+
    (room<0?'':'<button type="button" data-sensor-clear>Alle rom '+icon('close',14)+'</button>')+'</div>'+
    visible.map(d=>sensorRow(d,d.key===state.sensorOpen)).join('')+
    (all.length<=limit?'':'<button type="button" data-sensor-more aria-expanded="'+state.sensorMore+'">'+
      (state.sensorMore?'Vis færre':'Vis alle '+all.length)+icon(state.sensorMore?'up':'down',15)+'</button>')+'</div>';
}
