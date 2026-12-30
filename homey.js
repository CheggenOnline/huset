import {discover,isSonos,playSelection,prepareGroup} from './sonos.js?v=19';
import {averageVolume,volumePlan} from './volume.js?v=19';

import {cleanFloors,houseCatalog,liveHouse} from './house-model.js?v=25';

// Only the panel definition is shared. Live values and keys are never written to the variable.
export const variableName = 'Huset_Dashboard_v1';
export const symbolNames = {pendant:'Taklys',bulb:'Lyspære',floor:'Gulvlampe',table:'Bordlampe',outdoor:'Utelys',power:'Bryter',plug:'Kontakt',tv:'TV',fan:'Vifte',coffee:'Kaffe',speaker:'Høyttaler',heat:'Varme',thermo:'Temperatur',sunrise:'Morgen',home:'Hjem',away:'Borte',movie:'Film',moon:'Natt',sun:'Dag',play:'Start'};
export const lamp = tile => ['pendant','bulb','floor','table','outdoor'].includes(tile.icon) && tile.kind==='switch';
export const shortcut = tile => ['flow','advancedflow'].includes(tile.kind);
export const sectionIds=['flows','moods','music','devices'];
export const moodTones={gold:'Gull',sunset:'Oransje',rose:'Rosa',violet:'Lilla',blue:'Blå',mint:'Grønn',ice:'Hvit',night:'Natt'};
export function sectionOrder(input){
  const sections=Array.isArray(input)?input.filter(id=>sectionIds.includes(id)):[];
  return [...new Set([...sections,...sectionIds])];
}
export function appearance(input){
  return {compact:input?.compact===true,headings:input?.headings!==false,welcome:input?.welcome!==false,
    mapRoomNames:input?.mapRoomNames!==false};
}
export const scenes = ['sunrise','home','away','movie','moon','sun','play','bulb','coffee','speaker','tv','power'];
export const deviceIcons = Object.keys(symbolNames).slice(0,13);
const variablePath = 'logic/variable';
const validId = /^[a-zA-Z0-9_-]{1,100}$/;
const apiHost = /^[a-f0-9]{24}\.(connect\.athom\.com|homey\.[a-z0-9-]{1,48}\.homeypro\.net)$/;
const localHost = /^(\d{1,3}(?:-\d{1,3}){3})\.homey\.homeylocal\.com$/;
export function check(condition, message='Sjekk feltene og prøv igjen.') {
  if (!condition) throw new Error(message);
}
function localAddress(ip) {
  const [a,b,c,d]=ip.split(/[.-]/).map(Number);
  check([a,b,c,d].every(x=>Number.isInteger(x)&&x>=0&&x<=255) &&
    (a===10||(a===192&&b===168)||(a===172&&b>=16&&b<=31)), 'Oppgi en privat IPv4-adresse på hjemmenettet.');
  return [a,b,c,d].join('-')+'.homey.homeylocal.com';
}
export function address(raw) {
  const value=String(raw).trim().toLowerCase().replace(/^https:\/\//,'').replace(/\/$/,'');
  if (/^[a-f0-9]{24}$/.test(value)) return value+'.connect.athom.com';
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value)) return localAddress(value);
  const local=localHost.exec(value);
  if(local)return localAddress(local[1]);
  check(apiHost.test(value),'Bruk Homey-ID med 24 tegn, en ekstern Homey-adresse eller lokal IP.');
  return value;
}
export function credentials(host, token, owner, nickname='') {
  const key=String(token).trim().replace(/^Bearer\s+/i,'');
  check(/^[\x21-\x7e]{20,2048}$/.test(key),'Kopier hele API-nøkkelen fra Homey.');
  return {host:address(host),token:key,owner:owner===true,nickname:String(nickname).trim().slice(0,18)};
}
async function request(c,path,method='GET',body,image=false,group=false){
  const host=address(c.host);
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),12000);
  const write=method!=='GET';
  const id=apiHost.test(host)?host.split('.')[0]:null;
  try{
    let res;
    try{
      res=await fetch('https://'+host+(image?'/api/image/':'/api/manager/')+path,{
        method,credentials:'omit',cache:'no-store',mode:'cors',redirect:'error',referrerPolicy:'no-referrer',
        signal:abort.signal,headers:{...(id?{'X-Homey-ID':id}:{}),Authorization:'Bearer '+c.token,Accept:image?'image/*':'application/json',...(write?{'Content-Type':'application/json'}:{})},
        ...(write?{body:JSON.stringify(body??{})}:{})
      });
    }catch{
      throw new Error(write?'Mangler bekreftelse fra Homey. Kontroller status før du prøver igjen.':
        'Fikk ikke kontakt med Homey. Sjekk nettet og ID-en. Prøv den regionale Homey-adressen eller lokal IP på hjemmenettet.');
    }
    const received=res.headers.get('x-homey-id');
    check(!id||!received||received===id,'Homey-ID stemmer ikke med svaret.');
    if(res.status===401)throw new Error('Homey avviste nøkkelen. Sjekk at den hører til denne Homey-en og fortsatt er aktiv.');
    if(!res.ok&&path.startsWith('flow/flowcardaction')){
      if(group&&res.status===403)throw new Error(write?'Gruppering krever «Flows» (homey.flow) på denne telefonen.':'Sjekk «Vis Flows» på denne telefonen.');
      if(group&&[400,404].includes(res.status)){
        const phase=write?'Homey avviste grupperingen':path.endsWith('/flowcardaction')?
          'Kunne ikke hente handlingskortene fra Homey':'Homey kunne ikke hente spillerlisten';
        throw Object.assign(new Error(phase+' ('+res.status+').'),{status:res.status});
      }
      if(res.status===403)throw new Error(write?
        'Homey avviste avspillingen (403). Direkte avspilling krever «Flows» (homey.flow) på denne telefonen. Du kan fortsatt bruke lagrede Flows med «Start Flows».':
        'Homey avviste lesing (403). Sjekk «Vis Flows» på denne telefonen.');
      if([400,404].includes(res.status))throw Object.assign(new Error('Homey fant ikke et gyldig Sonos-valg ('+res.status+'). Oppdater listen og prøv igjen.'),{status:res.status});
    }
    if(res.status===403){
      if(path.startsWith('weather/'))throw Object.assign(new Error('Værvarselet trenger lesetilgang til plasseringen i Homey.'),{status:403});
      if(path.startsWith('moods/'))throw new Error(write?'Homey avviste valget. Sjekk «Still inn Moods» for denne telefonen.':'Kunne ikke hente Moods. Sjekk «Vis Moods» i Homey.');
      if(path.startsWith('logic/')&&write)throw new Error('Nøkkelen mangler skrivetilgang. Velg hovedvalget «Variabler» i Homey. «Vis variabler» gir kun lesetilgang.');
      const scope=path.startsWith('logic/')?'lese variabler':path.startsWith('flow/')?(write?'starte Flows':'lese Flows'):write?'styre enheter':'lese enheter';
      throw new Error('API-nøkkelen mangler tilgang til å '+scope+'.');
    }
    if(res.status===413&&path.startsWith('logic/'))throw new Error('Homey avviste størrelsen på oppsettet. Prøv et utsnitt med mindre detaljer.');
    if(res.status===429)throw new Error('Homey er opptatt. Vent litt før du prøver igjen.');
    if(res.status===404&&path.startsWith('moods/'))throw new Error(write?'Fant ikke denne stemningen i Homey. Velg Moods på nytt i Rediger oppsett.':'Denne Homey-en har ikke Moods tilgjengelig.');
    if(res.status===404&&path.startsWith('flow/')&&write)throw new Error('Fant ikke denne Flowen. Kontroller musikkoppsettet eller snarveien.');
    if(res.status===404)throw new Error('Fant ikke Homey, oppsettet eller enheten. Sjekk adressen og innstillingene.');
    if(!res.ok)throw new Error('Homey svarte med feil '+res.status+'. Sjekk rettighetene og tilkoblingen.');
    if(write)return;
    if(image){
      const max=5*1024*1024;
      check(/^image\/(?:jpe?g|webp|png|gif|avif)(?:;|$)/i.test(res.headers.get('content-type')||'')&&Number(res.headers.get('content-length')||0)<=max);
      const blob=await res.blob();
      check(blob.size>0&&blob.size<=max);
      return blob;
    }
    let result;
    try{result=await res.json()}catch{throw new Error('Kunne ikke lese svaret fra Homey.')}
    check(result&&typeof result==='object'&&!result.error,'Homey ga et uventet svar.');
    return result;
  }finally{clearTimeout(timer)}
}
function itemList(values) {
  return Object.values(values||{}).filter(x=>x&&typeof x.id==='string'&&validId.test(x.id));
}
function guessDevice(name,type){
  const n=name.toLowerCase();
  if(type==='light'||/lys|lampe|light/.test(n)){
    if(n.includes('gulv'))return 'floor';
    if(/bordlampe|natt/.test(n))return 'table';
    if(/tak|pendel|spise/.test(n))return 'pendant';
    if(/ute|hage/.test(n))return 'outdoor';
    return 'bulb';
  }
  if(type==='tv'||type==='settopbox'||/\btv\b/.test(n))return 'tv';
  if(type==='speaker')return 'speaker';
  if(type==='fan'||n.includes('vifte'))return 'fan';
  if(n.includes('kaffe'))return 'coffee';
  if(/varme|ovn/.test(n))return 'heat';
  if(type==='socket')return 'plug';
  return 'power';
}
// A button is an action, not an on/off state. Only accept an unambiguous,
// writable button capability from the live Homey device.
const pressId=/^(?:button(?:\.[a-zA-Z0-9_-]{1,80}|_?\d{1,3})?|virtual_?button)$/;
function pressCapability(o,caps){
  const candidates=[...new Set([...Object.keys(o),...caps])].filter(k=>
    typeof k==='string'&&pressId.test(k)&&o[k]?.setable!==false&&(!o[k]?.type||o[k].type==='boolean'));
  if(candidates.includes('button'))return 'button';
  if(candidates.length===1)return candidates[0];
  if(o.onoff?.getable===false&&o.onoff.setable===true)return 'onoff';
}
export function devices(raw,zones){
  const result=[];
  for(const d of itemList(raw)){
    if(['lock','alarm','garagedoor','gate'].includes(d.class))continue;
    const o=d.capabilitiesObj||{},caps=Array.isArray(d.capabilities)?d.capabilities:[];
    const has=k=>!!o[k]||caps.includes(k);
    const toggle=has('onoff')&&o.onoff?.setable!==false&&o.onoff?.getable!==false;
    const media=has('speaker_playing')||has('speaker_track')||has('now_playing_app');
    const press=!toggle&&!media&&pressCapability(o,caps);
    if(!toggle&&!press&&!media&&!has('measure_temperature'))continue;
    const name=String(d.name||'Enhet').slice(0,60);
    const room=String(zones?.[d.zone]?.name||d.zoneName||'Hjem').slice(0,36);
    const tile={id:'d_'+d.id,kind:toggle?'switch':press?'button':'sensor',name,room,icon:toggle||press?guessDevice(name,d.virtualClass||d.class):'thermo',available:d.available!==false&&d.ready!==false};
    if(press)tile.pressCap=press;
    if(media){
      tile.media=playingDevice(d);
      if(!toggle)tile.icon=['tv','settopbox'].includes(d.class)?'tv':'speaker';
    }
    if(tile.available){
      for(const [cap,key] of [['measure_humidity','humidity'],['measure_battery','battery'],['measure_power','watts']]){
        if(o[cap]?.getable!==false&&Number.isFinite(o[cap]?.value))tile[key]=o[cap].value;
      }
    }
    if(toggle){
      tile.on=typeof o.onoff?.value==='boolean'?o.onoff.value:null;
      if(has('dim')&&o.dim?.setable!==false)tile.dim=Number.isFinite(o.dim?.value)?Math.min(1,Math.max(0,o.dim.value)):null;
    }
    if(Number.isFinite(o.measure_temperature?.value))tile.temp=o.measure_temperature.value;
    result.push(tile);
  }
  return result;
}
function guessScene(name){
  const n=name.toLowerCase();
  return /natt|sov|night/.test(n)?'moon':/film|movie|kino/.test(n)?'movie':/morgen|morning/.test(n)?'sunrise':/borte|dra|away/.test(n)?'away':/hjem|home/.test(n)?'home':'play';
}
function flowItems(data,advanced=false){
  return itemList(data).filter(x=>x.enabled!==false&&x.triggerable!==false&&!x.broken).map(x=>{
    const name=String(x.name||'Flow').slice(0,60);
    return {id:(advanced?'a_':'f_')+x.id,kind:advanced?'advancedflow':'flow',name,icon:guessScene(name),room:'',confirm:true};
  });
}
// Derive a swatch without putting light states or device IDs in the shared mood list.
function moodTone(mood){
  const states=Object.values(mood.devices||{}).map(d=>d?.state).filter(Boolean);
  const on=states.find(s=>s.onoff!==false&&s.dim!==0);
  if(states.length&&!on)return 'night';
  if(on&&on.light_mode!=='temperature'&&Number.isFinite(on.light_hue)&&on.light_saturation>0.1){
    const hue=Math.round(on.light_hue*360);
    if(hue<32)return 'sunset';
    if(hue<65)return 'gold';
    if(hue<170)return 'mint';
    if(hue<245)return 'blue';
    if(hue<300)return 'violet';
    return 'rose';
  }
  if(Number.isFinite(on?.light_temperature))return on.light_temperature<.35?'ice':on.light_temperature>.8?'sunset':'gold';
  const text=String(mood.preset||mood.name).toLowerCase();
  return /natt|night|mørk/.test(text)?'night':/les|read|work|fokus/.test(text)?'ice':
    /kveld|evening|sunset/.test(text)?'sunset':/film|cinema|movie/.test(text)?'violet':'gold';
}
export async function catalog(c,section='all') {
  check(c.owner,'Bare den som redigerer kan legge til enheter.');
  if(section==='moods'||section==='zoneMoods'){
    const [raw,zones]=await Promise.all([request(c,'moods/mood'),request(c,'zones/zone').catch(()=>null)]);
    const items=itemList(raw).map(m=>({id:'m_'+m.id,kind:'mood',name:String(m.name||'Mood').slice(0,60),
      ...(section==='zoneMoods'?{zoneId:m.zone}:{}),
      room:String(zones?.[m.zone]?.name||m.zoneName||'Hjem').slice(0,36),tone:moodTone(m),confirm:false}));
    items.sort((a,b)=>(a.room+a.name).localeCompare(b.room+b.name,'nb'));
    if(section==='zoneMoods'){
      check(zones,'Kunne ikke hente soner. Sjekk «Vis soner» i Homey.');
      return {items,zones:houseCatalog({},zones).zones};
    }
    return {items,noZones:!zones};
  }
  const needDevices=section!=='flows',needFlows=section!=='devices';
  const [raw,zones,flows,advanced]=await Promise.all([
    needDevices?request(c,'devices/device'):{},needDevices?request(c,'zones/zone').catch(()=>null):{},
    needFlows?request(c,'flow/flow').catch(()=>null):{},needFlows?request(c,'flow/advancedflow').catch(()=>null):{}
  ]);
  const items=[...devices(raw,zones),...flowItems(flows),...flowItems(advanced,true)];
  items.sort((a,b)=>(a.room+a.name).localeCompare(b.room+b.name,'nb'));
  return {items,speakers:speakers(raw,zones),noZones:!zones,noFlows:!flows&&!advanced};
}
function str(input,max){
  check(typeof input==='string'&&input.trim().length>=1&&input.trim().length<=max,'Ugyldig navn i oppsettet.');
  return input.trim();
}

