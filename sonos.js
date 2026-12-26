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

function* scopedCards(raw,speaker){
  const owner='homey:device:'+speaker, prefix=owner+':';
  for(const [key,card] of Object.entries(raw)){
    if(!card||typeof card!=='object')continue;
    const id=typeof card.id==='string'?card.id:key;
    const full=id.startsWith(prefix);
    if(!full&&(id.includes(':')||!(card.ownerUri===owner||card.uri===owner||key===prefix+id)))continue;
    const short=full?id.slice(prefix.length):id;
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(short))continue;
    const ids=full?[id,short]:[id,prefix+short];
    yield {card,short,full,paths:ids.map(value=>root+'/'+owner+'/'+value)};
  }
}
function findActions(raw,speaker){
  const found={},candidates=new Set();
  let count=0;
  for(const {card,short,full,paths} of scopedCards(raw,speaker)){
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
    found[kind]={score,paths,arg:arg?.name||kind};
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

// Only an absolute group-volume action scoped to the selected player is safe
// here. Never guess the scale, or substitute a relative/mute action.
export function groupVolumeCommand(cards,speaker,percent){
  for(const {card,short,paths} of scopedCards(cards,speaker)){
    const id=normalized(short).replace(/^(?:cloud|local)/,'').replace(/v?\d+$/,'');
    if(card.deprecated||!/^(?:sonos)?(?:setgroupvolume|groupvolume(?:set)?|volumegroupset|volumesetgroup)$/.test(id))continue;
    const args=Object.values(card.args||{}).filter(a=>a&&a.type!=='device');
    const volume=args.find(a=>/^(?:volume|group_volume|groupVolume|volume_set|level|value|percentage)$/.test(a.name)&&
      ['number','range'].includes(a.type)&&[1,100].includes(a.max)&&(a.min??0)===0);
    if(!volume||args.some(a=>a!==volume&&a.optional!==true&&a.required!==false))continue;
    return {path:paths[0]+'/run',body:{args:{[volume.name]:volume.max===1?percent/100:percent}}};
  }
  return null;
}

// The card belongs to the follower. On a device-scoped Homey card only
// "device" can be the implicit owner. A second device field is the target,
// and unlike an autocomplete argument it has no list endpoint.
function joinTarget(card,playerCard){
  const args=Object.values(card.args||{}).filter(a=>a&&!(a.type==='device'&&a.name==='device'));
  if(!args.length)return {name:'player'};
  const targets=args.filter(a=>{
    if(typeof a.name!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(a.name)||a.name in Object.prototype)return false;
    if(playerCard&&a.type==='device')return true;
    return (!a.type||['device','autocomplete','dropdown'].includes(a.type))&&
      /^(?:other|target|main|sonos)?(?:player|speaker|device|group|target|coordinator|master|leader|groupleader|groupplayer|room|zone)(?:id|2)?$/.test(normalized(a.name));
  });
  if(targets.length!==1||args.some(a=>a!==targets[0]&&a.optional!==true&&a.required!==false))return null;
  return targets[0];
}
function joinCard(cards,speaker){
  const candidates=[];
  for(const {card,short,paths} of scopedCards(cards,speaker.id)){
    const id=normalized(short).replace(/^(?:cloud|local)/,'').replace(/v?\d+$/,'');
    if(!/^(?:sonos)?(?:join(?:another)?(?:sonos)?(?:players?|speaker)?(?:group)?(?:of(?:player|speaker)?)?|groupjoin|groupwith(?:player|speaker)?|group)$/.test(id))continue;
    const playerCard=id==='joinplayer';
    const arg=joinTarget(card,playerCard);
    if(!arg||(id==='group'&&!arg.type))continue;
    if(arg.type==='dropdown'&&(!arg.values||typeof arg.values!=='object'))continue;
    candidates.push({paths,short,playerCard,arg:arg.name,type:arg.type,dropdown:arg.type==='dropdown'?arg.values:null,
      score:(card.deprecated?0:12)+(arg.type?4:0)+(arg.type==='device'?2:0)+(playerCard?2:id.includes('join')?1:0)});
  }
  const match=candidates.sort((a,b)=>b.score-a.score)[0];
  if(!match)throw new Error('Fant ikke «Bli med i gruppen til» for '+speaker.name+' i Homey. Sjekk Sonos-appen og Flow-tilgangen.');
  return match;
}
const clean=value=>String(value??'').normalize('NFC').trim().toLowerCase();
function playerIds(player){
  return [player.id,player.playerId,player.player_id,player.uid,player.uuid,player.sonosId,player.deviceId,player.player?.id,player.uri]
    .filter(x=>typeof x==='string'||typeof x==='number').map(x=>clean(x).replace(/^homey:device:/,'').replace(/^uuid:/,'')).filter(Boolean);
}
function label(value){
  const title=value.name??value.title??value.label;
  return String(typeof title==='object'?(title?.no||title?.nb||title?.en||''):title||'').trim().slice(0,100);
}
async function planJoin(get,cards,leader,speaker){
  const action=joinCard(cards,speaker);
  const deviceJoin=()=>({
    speaker:speaker.name,labels:null,
    makeCommand:()=>({path:action.paths[0]+'/run',body:{args:{[action.arg]:{id:leader.id,name:leader.name}}}})
  });
  if(action.type==='device'||(action.playerCard&&!action.type))return deviceJoin();
  let result;
  try{
    result=action.dropdown?{path:action.paths[0],values:Object.values(action.dropdown)}:await readChoices(get,action,'');
  }catch(e){
    // Some versions describe join_player as an autocomplete even though the
    // action takes a paired Homey device. Fallback only on rejected lookups,
    // never after an empty/ambiguous result, a permission error or a POST.
    if(action.playerCard&&[400,404].includes(e.status))return deviceJoin();
    throw new Error('Kunne ikke hente hovedhøyttalere for '+speaker.name+' ('+action.short+', '+action.arg+'). '+e.message);
  }
  const {path,values}=result;
  const choices=values.filter(v=>v&&typeof v==='object'&&label(v)&&(!action.dropdown||v.id!=null));
  if(!choices.length)throw new Error(speaker.name+' – Homey fant ingen Sonos-spillere å bli med hos.');
  const ids=new Set([...playerIds(leader),...playerIds(leader.data||{})]);
  const matches=choices.filter(v=>playerIds(v).some(id=>ids.has(id)));
  const byName=matches.length?matches:choices.filter(v=>clean(label(v))===clean(leader.name));
  const selected=byName.length===1?byName[0]:null;
  return {speaker:speaker.name,labels:selected?null:choices.map(label),makeCommand(index){
    const choice=selected||choices[index];
    if(!choice)throw new Error('Velg hovedhøyttaleren i Sonos.');
    return {path:path+'/run',body:{args:{[action.arg]:action.dropdown?choice.id:choice}}};
  }};
}
export async function prepareGroup(get,players){
  const [leader,...followers]=players;
  if(!followers.length||players.some(s=>typeof s?.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(s.id))||
    new Set(players.map(s=>s.id)).size!==players.length)throw new Error('Velg to forskjellige Sonos-høyttalere.');
  const cards=await get(root);
  const joins=await Promise.all(followers.map(s=>planJoin(get,cards,leader,s)));
  return {
    leader:leader.name,questions:joins.map(j=>({speaker:j.speaker,labels:j.labels})),
    async apply(post,answers){
      // Resolve every argument before the first write. Send joins in sequence
      // to avoid racing two changes to the same group. Never retry a write.
      const commands=joins.map((j,n)=>j.makeCommand(answers[n]));
      for(const [n,command] of commands.entries()){
        try{await post(command.path,command.body)}
        catch(e){
          const prior=n?joins.slice(0,n).map(j=>j.speaker).join(', ')+' ble lagt til. ':'';
          throw new Error(prior+'Kunne ikke legge '+joins[n].speaker+' til i gruppen til '+leader.name+'. '+e.message);
        }
      }
    }
  };
}
