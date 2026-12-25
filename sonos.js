// Homey supplies both the action and its autocomplete options. Only keep these
// in memory while the list is open. No action or URL comes from a saved layout.
const selections=new WeakMap();
const types=['playlist','favorite'];
const titles={playlist:'Sonos-spillelister',favorite:'Sonos-favoritter'};
const root='flow/flowcardaction';
const normalized=s=>s.replace(/[-_]/g,'').toLowerCase().replace('favourite','favorite');

export function isSonos(d){
  return [d.driverId,d.driverUri,d.ownerUri,d.appId].some(id=>typeof id==='string'&&/(?:^|:)com\.sonos(?::|$)/i.test(id));
}

function findActions(raw,speaker){
  const owner='homey:device:'+speaker, prefix=owner+':';
  const found={},candidates=new Set();
  let count=0;
  for(const [key,card] of Object.entries(raw)){
    if(!card||typeof card!=='object')continue;
    const id=typeof card.id==='string'?card.id:key;
    const full=id.startsWith(prefix);
    if(!full&&(id.includes(':')||!(card.ownerUri===owner||card.uri===owner||key===prefix+id)))continue;
    const short=full?id.slice(prefix.length):id;
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(short))continue;
    count++;
    if(/playlist|favou?rite/i.test(short))candidates.add(short);
    // Exclude queue, delete, edit, favorite-current-track and transport actions.
    const match=/^(?:cloud|local)?(?:sonos)?(?:play|start|load)(?:sonos)?(playlist|favorite)s?(?:v?\d+)?$/.exec(normalized(short));
    if(!match)continue;
    const kind=match[1];
    const args=Object.values(card.args||{}).filter(x=>x&&x.type!=='device');
    const arg=args.find(a=>typeof a.name==='string'&&(!a.type||a.type==='autocomplete')&&
      /^[a-zA-Z0-9_-]{1,60}$/.test(a.name)&&new RegExp('^(?:(?:sonos)?'+kind+'s?(?:id)?|option|item)$').test(normalized(a.name)));
    if((args.length&&!arg)||args.some(a=>a!==arg&&a.required!==false&&a.optional!==true))continue;
    const score=(card.deprecated?0:4)+(arg?2:0)+(full?1:0);
    if(found[kind]&&found[kind].score>=score)continue;
    const ids=full?[id,short]:[id,prefix+short];
    found[kind]={score,paths:ids.map(value=>root+'/'+owner+'/'+value),arg:arg?.name||kind};
  }
  return {found,count,candidates:[...candidates].slice(0,5)};
}

async function readChoices(get,action,query){
  const params=new URLSearchParams({name:action.arg,query});
  for(const [n,path] of action.paths.entries()){
    try{
      const raw=await get(path+'/autocomplete?'+params);
      const values=raw.results??raw.items??raw.options??raw;
      if(!values||typeof values!=='object')throw new Error('Uventet svar fra Homey.');
      return {path,values:Object.values(values)};
    }catch(e){
      // Some older Homeys expose the short card ID. Only retry reads.
      if(n||![400,404].includes(e.status))throw e;
    }
  }
}

async function pinId(kind,value,name){
  const id=value.id??value.uri??value.playlistId??value.favoriteId;
  const stable=(typeof id==='string'||typeof id==='number')&&id!==''?String(id):[name,value.description||''];
  const bytes=new TextEncoder().encode(JSON.stringify([kind,stable]));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest,0,16),n=>n.toString(16).padStart(2,'0')).join('');
}

async function category(get,speaker,kind,action,query){
  if(!action)return {entries:[],notice:titles[kind]+' er ikke tilgjengelige på denne høyttaleren.'};
  try{
    const {path,values}=await readChoices(get,action,query);
    const options=values.filter(item=>item&&typeof item==='object'&&typeof item.name==='string'&&item.name.trim());
    if(values.length&&!options.length)throw new Error('Homey returnerte et ukjent listeformat.');
    const rows=await Promise.all(options.map(async value=>{
      const name=value.name.trim().slice(0,200);
      const key=await pinId(kind,value,name);
      const description=typeof value.description==='string'?value.description.trim().slice(0,140):'';
      const entry={kind,key,name,description};
      selections.set(entry,{speaker,path:path+'/run',body:{args:{[action.arg]:value}}});
      return entry;
    }));
    const entries=Array.from(new Map(rows.map(row=>[row.key,row])).values());
    entries.sort((a,b)=>a.name.localeCompare(b.name,'nb',{numeric:true}));
    return {entries};
  }catch(e){return {entries:[],notice:titles[kind]+' – '+e.message}}
}

export async function discover(get,speaker,query=''){
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(speaker))throw new Error('Velg en Sonos-høyttaler først.');
  const {found:actions,count,candidates}=findActions(await get(root),speaker);
  if(!actions.playlist&&!actions.favorite){
    const info=candidates.length?' Ukjente kort – '+candidates.join(', ')+'.':' Sjekk høyttalerens «Så»-kort i Homey.';
    throw new Error('Fant '+count+' handlingskort på høyttaleren, men ingen støttede Sonos-kort for lister.'+info);
  }
  const groups=await Promise.all(types.map(kind=>category(get,speaker,kind,actions[kind],query)));
  return {entries:groups.flatMap(g=>g.entries),notices:groups.map(g=>g.notice).filter(Boolean)};
}

export async function playSelection(post,speaker,entry){
  const selection=selections.get(entry);
  if(!selection||selection.speaker!==speaker)throw new Error('Velg spillelisten på nytt.');
  return post(selection.path,selection.body);
}