export const sectionNames={devices:'Enheter',flows:'Flows',moods:'Moods',music:'Musikk',house:'Oversikt hus'};
const panelSizes={compact:'Kompakt',standard:'Standard',large:'Stor'};
export const tileSizes={micro:'Mikro',mini:'Mini',...panelSizes};
export const sizesFor=type=>type==='house'||type==='music'?panelSizes:tileSizes;
export function sizeFor(b,style){
  if(Object.hasOwn(sizesFor(b.type),b.size))return b.size;
  return b.type==='devices'&&style?.compact?'compact':'standard';
}
export async function floorCatalog(c){
  check(c.owner,'Bare administrator kan koble rom til Homey.');
  const [raw,zones]=await Promise.all([request(c,'devices/device'),request(c,'zones/zone').catch(()=>null)]);
  return houseCatalog(raw,zones);
}
export const itemType=t=>t.kind==='mood'?'moods':shortcut(t)?'flows':'devices';

// Original panels have one section per type. Convert in memory, keeping
// the original identifiers for speaker preferences and existing shortcuts.
export function originalBlocks(input){
  return sectionOrder(input.sections).map(type=>{
    const block={id:type,type,name:sectionNames[type]};
    if(type==='music')return {...block,name:input.music?.name||block.name,music:input.music??null,media:input.media??null};
    const items=type==='moods'?(input.moods||[]).map(t=>({...t,kind:'mood'})):input.tiles.filter(t=>itemType(t)===type);
    return {...block,items};
  });
}

