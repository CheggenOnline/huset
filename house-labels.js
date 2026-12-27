// These summaries are transient. Homey's saved markers only contain positions,
// names and zone/sensor references. The room popup keeps every reading.
const fmt=new Intl.NumberFormat('nb-NO',{maximumFractionDigits:1});
const alerts={alarm_smoke:'Røyk',alarm_water:'Vann registrert',alarm_contact:'Åpen kontakt',alarm_battery:'Lavt batteri'};
export function lightsFor(rooms,offline){
  const lamps=new Map();
  for(const room of rooms)for(const l of room.lights||[])lamps.set(l.id,l);
  let on=0,unknown=0;
  for(const l of lamps.values()){
    if(offline||l.available===false||typeof l.on!=='boolean')unknown++;
    else if(l.on)on++;
  }
  const total=lamps.size;
  const count=!total?'–':unknown===total?'?':on+(unknown?'+':'');
  const text=offline?'Frakoblet':!total?'Ingen lys':unknown===total?'Ukjent lysstatus':
    on+' lys på'+(unknown?' · '+unknown+' ukjent':'');
  return {on,total,unknown,count,text};
}
export function roomStats(room,offline){
  const readings=offline?[]:room.values||[];
  const measure=cap=>readings.find(s=>s.cap.split('.')[0]===cap&&!s.missing&&Number.isFinite(s.reading));
  const sensor=measure('measure_temperature'),rh=measure('measure_humidity');
  const temp=sensor?.reading,humidity=rh?.reading;
  const active=Object.keys(alerts).find(key=>readings.some(s=>s.cap.split('.')[0]===key&&s.active&&!s.missing));
  const unit=sensor?.unit?.includes('F')?'°F':'°';
  return {name:room.name,lights:lightsFor([room],offline),temp,humidity,unit,
    degrees:temp==null?'–':fmt.format(temp)+unit,percent:humidity==null?'–':Math.round(humidity)+' %',
    alert:active?alerts[active]:''};
}
export function rangeOf(stats,kind){
  const values=stats.filter(s=>Number.isFinite(s[kind]));
  if(!values.length)return '–';
  const unit=kind==='temp'?values[0].unit:' %';
  if(kind==='temp'&&values.some(s=>s.unit!==unit))return '–';
  const numbers=values.map(s=>s[kind]);
  const min=Math.min(...numbers),max=Math.max(...numbers);
  return (min===max?fmt.format(min):fmt.format(min)+'–'+fmt.format(max))+unit;
}
// Draw higher floors first in the overview. Never rearrange the stored array:
// links, gestures and room details use the original indices throughout.
function level(name,index){
  const n=name.trim().toLowerCase();
  if(/kjeller|basement/.test(n))return -2;
  if(/underetasj|sokkel|^u\.?\s*et/.test(n))return -1;
  if(/loft|toppetasje/.test(n))return 100;
  if(/inngangsplan|bakkeplan|grunnplan/.test(n))return 1;
  if(/stueplan/.test(n))return 2;
  const match=n.match(/^(?:etasje\s*)?(-?\d+)(?:\.|\s|$)/);
  return match?Number(match[1]):index+1;
}
// Navigation keeps the user's order and the original room indices. A
// basement added later belongs just before the first floor in the pager.
export function floorOrder(floors){
  const indices=floors.map((_,i)=>i);
  const basements=indices.filter(i=>level(floors[i].name,NaN)===-2);
  if(!basements.length)return indices;
  const rest=indices.filter(i=>!basements.includes(i));
  const first=rest.findIndex(i=>level(floors[i].name,NaN)===1);
  rest.splice(Math.max(0,first),0,...basements);
  return rest;
}
export function sortedFloors(floors){
  return floors.map((f,i)=>i).sort((a,b)=>level(floors[b].name,b)-level(floors[a].name,a));
}

// Keep text centred over its marker if possible. Try small displacements
// before shortening it. Every displaced 3D label keeps its own anchor dot.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function placeLabels(points,width,height,top,bottom,space,occupied=[]){
  const result=[];
  const intersects=(a,b)=>a.l<b.l+b.w+2&&a.l+a.w+2>b.l&&a.t<b.t+b.h+2&&a.t+a.h+2>b.t;
  // Reserve user positions first so automatic labels yield to them. On a
  // smaller screen the ordinary collision rules still keep controls apart.
  const ordered=points.some(p=>p.fixed)?[...points].sort((a,b)=>(b.fixed||0)-(a.fixed||0)):points;
  for(const p of ordered){
    const {x,y,w,h}=p;
    if(x<0||y<0||x>width||y>height)continue;
    let best=null,cost=Infinity;
    const minY=Math.max(2,Math.min(top,y-h/2)),maxY=Math.min(height-2,Math.max(bottom,y+h/2));
    const candidates=space?[w,Math.min(w,66),Math.min(w,50)]:[w,Math.min(w,69),Math.min(w,56)];
    for(const size of new Set(candidates)){
      const offsets=[[0,0]];
      for(const gap of [1,2,3]){
        const a=gap*(h*.52+2),b=gap*(size*.43+2);
        offsets.push([0,-a],[0,a],[-b,0],[b,0],[b,a],[b,-a],[-b,a],[-b,-a]);
      }
      for(const [dx,dy] of offsets){
        const l=clamp(x-size/2+dx,2,width-size-2);
        const t=clamp(y-h/2+dy,Math.min(minY,height-2-h),Math.max(2,maxY-h));
        const rect={l,t,w:size,h};
        const distance=Math.hypot(l+size/2-x,t+h/2-y);
        let score=distance+(w-size)*(space ? 1.1 : .75);
        if(score>=cost)continue;
        if(!space&&!p.fixed&&p.owns){
          if(!p.owns(l+size/2,t+h/2))score+=60;
          for(const [px,py] of [[l+4,t+5],[l+size-4,t+5],[l+4,t+h-5],[l+size-4,t+h-5]]){
            if(!p.owns(px,py))score+=7;
          }
        }
        if(score>=cost||occupied.some(o=>intersects(rect,o)))continue;
        best=rect;cost=score;
        if(!score)break;
      }
      if(cost<4)break;
    }
    if(best)occupied.push(best);
    result.push({...p,box:best});
  }
  return result;
}
