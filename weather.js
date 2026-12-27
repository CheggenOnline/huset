import {icon} from './icons.js';
import {getWeather} from './homey.js?v=22';

const hour=3600000;
const clock=new Intl.DateTimeFormat('nb-NO',{timeZone:'Europe/Oslo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const labels={
  clear:'Klart',clearsky:'Klart',sunny:'Sol',fair:'Lettskyet',mostlysunny:'Lettskyet',partlycloudy:'Delvis skyet',
  clouds:'Skyet',cloudy:'Skyet',mostlycloudy:'Skyet',overcast:'Overskyet',wind:'Vind',windy:'Vind',
  rain:'Regn',rainy:'Regn',drizzle:'Yr',lightrain:'Lett regn',heavyrain:'Kraftig regn',showers:'Regnbyger',
  rainshowers:'Regnbyger',snow:'Snø',snowy:'Snø',lightsnow:'Lett snø',heavysnow:'Kraftig snø',snowshowers:'Snøbyger',
  sleet:'Sludd',fog:'Tåke',mist:'Dis',haze:'Dis',thunderstorm:'Torden',thunder:'Torden',hail:'Hagl'
};
const codes={'01':'Klart','02':'Lettskyet','03':'Delvis skyet','04':'Skyet','09':'Regnbyger','10':'Regn','11':'Torden','13':'Snø','50':'Tåke'};
function condition(x){
  const w=Array.isArray(x.weather)?x.weather[0]:x.weather;
  for(const item of [x.condition,x.state,x.summary,w?.main,w?.description,w?.condition,w?.state,w,x.description,x.icon,w?.icon,x.symbol_code]){
    const value=typeof item==='object'?item?.no||item?.nb||item?.description||item?.name:item;
    if(typeof value!=='string'||value.length>64)continue;
    const key=value.toLowerCase().replace(/[\s_-]/g,'').replace(/(?:night|day|polartwilight)$/,'');
    const label=labels[key]||(/^\d\d[dn]?$/.test(key)?codes[key.slice(0,2)]:null);
    if(typeof label==='string')return label;
    if(Object.values(labels).some(x=>x.toLowerCase()===value.toLowerCase()))return value;
  }
  return '';
}
function temperature(x){
  const t=x.temperature??x.temp??x.main?.temp??x.air_temperature??x.temperatureC??x.temperature_2m??x.weather?.temperature;
  const v=t?.celsius??t?.value??t;
  if(typeof v!=='number'&&!(typeof v==='string'&&/^-?\d+(?:[.,]\d+)?$/.test(v)))return;
  let n=Number(String(v).replace(',','.'));
  const unit=String(t?.unit??x.temperatureUnit??x.units?.temperature??'').toLowerCase();
  if(['f','°f','fahrenheit'].includes(unit))n=(n-32)/1.8;
  if(n>170&&n<360)n-=273.15;
  if(Number.isFinite(n)&&n>=-100&&n<=65)return Math.round(n);
}
function when(value){
  if(value==null||value==='')return NaN;
  if(typeof value==='string'&&!/^\d+$/.test(value))return Date.parse(value);
  const n=Number(value);
  return n>1e12?n:n>1e9?n*1000:NaN;
}
export function forecast(data,now=Date.now(),current=false){
  let rows=data?.forecast?.hourly??data?.hourly?.data??data?.hourly??data?.forecast??data?.hours??data?.list??data?.data?.hourly??data?.data??data;
  if(rows===data&&Array.isArray(data?.weather)&&temperature(data)===undefined)rows=data.weather;
  if(!rows||typeof rows!=='object')return [];
  if(Number.isFinite(temperature(rows)))rows=[rows];
  const points=Object.entries(rows).slice(0,168).map(([key,x],i)=>{
    if(!x||typeof x!=='object')return;
    let at=when(x.timestamp??x.datetime??x.dateTime??x.time??x.dt??x.date??x.startTime??x.start??x.from);
    if(!Number.isFinite(at)&&!Array.isArray(rows)&&key.length>=10)at=when(key);
    if(!Number.isFinite(at))at=Math.floor(now/hour)*hour+i*hour;
    const degrees=temperature(x);
    if(!Number.isFinite(degrees)||at<=now-hour||at>now+48*hour)return;
    return {at,degrees,label:condition(x),current:current&&i===0};
  }).filter(Boolean);
  return [...new Map(points.map(point=>[point.at,point])).values()].sort((a,b)=>a.at-b.at).slice(0,12);
}
const demo=()=>forecast(['partly-cloudy','cloudy','cloudy','snow','snow','snow','cloudy','cloudy','fair','fair','clear','clear']
  .map((state,i)=>({state,temperature:[-2,-2,-3,-3,-3,-2,-2,-1,-1,0,0,-1][i]})));
let state=null;
export function updateWeather(profile,force=false){
  if(document.querySelector('.greeting').hidden){
    state=null;
    document.getElementById('summary').replaceChildren();
    return;
  }
  if(!profile){state={rows:demo(),demo:true};paint();return}
  if(state?.profile===profile&&(state.loading||(!force&&Date.now()<state.next))){paint();return state.promise}
  const task=state={profile,loading:true,rows:[],next:Date.now()+15*60000};
  paint();
  return task.promise=(async()=>{
    try{
      try{task.rows=forecast(await getWeather(profile))}catch(e){if(e.status===403)throw e}
      if(!task.rows.length)task.rows=forecast(await getWeather(profile,false),Date.now(),true);
    }catch(e){task.denied=e.status===403}
    if(!task.rows.length&&!task.denied)task.next=Date.now()+90000;
    task.loading=false;
    if(state===task)paint();
  })();
}
function symbol(row){
  const svg=paths=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true">'+paths+'</svg>';
  const cloud='<path d="M6 15a4.5 4.5 0 0 1-.85-8.92A6.5 6.5 0 0 1 17.7 7a4 4 0 1 1 .3 8H6Z"/>';
  const label=row?.label||'';
  if(/snø|sludd|hagl/i.test(label))return svg('<path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4-1-1-4M17 18l-1-4 4-1M4 13l4 1-1 4M17 6l-1 4 4 1"/>');
  if(/regn|yr/i.test(label))return svg(cloud+'<path d="M8 18l-1 2m6-2-2 4m7-4-1 2"/>');
  if(label==='Torden')return svg(cloud+'<path d="m13 13-3 5h4l-3 4"/>');
  if(label==='Tåke'||label==='Dis')return svg('<path d="M3 6h18M1 10h16M6 14h17M3 18h16"/>');
  const clear=['Sol','Klart'].includes(row?.label);
  const h=row?Number(clock.format(row.at).slice(0,2)):12;
  return icon(clear?(h<7||h>19?'moon':'sun'):'cloud',20);
}
const time=row=>row.current?'Nå':'Kl. '+clock.format(row.at);
const reading=row=>row.degrees+' °C';
function paint(){
  const el=document.getElementById('summary');
  const row=state.rows[0],later=state.rows[3]||state.rows[1];
  const text=state.loading?'Henter værvarsel …':state.denied?'Værvarsel · Mangler tilgang':'Værvarsel utilgjengelig';
  const content=row?'<span>'+symbol(row)+[row.label||time(row),reading(row)].join(' ')+'</span>'+
    (later?'<b></b><span>'+time(later)+' · '+reading(later)+'</span>':''):
    '<span>'+symbol() + text+'</span>';
  el.innerHTML='<button type="button" data-do="forecast" aria-haspopup="dialog" '+(state.loading?'disabled':'')+'>'+content+'</button>';
}
export function weatherDetails(){
  if(state.denied)return '<p>Homey krever lesetilgang til plassering for å vise værvarselet.</p>'+
    '<p>Gi API-nøkkelen på denne telefonen lesetilgang til plassering (homey.geolocation.readonly) i Homey. Hvis du lager en ny nøkkel, velg Innstillinger → Homey Pro → Endre tilkobling.</p>';
  if(!state.rows.length)return '<p>Fikk ikke hentet værvarselet fra Homey. Lukk vinduet og trekk ned øverst på dashboardet for å prøve igjen.</p>';
  return '<p class="hint">'+(state.demo?'Eksempelvarsel i demoen':'Fra Homey · Lokal tid i Norge')+'</p>'+
    '<div class="menugroup forecastHours">'+state.rows.map(row=>'<div class="inforow">'+symbol(row)+'<span>'+time(row)+'</span><span>'+row.label+'</span><strong>'+reading(row)+'</strong></div>').join('')+'</div>';
}