// Only layout fields belong in Homey Logic. Never store live media,
// capability values, local speaker overrides or credentials.
function card(t,type){
  check(t&&typeof t.id==='string'&&itemType(t)===type,'Kortet passer ikke i denne seksjonen.');
  if(type==='moods'){
    check(/^m_[a-zA-Z0-9_-]{1,100}$/.test(t.id),'Ugyldig Mood i oppsettet.');
    return {id:t.id,kind:'mood',name:str(t.name,60),room:str(t.room,36),
      tone:Object.hasOwn(moodTones,t.tone)?t.tone:'gold',confirm:t.confirm===true};
  }
  check(validId.test(t.id)&&t.id.length>=3&&Object.hasOwn(symbolNames,t.icon)&&
    ['switch','button','sensor','flow','advancedflow'].includes(t.kind)&&
    t.id.startsWith(t.kind==='flow'?'f_':t.kind==='advancedflow'?'a_':'d_'),'Fant et ugyldig kort i oppsettet.');
  return {id:t.id,name:str(t.name,60),room:shortcut(t)?'':str(t.room,36),icon:t.icon,kind:t.kind,confirm:t.confirm===true};
}
export function validBlockId(id,type){
  return Object.hasOwn(sectionNames,type)&&(id===type||typeof id==='string'&&/^s_[a-zA-Z0-9_-]{1,64}$/.test(id));
}
function cleanZoneMoods(settings,invalid){
  check(Array.isArray(settings),invalid);
  const seen=new Set();
  return settings.map(row=>{
    check(typeof row?.zone==='string'&&validId.test(row.zone)&&!seen.has(row.zone),invalid);
    seen.add(row.zone);
    const item={zone:row.zone};
    for(const key of ['on','off']){
      if(row[key]===undefined)continue;
      check(typeof row[key]==='string'&&/^m_[a-zA-Z0-9_-]{1,100}$/.test(row[key]),invalid);
      item[key]=row[key];
    }
    check(item.on||item.off,invalid);
    return item;
  });
}
export function layout(input){
  const invalid='Variabelen '+variableName+' har ukjent innhold. Den blir ikke overskrevet.';
  check([1,2,3,4,5,6,7,8].includes(input?.schema)&&Number.isSafeInteger(input.rev)&&input.rev>0,invalid);
  if(input.schema===1){
    check(Array.isArray(input.tiles)&&input.tiles.length<=150&&input.tiles.every(t=>t&&t.kind!=='mood')&&
      Array.isArray(input.moods??[])&&input.blocks===undefined,invalid);
  }
  const blocks=input.schema===1?originalBlocks(input):input.blocks;
  check(Array.isArray(blocks),invalid);
  const ids=new Set();
  const clean=blocks.map(b=>{
    check(b&&validBlockId(b.id,b.type)&&!ids.has(b.id),invalid);
    ids.add(b.id);
    const block={id:b.id,type:b.type,name:str(b.name,40)};
    if(b.size){
      check(Object.hasOwn(sizesFor(b.type),b.size),invalid);
      if(b.size!=='standard'||b.type==='devices')block.size=b.size;
    }
    if(b.type==='devices'&&b.showZoneFilter===false)block.showZoneFilter=false;
    if(b.type==='house'){
      check(b.items===undefined&&b.music==null,invalid);
      return {...block,floors:cleanFloors(b.floors)};
    }
    if(b.type==='music'){
      check(b.items===undefined,invalid);
      return {...block,music:b.music==null?null:musicLayout({...b.music,name:block.name})};
    }
    check(b.music==null,invalid);
    check(Array.isArray(b.items)&&b.items.length<=150,'Velg inntil 150 kort i hver seksjon.');
    const items=b.items.map(t=>card(t,b.type));
    check(new Set(items.map(t=>t.id)).size===items.length,'Et kort kan bare velges én gang per seksjon.');
    return {...block,items};
  });
  const zoneMoods=cleanZoneMoods(input.zoneMoods??[],invalid);
  return {schema:2,name:str(input.name,24),rev:input.rev,appearance:appearance(input.appearance),blocks:clean,
    ...(zoneMoods.length?{zoneMoods}:{})};
}
function parse(v){
  check(v?.name===variableName&&v.type==='string'&&typeof v.value==='string','Sjekk tekstvariabelen '+variableName+' i Homey.');
  let data;
  try{data=JSON.parse(v.value)}catch{throw new Error(variableName+' har ukjent innhold. Den blir ikke overskrevet.')}
  // Keep v4 phones able to read their existing tiles until they reload.
  if(data?.buttons!==undefined){
    check(Array.isArray(data.tiles)&&Array.isArray(data.buttons)&&data.tiles.length+data.buttons.length<=150);
    let last=-1;
    for(const t of data.buttons){
      check(t?.kind==='button'&&Number.isInteger(t.position)&&t.position>last&&t.position<=data.tiles.length);
      data.tiles.splice(t.position,0,t);
      last=t.position;
    }
  }
  return layout(data);
}

