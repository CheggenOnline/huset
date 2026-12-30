// Read the surveillance mode for the whole house, independently of which
// zones are on a plan. An alarm-off button and a siren are not mode switches.
function isHeimdall(d){
  const ids=[d.driverId,d.driverUri,d.ownerUri,d.appId].filter(id=>typeof id==='string');
  if(ids.some(id=>/(?:^|:)com\.uc\.heimdall(?::|$)/i.test(id)))return true;
  if(ids.some(id=>id.startsWith('homey:app:'))||d.appId)return false;
  return Object.hasOwn(d.capabilitiesObj||{},'alarm_heimdall')||
    d.driverId==='surveillanceModeSwitch'||/\bheimdall?\b/i.test(d.name);
}

export function heimdallMode(raw){
  let mode=null;
  for(const d of Object.values(raw||{})){
    if(!d||!isHeimdall(d))continue;
    const state=d.capabilitiesObj?.homealarm_state;
    if(!state&&!d.capabilities?.includes?.('homealarm_state'))continue;
    const value=d.available===false||d.ready===false||state?.getable===false?null:state?.value;
    if(value==='armed')return value;
    if(value==='partially_armed')mode=value;
    else if(value==='disarmed')mode??=value;
    else if(mode!=='partially_armed')mode='unknown';
  }
  return mode;
}

// The surveillance mode and the alarm are independent. A countdown, a
// motion event, or an alarm from a different app must not turn the icon red.
export function heimdallTriggered(raw){
  return Object.values(raw||{}).some(d=>{
    if(!d||d.ready===false||d.available===false||!isHeimdall(d))return false;
    const caps=d.capabilitiesObj||{},state=caps.homealarm_state;
    const alarm=caps.alarm_heimdall??(state?caps.alarm_generic:null);
    return (alarm?.getable!==false&&alarm?.value===true)||
      (state?.getable!==false&&state?.value==='triggered');
  });
}

const activityTypes=new Set(['alarm_motion','alarm_presence','alarm_occupancy','alarm_human_presence',
  'alarm_person','motion','presence','occupancy','measure_presence','measure_occupancy']);
const fireTypes=new Map([['alarm_smoke','Røyk'],['alarm_fire','Brannalarm'],['alarm_heat','Varmealarm']]);
export function roomSignals(readings){
  let activity=false,fire='',water=false,battery=false;
  for(const s of readings){
    if(s.missing)continue;
    const base=s.cap.split('.')[0];
    if(s.active===true){
      if(activityTypes.has(base))activity=true;
      if(fireTypes.has(base))fire=fireTypes.get(base);
      if(base==='alarm_water')water=true;
      if(base==='alarm_battery')battery=true;
    }else if((base==='measure_people'||base==='measure_person_count'||base==='measure_occupancy')&&s.reading>0){
      activity=true;
    }
  }
  return {activity,fire,alert:fire||(water?'Vann registrert':battery?'Lavt batteri':'')};
}