function serialize(board){
  // Preserve the old wire format while the four original slots are enough.
  // A custom layout uses a newer schema, so older clients cannot erase it.
  if(board.blocks.some(b=>b.floors?.some(f=>f.rooms.some(r=>r.lamps?.length))))return JSON.stringify({...board,schema:8});
  if(board.blocks.some(b=>b.floors?.some(f=>f.rooms.some(r=>r.label))))return JSON.stringify({...board,schema:7});
  if(board.blocks.some(b=>b.floors?.some(f=>f.rooms.some(r=>r.area))))return JSON.stringify({...board,schema:6});
  if(board.zoneMoods?.length||board.blocks.some(b=>b.showZoneFilter===false))return JSON.stringify({...board,schema:5});
  if(board.blocks.some(b=>b.floors?.some(f=>f.rooms.some(r=>r.zoneId))))return JSON.stringify({...board,schema:4});
  if(board.blocks.some(b=>b.size||b.type==='house'))return JSON.stringify({...board,schema:3});
  if(board.blocks.length!==sectionIds.length||board.blocks.some(b=>b.id!==b.type||
    b.name!==(b.music?.name||sectionNames[b.type])))return JSON.stringify(board);
  const blocks=Object.fromEntries(board.blocks.map(b=>[b.type,b]));
  const tiles=[...blocks.devices.items,...blocks.flows.items];
  if(tiles.length>150)return JSON.stringify(board);
  const buttons=tiles.flatMap((t,position)=>t.kind==='button'?[{...t,position}]:[]);
  return JSON.stringify({schema:1,rev:board.rev,name:board.name,sections:board.blocks.map(b=>b.type),appearance:board.appearance,
    tiles:tiles.filter(t=>t.kind!=='button'),moods:blocks.moods.items,...(buttons.length?{buttons}:{}),
    ...(blocks.music.music?{music:blocks.music.music}:{})});
}
async function findPanel(c){
  const matches=itemList(await request(c,variablePath)).filter(v=>v.name===variableName);
  check(matches.length<=1,'Flere variabler har samme navn i Homey.');
  return matches[0];
}
export async function connect(c){
  const [v,raw]=await Promise.all([findPanel(c),request(c,'devices/device')]);
  if(!v){
    check(c.owner,'Det finnes ikke noe felles oppsett ennå. Koble til eierens iPhone først.');
    return {missing:true,total:devices(raw).length};
  }
  const board=parse(v);
  return {profile:{...c,variable:v.id},board:mergeLive(board,raw,c)};
}
export async function initialize(c){
  check(c.owner,'Du trenger redigeringstilgang.');
  const existing=await findPanel(c);
  if(!existing){
    const value=JSON.stringify({schema:1,rev:1,name:'Huset',tiles:[]});
    await request(c,variablePath,'POST',{name:variableName,type:'string',value});
  }
  const state=await connect(c);
  check(!state.missing,'Kunne ikke bekrefte at Homey opprettet variabelen.');
  return state;
}
async function readLayout(c){
  check(typeof c.variable==='string'&&validId.test(c.variable),'Koble til Homey på nytt.');
  return parse(await request(c,variablePath+'/'+c.variable));
}
function mergeLive(board,raw,c){
  const live=new Map(devices(raw).map(d=>[d.id,d]));
  const catalog=board.blocks.some(b=>b.floors?.length)?houseCatalog(raw):null;

  return {...board,blocks:board.blocks.map(b=>{
    if(b.floors?.length)return liveHouse(b,catalog);
    if(b.type==='music')return {...b,media:playback(raw,b.music,c,b.id)};
    if(b.type!=='devices')return b;
    return {...b,items:b.items.map(t=>{
      const d=live.get(t.id);
      return !d||d.kind!==t.kind?{...t,available:false}:{...d,...t};
    })};
  })};
}
export async function read(c,onSpeakers){
  const [board,raw]=await Promise.all([readLayout(c),request(c,'devices/device')]);
  if(onSpeakers)onSpeakers(speakers(raw));
  return mergeLive(board,raw,c);
}
export const getWeather=(c,hourly=true)=>request(c,hourly?'weather/forecast/hourly':'weather/weather');
export async function save(c,board){
  check(c.owner,'Du kan styre enhetene, men oppsettet administreres av eieren.');
  const current=await readLayout(c);
  check(current.rev===board.rev,'Oppsettet ble endret på en annen telefon. Oppdater og prøv på nytt.');
  const updated=layout({...board,rev:current.rev+1});
  const value=serialize(updated);
  if(board.blocks.some(b=>b.floors?.length))check(new TextEncoder().encode(value).length<=90000,
    'Det delte oppsettet er for stort. Bruk enklere plantegninger eller færre etasjer.');
  await request(c,variablePath+'/'+c.variable,'PUT',{value});
  const result=await readLayout(c);
  check(serialize(result)===value,'Oppsettet kunne ikke bekreftes. Last det inn igjen.');
  return result;
}
export async function control(c,tile,value){
  if(tile.kind==='mood'){
    check(typeof tile.id==='string'&&/^m_[a-zA-Z0-9_-]{1,100}$/.test(tile.id),'Ugyldig Mood.');
    return request(c,'moods/mood/'+tile.id.slice(2)+'/set','POST',{});
  }
  check(validId.test(tile.id)&&tile.available!==false,'Enheten er ikke tilgjengelig.');
  const id=tile.id.slice(2);
  if(shortcut(tile)){
    await request(c,'flow/'+tile.kind+'/'+id+'/trigger','POST',{});
    return;
  }
  if(tile.kind==='button'){
    check(tile.id.startsWith('d_')&&tile.available===true&&(pressId.test(tile.pressCap)||tile.pressCap==='onoff'),'Knappen er ikke tilgjengelig.');
    return request(c,'devices/device/'+id+'/capability/'+tile.pressCap,'PUT',{value:true});
  }
  check(tile.kind==='switch'&&(typeof value==='boolean'||(tile.dim!==undefined&&Number.isFinite(value)&&value>=0&&value<=1)));
  const cap=typeof value==='boolean'?'onoff':'dim';
  await request(c,'devices/device/'+id+'/capability/'+cap,'PUT',{value});
}


// The speaker, shortcut configuration and opaque pin IDs are shared in Logic.
// Media metadata is derived from each fresh device response.
export const musicButtons=['down','up','prev','toggle','next'];
function flowKey(id) {
  check(typeof id==='string'&&/^[fa]_[a-zA-Z0-9_-]{1,100}$/.test(id),'Ugyldig Flow i musikkoppsettet.');
  return id;
}
// The first output remains the source of artwork and playback status. Keep
// 'speaker' for earlier versions and store the ordered set only for multi-room.
export function speakerIds(m,c,blockId='music'){
  if(!m)return [];
  const local=c?.owner===false&&c.outputs?.[blockId];
  const ids=local||m.speakers||(m.speaker?[m.speaker]:[]);
  check(Array.isArray(ids)&&ids.length<=150&&new Set(ids).size===ids.length&&
    ids.every(id=>typeof id==='string'&&validId.test(id)),'Ugyldig høyttalervalg.');
  if(local)check(ids.length>0);
  else check((ids[0]||'')===(m.speaker??''),'Hovedhøyttaleren stemmer ikke med valgene.');
  return [...ids];
}
export function musicLayout(m){
  check(m&&Array.isArray(m.lists)&&m.lists.length<=60&&m.controls&&typeof m.controls==='object','Kontroller musikkoppsettet. Du kan velge inntil 60 spillelister.');
  const seen=new Set();
  const lists=m.lists.map(entry=>{
    const id=flowKey(entry?.id);
    check(!seen.has(id),'Samme spilleliste er valgt flere ganger.');seen.add(id);
    return {id,name:str(entry.name,60)};
  });
  const ids=speakerIds(m),speaker=ids[0]||'';
  const controls={};
  for(const key of musicButtons)if(m.controls[key])controls[key]=flowKey(m.controls[key]);
  check(!controls.down||controls.down!==controls.up,'Velg forskjellige Flows for volum opp og ned.');
  check(lists.length||speaker||Object.keys(controls).length,'Velg en spilleliste, en høyttaler eller en Flow.');
  const result={name:str(m.name,40),speaker,lists,controls};
  if(ids.length>1)result.speakers=ids;
  if(speaker&&typeof m.sonos==='boolean')result.sonos=m.sonos;
  if(m.pins?.length){
    check(Array.isArray(m.pins)&&m.pins.length<=60&&m.pins.every(id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id)),
      'Du kan feste opptil 60 Sonos-valg.');
    result.pins=[...new Set(m.pins)];
  }
  return result;
}
const transport={prev:'speaker_prev',toggle:'speaker_playing',next:'speaker_next',up:'volume_up',down:'volume_down'};
function audioDevice(d){
  const caps=new Set([...(Array.isArray(d.capabilities)?d.capabilities:[]),...Object.keys(d.capabilitiesObj||{})]);
  return ['speaker','amplifier','receiver','tv'].includes(d.virtualClass||d.class)||
    ['speaker_playing','speaker_track','speaker_artist','speaker_next','speaker_prev'].some(k=>caps.has(k));
}
export async function speakerCatalog(c){
  const [raw,zones]=await Promise.all([request(c,'devices/device'),request(c,'zones/zone').catch(()=>null)]);
  return speakers(raw,zones);
}
export async function prepareSpeakers(c,rev,ids){
  if(ids.length<2)return null;
  const players=async()=>{
    const [layout,raw]=await Promise.all([readLayout(c),request(c,'devices/device')]);
    check(layout.rev===rev,'Oppsettet er endret. Oppdater og velg høyttalere på nytt.');
    const catalog=new Map(itemList(raw).filter(audioDevice).map(d=>[d.id,d]));
    const list=ids.map(id=>catalog.get(id));
    check(new Set(ids).size===ids.length&&list.every(d=>d&&d.available!==false&&d.ready!==false),
      'En høyttaler er frakoblet. Endre valget under Høyttalere.');
    return list;
  };
  const selected=await players();
  if(!selected.some(isSonos))return null;
  check(selected.every(isSonos),'Velg bare Sonos-høyttalere i en Sonos-gruppe.');
  const plan=await prepareGroup(path=>request(c,path,'GET',null,false,true),selected);
  return {leader:plan.leader,questions:plan.questions,async apply(answers){
    check((await players()).every(isSonos),'Høyttalervalgene er endret.');
    await plan.apply((path,body)=>request(c,path,'POST',body,false,true),answers);
  }};
}
function speakerLevel(d){
  const cap=d.capabilitiesObj?.volume_set;
  const level=cap?.getable!==false&&d.available!==false&&d.ready!==false?cap?.value:null;
  const volume=Number.isFinite(level)&&level>=0&&level<=1?Math.round(level*100):null;
  return {volume,canAdjust:volume!==null&&cap.setable!==false};
}
function speakers(raw,zones){
  return itemList(raw).filter(audioDevice).map(d=>({
    id:d.id,name:String(d.name||'Høyttaler').slice(0,60),room:String(zones?.[d.zone]?.name||d.zoneName||'').slice(0,36),
    available:d.available!==false&&d.ready!==false,sonos:isSonos(d),...speakerLevel(d),
  })).sort((a,b)=>a.name.localeCompare(b.name,'nb'));
}
function albumImage(d){
  const images=Object.values(d.images||{});
  const image=d.images?.albumart||d.images?.albumArt||images.find(x=>x&&[x.id,x.type,x.name,x.title].some(v=>/^album[ _-]?art(?:[ _-]?image)?$/i.test(v)))||
    (images.length===1&&images[0]&&d.class==='speaker'&&!images[0].type&&!images[0].id?images[0]:null);
  const obj=image?.imageObj||image?.image||d.albumArt?.imageObj||d.albumArt;
  const local=typeof obj?.url==='string'&&/^\/api\/image\/([a-zA-Z0-9_-]{1,100})(?:\?|$)/.exec(obj.url);
  const id=obj?.id||image?.imageId||local?.[1]||image?.image;
  return typeof id==='string'&&validId.test(id)?{id,updated:String(obj?.lastUpdated||'').slice(0,50)}:null;
}
export function nowPlaying(raw,id){
  if(!id)return null;
  const d=itemList(raw).find(x=>x.id===id&&audioDevice(x));
  return playingDevice(d);
}
function playingDevice(d){
  if(!d||d.available===false||d.ready===false)return {available:false,sonos:!!d&&isSonos(d),name:String(d?.name||'Ukjent høyttaler').slice(0,60)};
  const caps=d.capabilitiesObj||{};
  const field=k=>caps[k]?.getable!==false&&typeof caps[k]?.value==='string'?caps[k].value.trim().slice(0,180):'';
  const playing=caps.speaker_playing?.getable===false?null:caps.speaker_playing?.value;
  const {volume}=speakerLevel(d);
  const can={volume:!!caps.volume_set&&caps.volume_set.setable!==false};
  for(const [key,cap] of Object.entries(transport)){
    can[key]=!!(caps[cap]||d.capabilities?.includes?.(cap))&&caps[cap]?.setable!==false&&
      (key!=='toggle'||typeof playing==='boolean');
  }
  return {available:true,sonos:isSonos(d),name:String(d.name||'Høyttaler').slice(0,60),track:field('speaker_track'),
    artist:field('speaker_artist'),album:field('speaker_album'),app:field('now_playing_app'),image:albumImage(d),
    playing:typeof playing==='boolean'?playing:null,
    volume,can};
}
// Never send a play/pause toggle. A second press or a delayed response must
// not restart playback, change power, or target a different music section.
export async function pauseDevice(c,blockId,rev,tile){
  check(tile&&/^d_[a-zA-Z0-9_-]{1,100}$/.test(tile.id)&&tile.media?.playing===true,'Ingen aktiv avspilling.');
  const latest=await read(c);
  const current=latest.blocks.find(b=>b.type==='devices'&&b.id===blockId)?.items.find(t=>t.id===tile.id);
  check(rev===latest.rev&&current?.available,'Enheten er endret eller frakoblet.');
  const now=current.media;
  if(now?.playing===false)return;
  check(now?.playing===true&&now.can.toggle&&now.track===tile.media.track&&now.app===tile.media.app,
    'Avspillingen er endret eller utilgjengelig. Sjekk status og prøv igjen.');
  await request(c,'devices/device/'+tile.id.slice(2)+'/capability/speaker_playing','PUT',{value:false});
}
function playback(raw,m,c,blockId){
  const ids=speakerIds(m,c,blockId);
  if(!ids.length)return null;
  const selected=ids.map(id=>({id,...nowPlaying(raw,id)}));
  const first=selected[0],can={};
  const grouped=selected.length>1&&first.sonos;
  for(const key of musicButtons)can[key]=(grouped?[first]:selected).every(s=>s.available&&s.can?.[key]);
  const volume=averageVolume(selected.map(s=>s.volume));
  can.volume=volume!==null&&selected.every(s=>s.available&&s.can?.volume);
  if(selected.length>1)can.up=can.down=can.volume;
  const direct=selected.every(s=>s.id===m.speaker?(m.sonos??s.sonos):s.sonos);
  return {...first,volume,can,direct,grouped,targets:selected.map(({id,name,available,volume})=>({id,name,available,volume}))};
}
export async function cover(c,id){
  check(typeof id==='string'&&validId.test(id));
  // Never follow an image URL supplied by a device or send the key to a cover provider.
  return request(c,id,'GET',null,true);
}
async function currentMusic(c,board){
  const current=await readLayout(c);
  const m=current.blocks.find(b=>b.id===board.id&&b.type==='music')?.music;
  check(m&&current.rev===board.rev&&JSON.stringify(m)===JSON.stringify(musicLayout(board.music)),
    'Musikkoppsettet ble endret. Oppdater og prøv igjen.');
  return m;
}
export function getSonos(c,speaker,query=''){
  return discover(path=>request(c,path),speaker,query);
}
function checkedIds(c,board,m){
  const ids=speakerIds(m,c,board.id);
  check(ids.length&&JSON.stringify(ids)===JSON.stringify(board.media?.targets?.map(t=>t.id)),
    'Høyttalervalgene er endret. Oppdater først.');
  return ids;
}
async function checkOutputs(c,board,m){
  const ids=checkedIds(c,board,m);
  const media=ids.length===1?board.media:playback(await request(c,'devices/device'),m,c,board.id);
  // Sonos transports control the group. Skip all follower commands, even for
  // Next/Previous, so a single tap cannot advance the queue multiple tracks.
  const targets=media.grouped?media.targets.slice(0,1):media.targets;
  const missing=targets.filter(t=>!t.available);
  check(!missing.length,'Frakoblet – '+missing.map(t=>t.name).join(', ')+'. Endre valget under Høyttalere.');
  return {...media,targets};
}
// Prepare all recipients first. Never retry an uncertain write or report
// success for the whole selection when a single speaker rejects the request.
async function sendToOutputs(targets,send){
  if(targets.length===1)return send(targets[0],0);
  const results=await Promise.allSettled(targets.map(send));
  const failed=targets.filter((_,i)=>results[i].status==='rejected');
  if(failed.length){
    const first=results.find(r=>r.status==='rejected').reason;
    throw new Error((targets.length-failed.length)+' av '+targets.length+' bekreftet. Sjekk '+failed.map(t=>t.name).join(', ')+'. '+first.message);
  }
}
export async function playSonos(c,board,entry){
  const m=await currentMusic(c,board);
  const media=await checkOutputs(c,board,m);
  check(media.direct,'Velg Sonos-høyttalere for å spille en Sonos-liste.');
  return playSelection((path,body)=>request(c,path,'POST',body),media.id,entry);
}
// A row in the speaker menu always targets one physical output, including
// a follower or an ungrouped room. Do not use the Sonos group volume card.
export async function setSpeakerVolume(c,board,id,percent,previous){
  check(typeof id==='string'&&validId.test(id)&&Number.isInteger(percent)&&percent>=0&&percent<=100,'Ugyldig høyttaler eller volum.');
  const [,raw]=await Promise.all([currentMusic(c,board),request(c,'devices/device')]);
  const device=itemList(raw).find(d=>d.id===id&&audioDevice(d));
  check(device&&speakerLevel(device).canAdjust,'Volumet kan ikke justeres på denne høyttaleren nå.');
  const current=speakerLevel(device).volume;
  if(current===percent)return;
  check(current===previous,'Volumet er endret på en annen enhet. Sjekk nivået og prøv igjen.');
  await request(c,'devices/device/'+id+'/capability/volume_set','PUT',{value:percent/100});
}
// Playback still uses the coordinator. To preserve each room's calibration,
// set individual levels for the exact outputs selected on this phone.
export async function setVolume(c,board,percent,stillCurrent){
  check(Number.isInteger(percent)&&percent>=0&&percent<=100,'Ugyldig volum.');
  const ids=checkedIds(c,board,board.music);
  const [m,raw]=await Promise.all([currentMusic(c,board),request(c,'devices/device')]);
  if(!stillCurrent())return false;
  checkedIds(c,board,m);
  const players=ids.map(id=>({id,...nowPlaying(raw,id)}));
  const missing=players.filter(p=>!p.available);
  check(!missing.length,'Frakoblet – '+missing.map(p=>p.name).join(', ')+'. Endre valget under Høyttalere.');
  const fixed=players.filter(p=>!p.can.volume||!Number.isFinite(p.volume));
  check(!fixed.length,'Kan ikke justere volum på '+fixed.map(p=>p.name).join(', ')+'.');
  const plan=await volumePlan(c.host,players,percent);
  if(!stillCurrent())return false;
  const changed=players.filter(p=>plan.levels.get(p.id)!==p.volume);
  await sendToOutputs(changed,p=>request(c,'devices/device/'+p.id+'/capability/volume_set','PUT',
    {value:plan.levels.get(p.id)/100}));
  plan.confirm();
  return plan.levels;
}
export async function musicCommand(c,board,action,id){
  const m=await currentMusic(c,board);
  check(action==='list'||musicButtons.includes(action));
  const target=action==='list'?m.lists.find(p=>p.id===id)?.id:m.controls[action];
  if(target){
    const kind=target.startsWith('a_')?'advancedflow':'flow';
    return control(c,{id:target,kind});
  }
  const s=await checkOutputs(c,board,m);
  check(Object.hasOwn(transport,action)&&s.can[action],'Ikke alle høyttalerne støtter denne knappen.');
  const value=action==='toggle'?!board.media.playing:true;
  return sendToOutputs(s.targets,t=>request(c,'devices/device/'+t.id+'/capability/'+transport[action],'PUT',{value}));
}
