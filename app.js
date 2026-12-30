import {icon as i, roomIcon} from './icons.js';
import {demoCatalog,houseCatalog,liveHouse} from './house-model.js?v=25';
import {mountEditor as mountHouse} from './house-editor.js?v=25';
import {mountAreas} from './room-editor.js?v=25';
import {bindDeviceHold} from './hold.js?v=21';
import * as house from './house-view.js?v=25';
import * as sections from './sections.js?v=26';
import {mountZoneMoods} from './zone-moods.js?v=14';
import * as homey from './homey.js?v=26';
import * as music from './music.js?v=26';
import {mountSpeakerLevels,openVolumeFader} from './speaker-levels.js?v=19';
import {averageVolume} from './volume.js?v=19';
import {updateWeather,weatherDetails} from './weather.js?v=26';
import {lamp,shortcut,check,symbolNames,deviceIcons,scenes} from './homey.js?v=26';
import {installed,memorable,recall,remember,forget,getDemo,storeDemo,demo,runDemo} from './phone.js?v=26';

const $=s=>document.querySelector(s);
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const dialog=$('#sheet');
const fmt=new Intl.NumberFormat('nb-NO',{maximumFractionDigits:1});
const temp=x=>fmt.format(x)+' °C';
const pct=x=>Math.round(x*100)+' %';
const isOwner=()=>!profile||profile.owner;
let activeId='';
const blockFor=(id=activeId,b=board)=>b.blocks.find(x=>x.id===id);
const itemsFor=(type,b=board)=>b.blocks.filter(x=>x.type===type).flatMap(x=>x.items);
const byId=id=>blockFor()?.items?.find(t=>t.id===id);
const rooms=items=>[...new Set(items.map(t=>t.room))];
const roomFilters=new Map(),lastLists=new Map();
function player(id=activeId){
  const b=blockFor(id);
  check(b?.type==='music','Åpne musikkseksjonen på nytt.');
  return {...b,rev:board.rev};
}
function demoBoard(raw){
  if(raw.schema===2)return raw;
  const {name,rev,appearance}=raw;
  const blocks=homey.originalBlocks(music.withDemoMusic(raw));
  blocks.find(b=>b.type==='music').demoLevels=raw.demoLevels;
  return {schema:2,name,rev,appearance,blocks};
}
function replaceBlock(block){
  check(blockFor(block.id),'Seksjonen er fjernet. Åpne oppsettet på nytt.');
  return {...board,blocks:board.blocks.map(b=>b.id===block.id?block:b)};
}
const opt=(label,value,selected)=>'<option value="'+esc(value)+'" '+(selected?'selected':'')+'>'+esc(label)+'</option>';
const button=(action,label,symbol='',style='text',extra='')=>'<button type="button" class="'+style+'" data-do="'+action+'" '+extra+'>'+(symbol?i(symbol,18):'')+esc(label)+'</button>';
const round=(action,label,symbol,style='circle',extra='')=>'<button type="button" class="'+style+'" data-do="'+action+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" '+extra+'>'+i(symbol,21)+'</button>';
const input=(name,label,value='',max=60,attrs='')=>'<label class="field">'+label+'<input type="text" name="'+name+'" maxlength="'+max+'" value="'+esc(value)+'" '+attrs+'></label>';
const submit=label=>'<button type="submit" class="primary">'+esc(label)+'</button>';
const toggle=(name,label,selected)=>'<label class="checkrow"><input type="checkbox" name="'+name+'" '+(selected?'checked':'')+'><span>'+esc(label)+'</span></label>';
const note=(text,symbol='info')=>'<p class="note">'+i(symbol,19)+'<span>'+esc(text)+'</span></p>';
const wait=ms=>new Promise(r=>setTimeout(r,ms));

let profile=null,board=demoBoard(getDemo()),saved=false,issue='',busy=false,reading=false,seq=0,toastTimer;
let pending=null,screen='',target='',formRev=0,confirmAction=null,order=null,picker=null,editBack='';
let houseDraft=null,dimRoom=null,zoneDraft=null,areaDraft=null;
let musicDraft=null,speakerDraft=null,masterFader=null,library=null;
function resetMusic(){
  masterFader?.control.destroy();
  house.resetViews();lastLists.clear();roomFilters.clear();musicDraft=null;library=null;music.clearCover();
}
function toast(text){
  const el=$('#toast');
  if(dialog.open)dialog.append(el);else document.body.append(el);
  clearTimeout(toastTimer);el.textContent=text;el.classList.add('show');
  toastTimer=setTimeout(()=>el.classList.remove('show'),3200);
}
function error(message){
  const where=$('#formError');
  if(dialog.open&&where){where.textContent=message;where.hidden=false;where.scrollIntoView({block:'nearest'})}
  else toast(message);
}
function mountHouseViews(){
  house.mountViews(board.blocks,!!issue,board.zoneMoods,homey.appearance(board.appearance).mapRoomNames);
}
function close(){
  dimRoom=null;
  if((screen==='houseRoom'||screen==='roomDimmer')&&target==='houseFull'&&formRev===board.rev&&blockFor()?.floors?.length)return openFullPlan();
  if(screen==='confirm'&&confirmAction?.fromRoom&&confirmAction.rev===board.rev){
    const back=confirmAction.fromRoom;confirmAction=null;
    return openRoom(back);
  }
  const wasLarge=screen==='houseFull'||screen==='houseRoom';
  speakerDraft?.levels.destroy();
  library=null;speakerDraft=null;houseDraft=null;zoneDraft=null;areaDraft=null;
  if($('#toast')?.parentElement===dialog)document.body.append($('#toast'));
  dialog.close();dialog.innerHTML='';screen='';target='';pending=null;order=null;picker=null;editBack='';confirmAction=null;musicDraft=null;
  document.documentElement.classList.remove('modal');
  if(wasLarge)mountHouseViews();
}
function sheet(key,title,body,back='',id=''){
  speakerDraft?.levels.destroy();
  library=null;speakerDraft=null;houseDraft=null;zoneDraft=null;areaDraft=null;
  if($('#toast')?.parentElement===dialog)document.body.append($('#toast'));
  $('#toast').classList.remove('show');
  screen=key;target=id;formRev=board.rev;
  dialog.innerHTML='<div class="sheetTop">'+(back?round(back,'Tilbake','back','bare'):'')+'<h2 id="sheetTitle">'+esc(title)+'</h2>'+round('close','Lukk','close','close')+'</div>'+
    '<div class="sheetBody">'+body+'<p class="formError" role="alert" id="formError" hidden></p></div>';
  document.documentElement.classList.add('modal');
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  const x=dialog.querySelector('[data-do="close"]');if(x)x.focus({preventScroll:true});
  setBusy(busy);
}
function setBusy(value){
  busy=value;
  document.body.classList.toggle('busy',value);
  dialog.setAttribute('aria-busy',String(value));
  $('#content').setAttribute('aria-busy',String(value));
  const primary=$('#speakerForm [name=mainOutput]');
  if(primary)primary.disabled=value;
}
function renderHeader(){
  $('.greeting').hidden=!board.rev||!homey.appearance(board.appearance).welcome;
  const now=new Date();
  const h=Number(new Intl.DateTimeFormat('nb-NO',{timeZone:'Europe/Oslo',hour:'2-digit',hourCycle:'h23'}).format(now));
  const day=now.toLocaleDateString('nb-NO',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Oslo'});
  $('#date').textContent=day[0].toUpperCase()+day.slice(1);
  const greeting=h<5?'God natt':h<10?'God morgen':h<17?'God dag':'God kveld';
  $('#hello').textContent=greeting+(profile?.nickname?', '+profile.nickname:'');
  $('#brand').textContent=board.name;
  updateWeather(profile);
  const status=profile?(issue?'Frakoblet':'Homey Pro'):'Demo';
  $('#actions').innerHTML='<button type="button" data-do="'+(profile?'settings':'connect')+'" class="status '+(profile?(issue?'bad':'online'):'demo')+'"><span class="dot"></span>'+status+
    (profile?'':'<span class="connectLabel">Koble til</span>')+'</button>'+
    round('settings','Innstillinger','gear');
}
function status(tile){
  if(issue||tile.available===false)return 'Utilgjengelig';
  if(tile.kind==='button')return 'Trykknapp';
  if(tile.kind==='sensor'&&tile.media)return tile.media.playing?'Spiller nå':tile.media.track?'På pause':'Ingen avspilling';
  if(tile.kind==='sensor')return Number.isFinite(tile.temp)?temp(tile.temp):'Ukjent';
  if(tile.on==null)return 'Ukjent';
  if(tile.on&&Number.isFinite(tile.dim))return pct(tile.dim);
  return tile.on?'På':'Av';
}
function symbol(t,small=false){
  return '<span class="symbol '+(t.on&&!issue&&t.available!==false?'lit ':'')+(lamp(t)?'amber ':'')+(t.kind==='sensor'?'sensor ':'')+'ic-'+esc(t.icon)+'">'+i(t.icon,small?22:27)+'</span>';
}
function switchHTML(t){
  if(t.kind!=='switch')return '';
  const disabled=!!issue||t.available===false||t.on==null;
  return '<button type="button" class="switch" data-do="toggle" data-id="'+esc(t.id)+'" role="switch" aria-label="'+esc(t.name+' i '+t.room)+'" aria-checked="'+(t.on===true)+'" '+(disabled?'disabled':'')+'><span><b></b></span></button>';
}
function pressCard(t,compact){
  const disabled=!!issue||t.available===false;
  const label=(disabled?'Utilgjengelig · ':'Trykk på ')+t.name+' i '+t.room;
  const line='<span class="subline"><span>'+esc(t.room)+'</span><b>·</b><span>'+status(t)+'</span></span>';
  return '<button type="button" class="tile pressTile '+(compact?'compactTile':'classicTile')+'" data-do="run" data-id="'+esc(t.id)+'" aria-label="'+esc(label)+'" '+(disabled?'disabled':'')+'>'+
    (compact?'':'<span class="detail">')+symbol(t,compact)+'<span class="caption"><strong>'+esc(t.name)+'</strong>'+(compact?'':line)+'</span>'+
    (compact?'':'</span>')+'<span class="pressMark">'+i(disabled?'wifi':'bolt',compact?15:19)+'</span></button>';
}
function classicCard(t){
  const lit=t.on&&!issue&&t.available!==false;
  return '<article class="tile classicTile '+(lit?(lamp(t)?'glow':'powered'):'')+'">'+
    '<button type="button" class="detail" data-do="detail" data-id="'+esc(t.id)+'" aria-label="'+esc('Åpne '+t.name+', '+t.room+', '+status(t))+'">'+
    symbol(t)+'<span class="caption"><strong>'+esc(t.name)+'</strong><span class="subline"><span>'+esc(t.room)+'</span><b>·</b><span>'+esc(status(t))+'</span></span></span></button>'+
    (t.kind==='sensor'?'<span class="reading">'+i(t.media?t.icon:'thermo',19)+'</span>':switchHTML(t))+'</article>';
}
function compactCard(t){
  const sensor=t.kind==='sensor',unavailable=!!issue||t.available===false;
  const toggle=!sensor&&!unavailable&&typeof t.on==='boolean';
  const state=toggle&&t.on?(lamp(t)?'glow':'powered'):unavailable?'unavailable':'';
  const attrs=toggle?'role="switch" aria-checked="'+t.on+'" data-do="toggle"':'data-do="detail"';
  const label=t.name+' i '+t.room+(toggle?'':', '+status(t));
  const value=sensor&&!unavailable&&Number.isFinite(t.temp)?'<small>'+esc(temp(t.temp))+'</small>':'';
  return '<button type="button" class="tile compactTile '+state+'" '+attrs+' data-id="'+esc(t.id)+'" aria-label="'+esc(label)+'">'+
    symbol(t,true)+'<span class="caption"><strong>'+esc(t.name)+'</strong>'+value+'</span>'+
    (unavailable?i('wifi',16):!sensor&&!toggle?i('help',16):'')+'</button>';
}
function sceneButton(t){
  return '<button type="button" class="scene ic-'+esc(t.icon)+'" data-do="run" data-id="'+esc(t.id)+'" '+(issue?'disabled':'')+'><span>'+i(t.icon,25)+'</span><strong>'+esc(t.name)+'</strong></button>';
}
function dashboardSection(b,style){
  const {id,type:key,items}=b;
  if(key==='music')return music.player(b,style.headings,!!issue,lastLists.get(id));
  const size=homey.sizeFor(b,style),compact=['compact','mini','micro'].includes(size);
  if(key==='house'?!b.floors.length:!items.length)return '';
  const title=esc(b.name);
  const heading=style.headings?'<h2>'+title+'</h2>':'';
  const wrap=(cls,body)=>'<section class="'+cls+'" data-size="'+size+'" data-section="'+key+'" data-block="'+id+'" aria-label="'+title+'">'+heading+body+'</section>';
  if(key==='house')return wrap('house','<div class="houseView"></div>');
  if(key==='flows')return wrap('scenes','<div class="sceneList">'+items.map(sceneButton).join('')+'</div>');
  if(key==='moods')return wrap('moods','<div class="moodGrid">'+items.map(t=>sections.moodCard(t,!!issue)).join('')+'</div>');
  const all=rooms(items);
  if(b.showZoneFilter===false||!all.includes(roomFilters.get(id)))roomFilters.delete(id);
  const room=roomFilters.get(id)||'';
  const list=items.filter(t=>!room||room===t.room);
  const filters=b.showZoneFilter===false?'':'<nav class="filters" aria-label="Filtrer rom">'+['',...all].map(r=>
    '<button data-do="room" class="chip" data-room="'+esc(r)+'" aria-pressed="'+(room===r)+'">'+roomIcon(r)+esc(r||'Alle')+'</button>').join('')+'</nav>';
  return wrap('devices',filters+'<div class="tiles '+(compact?'compact':'standard')+'">'+
    list.map(t=>t.kind==='button'?pressCard(t,compact):compact?compactCard(t):classicCard(t)).join('')+'</div>');
}
function sampleRooms(){return demoCatalog(itemsFor('devices').filter(lamp))}
function render(){
  if(!profile&&board.blocks.some(b=>b.floors?.length)){
    const catalog=sampleRooms();
    board={...board,blocks:board.blocks.map(b=>b.floors?.length?liveHouse(b,catalog):b)};
  }
  const scroll=new Map(Array.from(document.querySelectorAll('.filters'),el=>[el.closest('[data-block]').dataset.block,el.scrollLeft]));
  const focus=document.activeElement;
  const oldFocus=focus?.closest('main')&&focus.dataset.do?{action:focus.dataset.do,id:focus.dataset.id,room:focus.dataset.room,
    block:focus.closest('[data-block]')?.dataset.block,marker:focus.dataset.roomIndex,level:focus.dataset.level}:null;
  renderHeader();
  $('#banner').innerHTML=issue?'<div class="alert">'+i('wifi',20)+'<span>'+esc(issue)+'</span>'+button('refresh','Prøv igjen','reload')+'</div>':'';
  const style=homey.appearance(board.appearance);
  const blocks=board.blocks.map(b=>dashboardSection(b,style)).join('');
  const empty=issue?'':'<div class="empty">'+i('grid',34)+'<p>'+(isOwner()?'Legg til innhold under Innstillinger → Rediger oppsett.':'Dashboardet er tomt. Nye valg vises her automatisk.')+'</p></div>';
  $('#content').innerHTML=(blocks||empty)+(profile?'':'<footer><span>Demomodus</span>'+button('connect','Koble til Homey','link')+'</footer>');
  if(screen==='houseFull'&&!blockFor()?.floors?.length)close();
  if((screen==='houseRoom'||screen==='roomDimmer')&&(formRev!==board.rev||!blockFor()?.floors?.length))close();
  mountHouseViews();
  if(screen==='houseRoom')refreshRoom();
  syncVolume();
  paintMedia();
  for(const el of document.querySelectorAll('.filters'))el.scrollLeft=scroll.get(el.closest('[data-block]').dataset.block)||0;
  if(oldFocus)Array.from(document.querySelectorAll('main button')).find(x=>
    x.dataset.do===oldFocus.action&&x.dataset.id===oldFocus.id&&x.dataset.room===oldFocus.room&&
    x.dataset.roomIndex===oldFocus.marker&&x.dataset.level===oldFocus.level&&
    x.closest('[data-block]')?.dataset.block===oldFocus.block)?.focus({preventScroll:true});
  $('#content').setAttribute('aria-busy',String(busy));
}
async function refresh(force=false){
  if(!profile||(!force&&(busy||reading||document.hidden)))return;
  const requestId=++seq;reading=true;
  try{
    let speakerUpdates;
    const incoming=await homey.read(profile,speakerDraft?list=>{speakerUpdates=list}:null);
    if(requestId!==seq||!force&&(holdingDevice()||document.querySelector('.floorWindow.tracking')))return;
    const oldDetail=screen==='detail'?byId(target):null;
    const changed=board.rev!==incoming.rev;
    const update=issue||JSON.stringify(incoming)!==JSON.stringify(board);
    if(changed&&screen==='playlists'){close();toast('Spillelistene er oppdatert. Åpne dem på nytt.')}
    if(changed&&screen==='speakers'){close();toast('Oppsettet er oppdatert. Velg høyttalere på nytt.')}
    if(changed){
      for(const id of lastLists.keys())if(JSON.stringify(blockFor(id)?.music)!==JSON.stringify(blockFor(id,incoming)?.music))lastLists.delete(id);
      for(const id of roomFilters.keys())if(!blockFor(id,incoming))roomFilters.delete(id);
    }
    board=incoming;issue='';
    speakerDraft?.levels.sync(speakerUpdates,false);
    if(update)render();
    else paintMedia();
    if(screen==='detail'&&update&&!dialog.querySelector('input:focus')){
      const t=byId(target);
      if(!t)close();
      else if(changed||JSON.stringify(oldDetail)!==JSON.stringify(t))detail(t);
    }
    if(changed&&!force&&!dialog.open)toast('Kontrollpanelet er oppdatert');
  }catch(e){
    if(requestId===seq){issue=e.message;speakerDraft?.levels.sync(null,true);render();if(screen==='detail')close()}
  }finally{if(requestId===seq)reading=false}
}
async function saveBoard(next,rev=formRev){
  check(isOwner(),'Bare den som administrerer kan redigere.');
  check(rev===board.rev,'Oppsettet ble endret. Åpne redigering på nytt.');
  if(profile){
    const state=await homey.save(profile,{...next,rev});
    board={...next,rev:state.rev};
  }else{
    board={...next,rev:rev+1};storeDemo(board);
  }
  render();
}
// Only materialize switches from the current, linked zone. The shared
// layout never supplies a device ID or a capability for a linked light.
function roomLight(id,zoneId,source=board){
  const block=blockFor(activeId,source);
  const room=block?.floors?.flatMap(f=>f.rooms).find(r=>r.zoneId===zoneId);
  const light=room?.lights?.find(l=>l.id===id&&l.zoneId===zoneId);
  if(!light?.available||!light.writable||typeof light.on!=='boolean')return;
  const confirm=itemsFor('devices',source).some(t=>t.id===id&&t.confirm);
  return {...light,confirm};
}
// Resolve linked lights from the live Homey catalog, never from the DOM.
function mapLights(ref,source){
  const room=blockFor(ref.block,source)?.floors?.[ref.floor]?.rooms[ref.index];
  if(!ref.zone||room?.zoneId!==ref.zone||source.rev!==ref.rev)return [];
  const lights=room.lights.filter(l=>l.zoneId===ref.zone&&l.available);
  if(ref.dimming)return lights.filter(l=>l.dim!==undefined);
  const known=lights.filter(l=>typeof l.on==='boolean');
  const writable=known.filter(l=>l.writable);
  // A configured Mood can also control a room with read-only light status.
  return writable.length||!source.zoneMoods?.some(m=>m.zone===ref.zone)?writable:known;
}
function mapAction(pin,dimming){
  check(!issue,'Oppdater status før du styrer lysene.');
  const {level:floor,roomIndex:index}=pin.dataset;
  const room=blockFor()?.floors?.[floor]?.rooms[index];
  check(room,'Velg rommet på nytt.');
  const ref={block:activeId,floor,index,zone:room.zoneId,rev:board.rev,name:room.name,dimming};
  const lights=mapLights(ref,board);
  if(!lights.length){
    if(dimming)toast('Ingen dimbare lys i '+room.name);
    else if(room.lights.length)toast('Ingen tilgjengelige lysbrytere i '+room.name);
    return;
  }
  ref.ids=new Set(lights.map(l=>l.id));
  if(!dimming)return changeRoomLights(ref);
  const known=lights.filter(l=>Number.isFinite(l.level)),lit=known.filter(l=>l.on);
  const sample=lit.length?lit:known;
  const level=sample.length?Math.max(1,Math.round(sample.reduce((sum,l)=>sum+l.level,0)/sample.length)):50;
  dimRoom=ref;
  sheet('roomDimmer',room.name,'<div class="dimmer mapDimmer"><label for="level">Lysstyrke <output id="amount">'+level+' %</output></label>'+
    '<div>'+i('dim',22)+'<input type="range" id="level" name="roomLevel" min="1" max="100" value="'+level+'">'+i('sun',23)+'</div></div>',
    '',screen==='houseFull'?'houseFull':'map');
}
async function changeRoomLights(ref,level){
  check(ref&&!issue&&ref.block===activeId,'Åpne kartet på nytt.');
  const latest=profile?await homey.read(profile):board;
  const lights=mapLights(ref,latest);
  if(lights.length!==ref.ids.size||lights.some(l=>!ref.ids.has(l.id))){
    if(screen==='roomDimmer')close();
    board=latest;render();
    throw new Error('Lysene i rommet har endret seg. Sjekk kartet og prøv igjen.');
  }
  const value=ref.dimming?level:!lights.some(l=>l.on);
  const moodId=!ref.dimming&&latest.zoneMoods?.find(m=>m.zone===ref.zone)?.[value?'on':'off'];
  const changed=lights.filter(l=>ref.dimming||l.writable&&l.on!==value);
  check(moodId||changed.length,'Ingen tilgjengelige lysbrytere i '+ref.name+'.');
  // A Mood replaces the direct commands. Never send a second action on failure.
  const commands=moodId?[{id:moodId,kind:'mood'}]:changed;
  const guarded=itemsFor('devices',latest).some(t=>t.confirm&&(moodId?ref.ids.has(t.id):changed.some(l=>l.id===t.id)))||
    moodId&&itemsFor('moods',latest).some(m=>m.id===moodId&&m.confirm);
  if(guarded){
    const what=ref.dimming?'Sette lysstyrken til '+pct(level):moodId?'Aktivere valgt Mood for lys '+(value?'på':'av'):value?'Slå på lysene':'Slå av lysene';
    if(!window.confirm(what+' i '+ref.name+'?')){
      if(ref.dimming)close();
      return;
    }
  }
  if(profile){
    const results=await Promise.allSettled(commands.map(t=>homey.control(profile,t,value)));
    await wait(330);
    await refresh(true);
    const failed=results.filter(r=>r.status==='rejected');
    if(failed.length===results.length)throw failed[0].reason;
    check(!failed.length,'Kunne ikke endre '+failed.length+' av '+changed.length+' lys i '+ref.name+'.');
  }else{
    if(moodId){
      runDemo({tiles:itemsFor('devices'),moods:demo().moods},moodId);
    }else for(const t of itemsFor('devices').filter(t=>ref.ids.has(t.id))){
      if(ref.dimming){t.dim=level;t.on=true}
      else{t.on=value;if(value&&t.dim===0)t.dim=1}
    }
    storeDemo(board);render();
  }
}
async function runAction(t,value,confirmed=false){
  check(!issue&&t&&t.available!==false,'Oppdater status før du fortsetter.');
  const mood=t.kind==='mood',press=t.kind==='button',preset=shortcut(t)||mood||press;
  if(t.confirm&&!confirmed){
    confirmAction={id:t.id,value,rev:board.rev,zoneId:t.zoneId,fromRoom:screen==='houseRoom'?target:''};
    const what=press?'Trykke på':mood?'Aktivere':shortcut(t)?'Starte Flowen':typeof value==='boolean'?(value?'Slå på':'Slå av'):'Endre lysstyrken for';
    sheet('confirm',what+' '+t.name+'?',(shortcut(t)?note('Dette starter en Flow i Homey.','play'):'')+button('confirm','Bekreft','','primary')+button('close','Avbryt','','secondary'));
    return;
  }
  const inDetail=screen==='detail';
  if(screen==='confirm')close();
  if(profile){
    const oldRev=board.rev;
    if(preset||t.confirm||t.zoneId){
      const latest=await homey.read(profile);
      check(latest.rev===oldRev,'Oppsettet er endret. Oppdater før du fortsetter.');
      if(t.zoneId){
        const current=roomLight(t.id,t.zoneId,latest);
        if(!current||current.on===value){
          board=latest;render();
          check(current,'Lyset er flyttet eller utilgjengelig. Sjekk rommet i Homey.');
          return;
        }
        t=current;
      }
      if(press){
        const current=blockFor(activeId,latest)?.items?.find(d=>d.id===t.id);
        check(current?.kind==='button'&&current.available&&current.pressCap===t.pressCap,'Knappen er utilgjengelig eller endret. Oppdater status.');
        t=current;
      }
    }
    try{await homey.control(profile,t,value)}
    catch(e){await refresh(true);throw e}
    await wait(330);
    await refresh(true);
    const updated=t.zoneId?roomLight(t.id,t.zoneId):byId(t.id);
    if(!preset&&!issue&&typeof value==='boolean'&&updated?.on!==value)toast('Sendt. Venter på enheten.');
  }else{
    const tiles=itemsFor('devices');
    if(preset){runDemo({tiles,moods:t.kind==='mood'?[t]:[]},t.id);toast(t.name+' · Demo')}
    else for(const tile of tiles.filter(x=>x.id===t.id)){
      if(typeof value==='boolean'){tile.on=value;if(value&&tile.dim===0)tile.dim=1}
      else tile.dim=value;
    }
    storeDemo(board);render();
  }
  if(inDetail&&dialog.open&&byId(t.id))detail(byId(t.id));
}


function menuButton(action,ico,name,info=''){
  return '<button type="button" class="menu" data-do="'+action+'">'+i(ico,22)+'<span><strong>'+esc(name)+'</strong>'+(info?'<small>'+esc(info)+'</small>':'')+'</span>'+i('next',17)+'</button>';
}
function settings(){
  const style=homey.appearance(board.appearance);
  const editing=isOwner()?'<div class="menugroup mainSettings">'+
    menuButton('manage','sort','Rediger oppsett','Seksjoner, innhold og rekkefølge')+
    menuButton('roomAreas','blocks','Romgrenser','Tegn grenser og flytt etiketter på kartet')+
    menuButton('lightSources','pendant','Lyskilder','Plasser lamper på kartet og test gløden')+
    menuButton('zoneMoods','bulb','Lys per sone','Velg Moods for lys på og av i Kart')+
    menuButton('appearance','grid','Appearance',(style.compact?'Kompakte fliser':'Standardfliser')+' · '+(style.headings?'Med overskrifter':'Uten overskrifter'))+
    '</div>':'';
  sheet('settings','Innstillinger',editing+
    (isOwner()?'<h3>Hjem og tilkobling</h3>':'')+'<div class="menugroup">'+
    (itemsFor('devices').length?menuButton('deviceInfo','devices','Enhetsdetaljer','Lysstyrke og status per enhet'):'')+
    (isOwner()?menuButton('rename','home','Navn på hjemmet',board.name):'')+
    (profile?menuButton('connection','signal','Homey Pro',issue?'Kontakt mangler':(saved?'Husket på denne telefonen':'Kun i denne fanen')):menuButton('connect','link','Koble til Homey','Du bruker demomodus'))+
    menuButton('sharing','people','Del hjemmet','Sett opp den andre telefonen')+
    menuButton('install','phone','Huset på iPhone',installed?'Åpnet fra hjemskjermen':'Legg til på hjemskjermen')+
    (profile?menuButton('disconnect','unlink','Koble fra denne telefonen'):menuButton('reset','reload','Nullstill demo'))+
    '</div>'+(profile?'':note('Demoen lagres lokalt. Her kan du teste brytere uten å endre noe i Homey.'))+
    '<a class="plainLink" href="'+esc(new URL('../webapps/',import.meta.url).href)+'" target="_blank" rel="noopener noreferrer">Alle webapper</a>');
}
function roomAreas(lighting=false){
  check(isOwner(),'Bare administrator kan endre kartet.');
  const ready=board.blocks.some(b=>b.floors?.some(f=>f.rooms.length));
  sheet('roomAreas',lighting?'Lyskilder':'Romgrenser',ready?'<form id="areaForm"></form>':
    note('Legg til en plantegning og marker rommene i Oversikt hus først.')+
    button('manage','Rediger oppsett','sort','secondary'),'settings');
  if(ready)areaDraft=mountAreas($('#areaForm'),board.blocks,{
    lighting,showNames:homey.appearance(board.appearance).mapRoomNames,offline:!!issue
  });
}
async function zoneMoods(){
  check(isOwner(),'Bare administrator kan velge Moods for sonene.');
  const rev=board.rev;
  sheet('zoneLoading','Lys per sone','<p class="waiting">Henter soner og Moods …</p>','settings');
  let catalog;
  try{
    if(profile)catalog=await homey.catalog(profile,'zoneMoods');
    else{
      const {zones}=sampleRooms();
      catalog={zones,items:demo().moods.map(m=>({...m,zoneId:zones.find(z=>z.name===m.room)?.id}))};
    }
    check(board.rev===rev,'Oppsettet har endret seg. Åpne menyen på nytt.');
  }catch(e){
    sheet('zoneLoading','Lys per sone',note(e.message,'warn')+button('zoneMoods','Prøv igjen','reload','secondary'),'settings');
    return;
  }
  sheet('zoneMoods','Lys per sone','<form id="zoneMoodsForm"></form>','settings');
  zoneDraft=mountZoneMoods($('#zoneMoodsForm'),board,catalog);
}
function install(){
  sheet('install','Huset på iPhone',
    '<ol class="steps"><li>Åpne denne siden i <strong>Safari</strong> på iPhonen.</li><li>Trykk på <strong>Del</strong> '+i('share',17)+' og velg <strong>Legg til på Hjem-skjerm</strong>. Slå på «Åpne som nettapp» hvis valget vises.</li><li>Trykk <strong>Legg til</strong> og åpne Huset fra det nye ikonet.</li><li>Velg <strong>Koble til</strong> i appen og huk av for å huske telefonen.</li></ol>'+
    note('Du slipper daglig innlogging. Hvis appdata slettes eller nøkkelen tilbakekalles, må du koble til på nytt.','key')+
    button('copy','Kopier adressen','clipboard','secondary'),'settings');
}
function permissions(owner){
  return '<ul class="scopes"><li>Se og styre enheter</li><li>'+(owner?'Variabler (hovedvalget) og Vis variabler':'Vis variabler')+'</li>'+
   (owner?'<li>Se soner for å hente romnavn</li>':'')+
   '<li>'+(owner?'Se og starte Flows':'Starte Flows')+' for snarveier og musikk</li>'+
   '<li>Valgfritt for Moods – «'+(owner?'Vis Moods» og «':'')+'Still inn Moods»</li>'+
   '<li>Valgfritt for værvarsel – lesetilgang til plassering (homey.geolocation.readonly).</li>'+
   '<li>Valgfritt for Sonos – «Vis Flows» for å hente lister. Gruppering og direkte avspilling krever «Flows» (homey.flow), som også gir tilgang til å endre Flows.</li></ul>';
}
function share(){
  sheet('sharing','Del hjemmet',
   '<p>Gi hver telefon en egen nøkkel. Du kan da fjerne tilgangen for én av dem uten å påvirke den andre.</p>'+
   '<ol class="steps"><li>Koble til den første telefonen som <strong>Administrator</strong> og legg til enhetene dere ønsker.</li>'+
   '<li>Lag en ny nøkkel på <a href="https://my.homey.app/" target="_blank" rel="noopener noreferrer">my.homey.app</a> under <strong>Settings · API Keys</strong>. Gi den andre telefonen disse tilgangene.'+permissions(false)+'</li>'+
   '<li>Del kun appadressen. Legg Huset på hjemskjermen på den andre iPhonen. Åpne ikonet, velg <strong>Koble til · Medlem</strong> og fyll inn samme Homey-ID og den nye nøkkelen.</li></ol>'+
   note('Begge ser samme oppsett. Medlemmet trenger kun lesetilgang til variabler. Nøkkelen kan gi tilgang til flere enheter enn de som vises her.','shield')+
   button('share','Del appadressen','share','primary')+button('copy','Kopier adressen','clipboard','secondary'),'settings');
}
function connection(){
  sheet('connection','Tilkobling','<div class="menugroup"><div class="inforow">Tilgang <strong>'+(profile.owner?'Administrator':'Medlem')+'</strong></div><div class="inforow">Lagring <strong>'+(saved?'Denne telefonen':'Kun denne økten')+'</strong></div><div class="inforow">Oppsett <strong>Homey Pro</strong></div></div>'+
   (issue?note(issue,'warn'):'')+
   '<p>Oppsettet ligger i tekstvariabelen <strong>'+homey.variableName+'</strong> i Homey. Appen henter endringer mens den er åpen og når du kommer tilbake.</p>'+
   note('For å sperre en mistet telefon sletter du nøkkelen under Settings · API Keys i Homey.','key')+
   button('connect','Endre tilkobling','link','primary')+button('disconnect','Koble fra','unlink','secondary'),'settings');
}
function connectForm(){
  pending=null;
  const owner=profile?.owner??true;
  sheet('connect','Koble til Homey',
    (!installed?'<button class="installTip" type="button" data-do="install">'+i('phone',23)+'<span><strong>Bruk ikonet på iPhone</strong><small>Legg til på hjemskjermen før du kobler til. Vanlige faner husker ikke nøkkelen.</small></span>'+i('next',18)+'</button>':'')+
    '<form id="connectForm" autocomplete="off"><div class="segments"><button type="button" data-do="role" data-id="owner" aria-pressed="'+owner+'">Administrator</button><button type="button" data-do="role" data-id="member" aria-pressed="'+!owner+'">Medlem</button></div>'+
    '<p id="roleText" class="explain"></p>'+
    input('host','Homey-ID eller adresse',profile?.host||'',96,'required placeholder="ID fra Homey-appen" autocapitalize="none" spellcheck="false" autocorrect="off"')+
    '<p class="hint">I Homey-appen finner du ID-en under Mer · Innstillinger · Generelt.</p>'+
    '<label class="field">API-nøkkel<input type="password" name="token" required maxlength="2048" autocorrect="off" spellcheck="false" autocapitalize="none" autocomplete="off" placeholder="Lim inn nøkkelen for denne telefonen"></label>'+
    '<details '+(profile?'':'open')+'><summary>Lag en nøkkel med riktig tilgang</summary><p>Åpne <a href="https://my.homey.app/" target="_blank" rel="noopener noreferrer">my.homey.app</a> og velg <strong>Settings · API Keys · New API Key</strong>. Lag én per telefon. Velg bare disse rettighetene.</p><div id="rights"></div></details>'+
    input('nickname','Fornavn på denne telefonen (valgfritt)',profile?.nickname||'',18,'placeholder="Fornavn"')+
    (memorable?toggle('remember','Husk denne iPhonen',true)+note('Nøkkelen lagres kryptert i nettappen på denne telefonen. Del aldri nøkkelen eller bruk en nøkkel med full tilgang.','lock'):
    note('Her varer tilkoblingen til du laster siden på nytt. Åpne fra iPhone-hjemskjermen for å huske nøkkelen.','key'))+
    submit('Test og koble til')+
    '<details><summary>Hvis tilkoblingen feiler</summary><p>Du kan bruke den regionale HTTPS-adressen til din Homey Pro (remoteUrl) i ID-feltet. På hjemmenettet kan du også bruke Homeys lokale IP-adresse. Lokal IP virker bare når telefonen når hjemmenettet.</p></details></form>',
    profile?'connection':'');
  setRole(owner);
}
function setRole(owner){
  const form=$('#connectForm');
  form.dataset.role=owner?'owner':'member';
  form.querySelectorAll('[data-do="role"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===form.dataset.role)));
  $('#roleText').textContent=owner?'Sett opp hjemmet, legg til brytere og styr enhetene.':'Bruk oppsettet fra den første telefonen og styr enheter.';
  $('#rights').innerHTML=permissions(owner);
}
async function finishSetup(state,keep){
  if(keep)await remember(state.profile);
  else if(saved||installed)await forget();
  resetMusic();saved=keep;profile=state.profile;board=state.board;issue='';
  close();render();toast('Koblet til Homey Pro');
  if(profile.owner&&!board.blocks.some(b=>b.items?.length||b.music||b.floors?.length))settings();
}
async function tryConnection(data,owner){
  const c=homey.credentials(data.get('host'),data.get('token'),owner,data.get('nickname'));
  const keep=memorable&&data.has('remember');
  const result=await homey.connect(c);
  if(result.missing){
    pending={c,keep};
    sheet('initialize','Opprett felles oppsett',
      '<p>Kontakt med Homey Pro. Fant '+result.total+' støttede enheter.</p><p>Huset vil opprette tekstvariabelen <strong>'+homey.variableName+'</strong> under Logikk på Homey. Begge iPhonene leser menyen med brytere og snarveier derfra.</p>'+
      note('Du velger selv hvilke enheter dere vil se. Ingen brytere aktiveres ved tilkobling.','shield')+
      button('initialize','Opprett og velg innhold','plus','primary')+button('close','Avbryt','','secondary'));
  }else await finishSetup(result,keep);
}
function disconnect(){
  sheet('disconnect','Glem denne telefonen?',
    '<p>Fjerner tilkoblingen og den lagrede nøkkelen her. Det felles oppsettet og den andre telefonen påvirkes ikke.</p>'+
    note('Slett også nøkkelen i Homey hvis den ikke skal kunne brukes igjen.','key')+
    button('forget','Glem telefonen','unlink','danger')+button('close','Avbryt','','secondary'),'settings');
}
function rename(){
  sheet('rename','Navn på hjemmet','<form id="renameForm">'+input('name','Navn',board.name,24,'required')+submit('Lagre navn')+'</form>','settings');
}
function iconList(current,flow){
  return '<fieldset><legend>Symbol</legend><div class="icons">'+(flow?scenes:deviceIcons).map(name=>
    '<label title="'+symbolNames[name]+'"><input type="radio" name="icon" value="'+name+'" '+(name===current?'checked':'')+' aria-label="'+symbolNames[name]+'"><span>'+i(name,24)+'</span></label>').join('')+'</div></fieldset>';
}
function edit(t){
  check(isOwner(),'Bare administrator kan redigere.');
  editBack=screen==='list'?'editSection':screen==='manage'?'manage':'deviceInfo';
  const flow=t&&shortcut(t),mood=t?.kind==='mood';
  sheet('edit',t?(flow?'Rediger Flow':mood?'Rediger Mood':'Rediger enhet'):'Ny demobryter',
    '<form id="editForm">'+(!t?note('Denne bryteren finnes bare i demoen. For å legge til en ekte bryter, koble til Homey.'):'')+
    input('name','Navn',t?.name||'',60,'required placeholder="'+(flow?'Navn på snarvei':'For eksempel Leselys')+'"')+
    (flow?'':input('room','Rom',t?.room||roomFilters.get(activeId)||'',36,'required list="rooms" placeholder="Velg eller skriv et nytt rom"')+
    '<datalist id="rooms">'+rooms(itemsFor('devices')).map(r=>opt(r,r,false)).join('')+'</datalist>')+
    (mood?sections.tonePicker(t.tone):iconList(t?.icon||'bulb',flow))+(!t?toggle('dim','Kan dimmes',false):'')+
    (t?.kind!=='sensor'?toggle('confirm','Be om bekreftelse før bruk',!!t?.confirm):'')+
    submit(t?'Lagre endringer':'Legg til bryter')+
    (t?button('remove','Fjern fra seksjonen','bin','deleteLink'):'')+'</form>',editBack,t?.id||'');
}
function deviceInfo(){
  const groups=board.blocks.filter(b=>b.type==='devices'&&b.items.length);
  sheet('deviceInfo','Enhetsdetaljer',groups.map(b=>
    (groups.length>1?'<h3>'+esc(b.name)+'</h3>':'')+'<div class="menugroup" data-block="'+b.id+'">'+b.items.map(t=>
    '<button class="menu" data-do="detail" data-id="'+esc(t.id)+'">'+symbol(t,true)+'<span>'+esc(t.name)+
    '<small>'+esc(t.room+' · '+status(t))+'</small></span>'+i('next',17)+'</button>').join('')+'</div>').join(''),'settings');
}
function paintMedia(){
  music.paintCovers(profile,board.blocks,screen==='detail'?byId(target)?.media:null);
}
const holdingDevice=bindDeviceHold($('#content'),(block,id)=>{
  if(busy||dialog.open||blockFor(block)?.type!=='devices')return;
  activeId=block;
  const t=byId(id);
  if(!t)return;
  detail(t,true);
  refresh();
});
function detail(t,quick=screen==='detail'&&!!$('#deviceQuick')){
  const controls=t.kind==='switch'&&t.available!==false&&!issue;
  const brightness=controls&&t.dim!==undefined&&t.on===true;
  const level=Math.round((t.dim??.5)*100);
  const live=t.available!==false&&!issue;
  const readings=live?[
    ['Temperatur',t.kind==='switch'?t.temp:null,' °C'],
    ['Luftfuktighet',t.humidity,' %'],['Effekt',t.watts,' W'],['Batteri',t.battery,' %']
  ].filter(([,v])=>Number.isFinite(v)).map(([label,v,u])=>'<div><span>'+label+'</span><b>'+fmt.format(v)+u+'</b></div>').join(''):'';
  const card=
    '<div class="statusLine">'+symbol(t)+'<span><strong>'+esc(t.room)+'</strong><small>'+esc(status(t))+'</small></span>'+
    (controls&&t.on!=null?button('toggle',t.on?'Slå av':'Slå på','power','text','data-id="'+esc(t.id)+'"'):'')+'</div>'+
    (live&&t.media&&(t.on!==false||t.media.playing)?music.devicePlayer(t.media,t.icon):'')+
    (t.kind==='button'&&t.available!==false&&!issue?button('run','Trykk på knappen','bolt','primary','data-id="'+esc(t.id)+'"'):'')+
    (brightness?'<form id="dimForm" class="dimmer"><label for="level">Lysstyrke <output id="amount">'+level+' %</output></label><div>'+i('dim',22)+'<input id="level" name="level" type="range" min="1" max="100" value="'+Math.max(1,level)+'">'+i('sun',23)+'</div>'+submit('Sett lysstyrke')+'</form>':'')+
    (controls&&t.on==null?note('Homey rapporterer ingen av/på-status.')+button('setOn','Slå på','power','secondary')+button('setOff','Slå av','power','secondary'):'')+
    (controls&&t.dim!==undefined&&t.on===false?note('Slå på lyset for å justere lysstyrken.','bulb'):'')+
    (readings?'<div class="deviceReadings">'+readings+'</div>':'');
  sheet('detail',t.name,quick?'<div id="deviceQuick">'+card+'</div>':card+
    (isOwner()?button('edit','Rediger enhet','edit','secondary','data-id="'+esc(t.id)+'"'):'')+
    (profile?button('refresh','Oppdater status','reload','secondary'):''),quick?'':'deviceInfo',t.id);
  paintMedia();
}
async function pauseDevice(element,confirmed){
  const t=byId(target);
  check(screen==='detail'&&!issue&&formRev===board.rev&&profile&&t?.available&&t.media?.playing&&t.media.can.toggle,
    'Avspilling er ikke tilgjengelig. Oppdater status.');
  if(t.confirm&&!confirmed){
    element.dataset.do='confirmPause';element.textContent='Bekreft pause';return;
  }
  element.disabled=true;element.setAttribute('aria-busy','true');
  try{
    await homey.pauseDevice(profile,activeId,board.rev,t);
    await wait(330);
    refreshPlayer(profile);
  }finally{
    await refresh(true);
    if(element.isConnected){
      element.disabled=false;element.removeAttribute('aria-busy');
      if(confirmed)detail(byId(target));
    }
  }
}
function manage(reveal=''){
  check(isOwner(),'Bare administrator kan redigere.');
  order=sections.startOrder(board);
  sheet('manage','Rediger oppsett',button('addSection','Legg til seksjon','plus','secondary addSection')+
    '<p class="hint">Bruk pilene for å flytte seksjoner. Trykk på navnet for å flytte kortene i en seksjon.</p>'+
    '<div id="ordered"></div><div class="stickyActions">'+button('order','Lagre rekkefølge','done','primary')+'</div>','settings');
  renderOrder();
  const el=reveal&&$('#ordered [data-block="'+reveal+'"] .editSection');
  if(el){el.scrollIntoView({block:'nearest'});el.focus({preventScroll:true})}
}
async function addSection(data){
  check(isOwner()&&screen==='addSection'&&formRev===board.rev,'Oppsettet er endret. Åpne det på nytt.');
  const type=data.get('type'),name=data.get('name').trim();
  check(Object.hasOwn(homey.sectionNames,type)&&name&&name.length<=40,'Velg en type og gi seksjonen et navn.');
  const id='s_'+crypto.randomUUID();
  const size=data.get('size');
  const block={id,type,name,...(size?{size}:{}),...(type==='music'?{music:null}:type==='house'?{floors:[]}:{items:[]})};
  if(type==='devices'&&!data.has('showZoneFilter'))block.showZoneFilter=false;
  await saveBoard({...board,blocks:[...board.blocks,block]});
  activeId=id;
  manage(id);
}
function editSection(){
  guardDraft();
  const b=blockFor();
  check(isOwner()&&b,'Åpne oppsettet på nytt.');
  if(b.type==='house')return editHouse(b);
  return b.type==='music'?editMusic():selectItems(b);
}
async function editHouse(block){
  const rev=board.rev;
  sheet('houseLoading','Oversikt hus','<p class="waiting">Henter rom, sensorer og lys …</p>','manage');
  let catalog,warning='';
  try{catalog=profile?await homey.floorCatalog(profile):sampleRooms()}
  catch(e){catalog=houseCatalog({},null);warning=note(e.message,'warn')}
  check(rev===board.rev&&screen==='houseLoading','Åpne oppsettet på nytt.');
  sheet('houseEdit','Rediger husoversikt',warning+'<form id="houseForm">'+
    '<div id="houseSettings">'+sections.nameField(block)+sections.sizeField(block)+'</div>'+
    '<div id="floorEditor"></div></form>','manage');
  houseDraft=mountHouse($('#houseForm'),block,catalog,!profile,error);
}
async function saveHouse(data){
  check(isOwner()&&screen==='houseEdit'&&houseDraft&&formRev===board.rev,'Oppsettet er endret. Åpne det på nytt.');
  const block=houseDraft.build(data);
  await saveBoard(replaceBlock(block));
  manage(block.id);
}
function removeSection(){
  if(screen==='manage')guardDraft();
  check(isOwner()&&blockFor()&&formRev===board.rev,'Oppsettet er endret. Åpne det på nytt.');
  const back=screen==='manage'?'manage':'editSection';
  const message=blockFor().type==='house'?'Seksjonen, plantegningene og rommarkørene slettes fra begge telefonene. Lys og sensorer i Homey beholdes.':
    'Seksjonen og kortene i den fjernes fra dashboardet på begge telefonene. Andre seksjoner og innholdet i Homey beholdes.';
  sheet('removeSection','Slett «'+blockFor().name+'»?',
    '<p>'+message+'</p>'+button('deleteSection','Slett seksjon','bin','danger')+button(back,'Avbryt','','secondary'),back);
}
async function deleteSection(){
  check(screen==='removeSection'&&blockFor()&&formRev===board.rev,'Oppsettet er endret. Åpne det på nytt.');
  await saveBoard({...board,blocks:board.blocks.filter(b=>b.id!==activeId)});
  roomFilters.delete(activeId);lastLists.delete(activeId);
  manage();
}
function renderOrder(){
  $('#ordered').innerHTML=sections.orderRows(board,order);
  $('[data-do="order"]').disabled=!sections.orderChanged(order);
  $('[data-do="order"]').parentElement.hidden=!sections.orderChanged(order);
}
function guardDraft(){
  if(screen==='manage')check(!sections.orderChanged(order),'Lagre rekkefølgen før du går videre.');
  if(screen==='list')check(!sections.selectionChanged(picker),'Lagre valgene før du redigerer et kort.');
  if(['list','manage','edit','removeSection','remove'].includes(screen))check(formRev===board.rev,'Oppsettet er endret. Åpne menyen på nytt.');
}
async function selectItems(block){
  check(isOwner(),'Bare administrator kan redigere oppsettet.');
  const rev=board.rev,back='manage',key=block.type,title=sections.names[key];
  const opening='<p class="waiting">Henter '+title.toLocaleLowerCase('nb')+' …</p>';
  sheet('listLoading',title,opening,back);
  let result,warning='';
  if(profile){
    try{
      result=await homey.catalog(profile,key);
      if(result.noFlows)warning=note('Kunne ikke hente Flows. Sjekk «Vis Flows» i Homey.','warn');
      else if(result.noZones)warning=note('Romnavn mangler. Sjekk «Vis soner» i Homey.','warn');
    }catch(e){
      result={items:[]};warning=note(e.message,'warn');
    }
  }else{
    const samples=demo();
    samples.tiles.push({id:'demo_button',kind:'button',name:'Lys Av',icon:'bulb',room:'Hjem'});
    samples.tiles.push({id:'a_demo',kind:'advancedflow',name:'Lys på kjøkkenet',icon:'bulb',room:'',confirm:true});
    const items=homey.originalBlocks(samples).find(b=>b.type===key).items;
    for(const t of itemsFor(key)){
      const sample=items.find(x=>x.id===t.id);
      if(!sample)items.push({...t});
      else if(key==='devices')Object.assign(sample,{on:t.on,dim:t.dim,temp:t.temp});
    }
    result={items};
  }
  if(screen!=='listLoading')return;
  check(rev===board.rev,'Oppsettet er endret. Åpne menyen på nytt.');
  picker=sections.selection(block,result);
  const description=key==='flows'?'Velg Flows som kan startes manuelt. Du kan fjerne avkryssingen uten å endre valgene under Musikk.':
    key==='moods'?'Velg stemninger fra Homey. Et trykk på flisen aktiverer stemningen.':'Velg brytere, trykknapper og sensorer som skal vises i Huset.';
  sheet('list','Rediger '+(key==='devices'?'enheter':title),sections.nameField(block)+sections.sizeField(block)+sections.zoneFilterField(block)+warning+'<p class="hint">'+description+'</p>'+
    '<label class="search pickerSearch">'+i('search',20)+'<input type="search" id="search" placeholder="Søk etter navn eller rom" aria-label="Søk etter navn eller rom"></label>'+
    '<div class="pickTools">'+button('onlyChosen','Vis valgte','','text','aria-pressed="false"')+
    button('clearSelection','Fjern alle valg','','text')+'</div>'+
    '<div id="options"></div>'+(!profile&&key==='devices'?button('new','Ny demobryter','plus','secondary'):'')+
    sections.removeButton()+'<div class="stickyActions"><small id="pickSummary" role="status"></small>'+button('import','Lagre valg','','primary','disabled')+'</div>',back);
  formRev=rev;renderPicker();
}
function renderPicker(){
  $('#options').innerHTML=sections.pickerRows(picker,$('#search').value);
  const filter=$('[data-do="onlyChosen"]');
  filter.setAttribute('aria-pressed',String(picker.onlyChosen));
  filter.textContent=picker.onlyChosen?'Vis alle':'Vis valgte';
  countPicked();
}
function countPicked(){
  const count=picker.chosen.size;
  $('[data-do="clearSelection"]').disabled=!count;
  $('[data-do="import"]').disabled=!picker.title.trim()||!sections.selectionChanged(picker);
  $('#pickSummary').textContent=count?count+' valgt for begge telefonene':'Ingen valgt · seksjonen skjules';
}
async function saveSelection(){
  check(screen==='list'&&picker.id===activeId&&sections.selectionChanged(picker));
  const block=blockFor(),name=picker.title.trim();
  check(block&&formRev===board.rev,'Oppsettet er endret. Åpne redigering på nytt.');
  check(name&&name.length<=40,'Gi seksjonen et navn.');
  const items=picker.items.filter(t=>picker.chosen.has(t.id)).map(t=>({...(byId(t.id)||t)}));
  const next={...block,name,items,size:picker.size||undefined};
  if(block.type==='devices')next.showZoneFilter=picker.showZoneFilter?undefined:false;
  await saveBoard(replaceBlock(next));
  roomFilters.delete(block.id);
  manage(block.id);
}
async function saveCard(items){
  await saveBoard(replaceBlock({...blockFor(),items}));
  roomFilters.delete(activeId);
  if(editBack==='editSection'){formRev=board.rev;return editSection()}
  if(editBack==='manage')return manage(activeId);
  close();
}
async function saveEdit(data){
  const original=target?byId(target):null;
  check(!target||original,'Kortet finnes ikke lenger.');
  const t=original?{...original}:{id:'test_'+crypto.randomUUID(),kind:'switch',on:false,...(data.has('dim')?{dim:.7}:{})};
  t.name=data.get('name').trim();t.room=shortcut(t)?'':data.get('room').trim();t.confirm=data.has('confirm');
  if(t.kind==='mood')t.tone=data.get('tone');
  else t.icon=data.get('icon');
  check(t.name&&(shortcut(t)||t.room)&&(t.kind==='mood'?Object.hasOwn(homey.moodTones,t.tone):Object.hasOwn(symbolNames,t.icon)),'Fyll ut alle feltene.');
  const items=blockFor().items;
  return saveCard(original?items.map(item=>item.id===t.id?t:item):[...items,t]);
}
async function editMusic(){
  check(isOwner(),'Bare administrator kan endre musikkoppsettet.');
  const rev=board.rev,back='manage',block=player();
  sheet('musicLoading','Rediger musikk','<p class="waiting">Henter høyttalere og Flows …</p>',back);
  const options=profile?await homey.catalog(profile):music.demoCatalog;
  if(screen!=='musicLoading')return;
  check(rev===board.rev,'Oppsettet er endret. Åpne musikk på nytt.');
  sheet('musicEdit','Rediger musikk',music.editor(block.music,options,!profile,block.name,sections.sizeField(block))+sections.removeButton(),back);
  musicDraft=music.mountEditor(block.music,options,discoverSonos);
}
function discoverSonos(speaker,query){
  return profile?homey.getSonos(profile,speaker,query):music.demoSonos();
}
function showSpeakers(options){
  const [main='']=homey.speakerIds(blockFor().music,profile,activeId);
  sheet('speakers','Høyttalere',music.speakerSheet(blockFor().music,options,main,isOwner(),!!profile?.outputs?.[activeId]));
  speakerDraft={options,main,levels:mountSpeakerLevels($('#speakerForm'),options,changeSpeakerVolume)};
  if(issue)speakerDraft.levels.sync(null,true);
}
function changeSpeakerVolume(speaker,value,from){
  return perform(async()=>{
    const {options}=speakerContext();
    check(!issue&&options.includes(speaker)&&speaker.canAdjust,'Volumstyring er ikke tilgjengelig.');
    check(speaker.volume===from,'Volumet har endret seg. Juster fra det nye nivået.');
    const connection=profile;
    if(connection){
      try{await homey.setSpeakerVolume(connection,player(),speaker.id,value,from)}
      catch(e){await refresh(true);throw e}
      applyVolumes(new Map([[speaker.id,value]]));
      refreshPlayer(connection);
    }else{
      await music.setDemoLevel(blockFor(),value,speaker.id);
      storeDemo(board);render();
    }
    speaker.volume=value;
  });
}
async function chooseSpeakers(){
  check(blockFor().music,'Velg innhold for spilleren i Rediger oppsett først.');
  const rev=board.rev;
  sheet('speakerLoading','Høyttalere','<p class="waiting">Henter høyttalere …</p>');
  const options=profile?await homey.speakerCatalog(profile):music.demoSpeakers(blockFor());
  check(rev===board.rev,'Oppsettet er endret. Åpne Høyttalere på nytt.');
  showSpeakers(options);
}
function speakerContext(){
  check(screen==='speakers'&&speakerDraft&&formRev===board.rev,'Åpne Høyttalere på nytt.');
  return speakerDraft;
}
// Save the selection separately from issuing any physical Sonos command.
// The owner updates the shared player. A member can keep a local selection.
async function saveOutputs(ids){
  const {options}=speakerContext();
  if(isOwner()){
    check(ids);
    await saveMusic(music.withSpeakers(blockFor().music,ids,options),true);
  }else{
    const next={...profile,outputs:{...profile.outputs}};
    if(ids)next.outputs[activeId]=ids;else delete next.outputs[activeId];
    const current=await homey.read(next);
    check(current.rev===board.rev,'Oppsettet er endret. Oppdater og prøv på nytt.');
    if(saved)await remember(next);
    profile=next;board=current;issue='';render();
  }
  formRev=board.rev;
}
async function changePrimary(id){
  const {options,main}=speakerContext();
  if(id===main)return;
  try{
    check(id===null?!isOwner():id?options.some(s=>s.id===id&&s.available):
      isOwner()&&(blockFor().music.lists.length||Object.keys(blockFor().music.controls).length),'Velg en tilgjengelig høyttaler.');
    await saveOutputs(id===null?null:id?[id]:[]);
    if(screen!=='speakers')return;
    lastLists.delete(activeId);render();showSpeakers(options);
    $('#speakerForm [name=mainOutput]')?.focus({preventScroll:true});
  }catch(e){
    const select=$('#speakerForm [name=mainOutput]');
    if(select)select.value=main;
    throw e;
  }
}
async function addSpeaker(id,button){
  const {options,main}=speakerContext();
  const leader=options.find(s=>s.id===main),speaker=options.find(s=>s.id===id);
  check(main!==id&&leader?.available&&leader.sonos&&speaker?.available&&speaker.sonos&&
    $('#speakerForm [name=mainOutput]').value===main,'Velg to tilgjengelige Sonos-høyttalere.');
  const ids=homey.speakerIds(blockFor().music,profile,activeId);
  check(ids[0]===main,'Hovedhøyttaleren er endret. Åpne Høyttalere på nytt.');
  const row=button.closest('.speakerEntry');
  button.disabled=true;button.setAttribute('aria-busy','true');button.textContent='Legger til';
  let joined=false;
  try{
    // Never replay the join commands for rooms that were added earlier.
    if(profile&&!await music.joinSpeaker(row,()=>homey.prepareSpeakers(profile,formRev,[main,id])))return;
    joined=true;
    if(!ids.includes(id))await saveOutputs([...ids,id]);
  }catch(e){
    if(joined&&profile)throw new Error(speaker.name+' ble lagt til i Sonos, men Huset fikk ikke lagret valget. '+e.message);
    joined=false;
    throw e;
  }finally{
    button.removeAttribute('aria-busy');
    button.disabled=joined;button.classList.toggle('joined',joined);
    button.textContent=joined?'Lagt til':'Legg til i gruppe';
  }
}
function playlists(){
  const lastList=lastLists.get(activeId);
  const native=music.hasSonos(blockFor());
  check(native||blockFor().music?.lists.length,'Ingen spillelister lagt til.');
  const body=native?music.sonosSheet(blockFor(),!profile):music.listSheet(blockFor().music,lastList);
  sheet('playlists','Spillelister',body);
  if(native)library=music.mountSonos({...blockFor().music,speaker:music.activeIds(blockFor())[0]},lastList,isOwner(),discoverSonos);
}
async function sonosChoice(key,pin){
  const entry=library?.get(key);
  check(screen==='playlists'&&entry&&formRev===board.rev&&music.hasSonos(blockFor()),'Spillelistene er endret. Åpne dem på nytt.');
  check(!issue,'Oppdater status og prøv igjen.');
  if(pin){
    check(isOwner(),'Bare administrator kan feste lister.');
    const pins=blockFor().music.pins||[],remove=pins.includes(key);
    const next=remove?pins.filter(id=>id!==key):[...pins,key];
    const config=homey.musicLayout({...blockFor().music,pins:next});
    await saveBoard(replaceBlock({...blockFor(),music:config}));
    formRev=board.rev;
    library.updatePins(next);
    toast(remove?'Fjernet fra festede lister':'Festet i Huset');
    return;
  }
  const connection=profile;
  if(connection){
    try{await homey.playSonos(connection,player(),entry)}
    catch(e){await refresh(true);throw e}
  }
  else{
    music.demoCommand(blockFor(),'sonos',entry.index);
    storeDemo(board);
  }
  lastLists.set(activeId,{key,name:entry.name});
  close();render();
  if(!connection)toast(entry.name+' · Demo');
  if(connection)refreshPlayer(connection);
}
function refreshPlayer(connection){
  for(const delay of [600,2400])setTimeout(()=>{if(connection===profile)refresh()},delay);
}

// A speaker can appear in several music sections. Keep their displayed
// averages consistent until Homey supplies the next device snapshot.
function applyVolumes(levels){
  for(const {media} of board.blocks){
    if(!media?.targets?.some(t=>levels.has(t.id)))continue;
    for(const t of media.targets)if(levels.has(t.id))t.volume=levels.get(t.id);
    media.volume=averageVolume(media.targets.map(t=>t.volume));
  }
  render();
}
function volumeContext(id){
  const {media}=blockFor(id)||{};
  return !!media&&Number.isFinite(media.volume)&&media.can?.volume!==false&&!issue;
}
function syncVolume(){
  if(!masterFader)return;
  const {id,control,current}=masterFader;
  if(!current())return control.destroy();
  const button=$('main .music[data-block="'+id+'"] .volumeOpen');
  control.sync(button,blockFor(id).media.volume);
}
async function changeMasterVolume(id,value,current){
  if(!current()||value===blockFor(id).media.volume)return;
  const connection=profile;
  if(!connection){
    await music.setDemoLevel(blockFor(id),value);
    storeDemo(board);render();return;
  }
  let levels;
  try{levels=await homey.setVolume(connection,player(id),value,current)}
  catch(e){await refresh(true);throw e}
  if(!levels||!current())return;
  applyVolumes(levels);
  refreshPlayer(connection);
}
function showVolume(button){
  const id=activeId,connection=profile,rev=board.rev;
  check(volumeContext(id),'Volum er ikke tilgjengelig.');
  masterFader?.control.destroy();
  const b=blockFor(id),ids=music.activeIds(b);
  const current=()=>profile===connection&&rev===board.rev&&volumeContext(id)&&
    JSON.stringify(music.activeIds(blockFor(id)))===JSON.stringify(ids);
  const label=ids.length>1?'Gruppevolum':'Volum for '+b.media.name;
  const control=openVolumeFader(button,{
    label,level:b.media.volume,delay:500,
    commit:value=>perform(()=>changeMasterVolume(id,value,current)),
    onClose(){masterFader=null}
  });
  masterFader={id,control,current};
}
async function saveMusic(config,keepOpen=false,name=config?.name){
  check(isOwner()&&formRev===board.rev,'Oppsettet er endret. Åpne seksjonen på nytt.');
  const current=blockFor();
  check(current?.type==='music'&&name,'Gi musikkseksjonen et navn.');
  const next={...current,name,music:config};
  if(screen==='musicEdit')next.size=$('#musicForm [name=size]').value;
  if(!config?.speaker||current.music?.speaker!==config.speaker)next.media=null;
  if(!profile)music.withDemoMusic(next);
  await saveBoard(replaceBlock(next));
  if(profile)await refresh(true);
  if(!keepOpen){
    lastLists.delete(current.id);musicDraft=null;
    manage(current.id);
  }
}
async function runMusic(key,id){
  check(!issue&&blockFor()?.music,'Oppdater status og prøv igjen.');
  const list=blockFor().music.lists.find(x=>x.id===id);
  const volume=key==='up'||key==='down';
  check(key==='list'?list:homey.musicButtons.includes(key)&&(blockFor().music.controls[key]||blockFor().media?.can?.[key]),'Velg en spilleliste eller koble til en knapp.');
  if(!profile){
    await music.demoCommand(blockFor(),key,id);
    if(list)lastLists.set(activeId,id);
    storeDemo(board);render();
    if(!volume)toast((list?.name||'Avspilling')+' · Demo');
    return;
  }
  const connection=profile;
  const block=blockFor();
  if(volume&&!block.music.controls[key]&&music.activeIds(block).length>1){
    const value=Math.min(100,Math.max(0,block.media.volume+(key==='up'?5:-5)));
    return changeMasterVolume(block.id,value,()=>profile===connection&&blockFor(block.id)===block&&volumeContext(block.id));
  }
  try{
    await homey.musicCommand(connection,player(),key,id);
    if(list)lastLists.set(activeId,id);
  }catch(e){
    await refresh(true);throw e;
  }
  render();
  refreshPlayer(connection);
}

async function submitForm(form){
  const data=new FormData(form);
  switch(form.id){
    case 'connectForm':return tryConnection(data,form.dataset.role==='owner');
    case 'editForm':return saveEdit(data);
    case 'sectionForm':return addSection(data);
    case 'houseForm':return saveHouse(data);
    case 'areaForm':{
      check(screen==='roomAreas'&&areaDraft&&formRev===board.rev,'Oppsettet er endret. Åpne kartinnstillingene på nytt.');
      await saveBoard({...board,blocks:areaDraft(board.blocks)});
      close();toast('Kartet er lagret');return;
    }
    case 'musicForm':return saveMusic(musicDraft(data),false,data.get('title').trim());
    case 'zoneMoodsForm':{
      check(screen==='zoneMoods'&&zoneDraft,'Åpne Lys per sone på nytt.');
      const choices=zoneDraft();
      await saveBoard({...board,zoneMoods:choices.length?choices:undefined});
      close();toast('Lys per sone er lagret');return;
    }
    case 'appearanceForm':{
      const appearance={compact:data.get('style')==='compact',headings:data.has('headings'),welcome:data.has('welcome'),
        mapRoomNames:data.has('mapRoomNames')};
      await saveBoard({...board,appearance});close();toast('Utseende lagret');return;
    }
    case 'renameForm':{
      const name=data.get('name').trim();check(name,'Skriv inn et navn.');
      await saveBoard({...board,name});close();toast('Navn lagret');return;
    }
    case 'dimForm':return runAction(byId(target),Number(data.get('level'))/100);
  }
}
function openFullPlan(){
  const block=blockFor();
  check(block?.floors?.length,'Åpne husoversikten på nytt.');
  sheet('houseFull',block.name,'<div class="houseView enlarged" data-block="'+block.id+'"></div>');
  mountHouseViews();
}
function openRoom(back){
  const room=house.roomDetails(blockFor(),!!issue);
  check(room,'Velg rommet på nytt.');
  const body='<div class="roomStats" data-block="'+activeId+'"'+(back==='houseFull'?' data-enlarged':'')+'>'+room.html+'</div>';
  sheet('houseRoom',room.name,body,'',back);
  mountHouseViews();
}
function refreshRoom(){
  const room=house.roomDetails(blockFor(),!!issue);
  if(!room)return close();
  const root=dialog.querySelector('.roomStats'),scroll=dialog.scrollTop;
  const focus=root.contains(document.activeElement)?document.activeElement.dataset.id:null;
  root.innerHTML=room.html;
  if(focus)Array.from(root.querySelectorAll('.roomLight')).find(b=>b.dataset.id===focus)?.focus({preventScroll:true});
  dialog.scrollTop=scroll;
}
async function dispatch(action,id,element){
  switch(action){
    case 'close':return close();
    case 'settings':return settings();
    case 'roomAreas':return roomAreas();
    case 'lightSources':return roomAreas(true);
    case 'zoneMoods':return zoneMoods();
    case 'forecast':return sheet('forecast','Værvarsel',weatherDetails());
    case 'appearance':{
      check(isOwner(),'Bare administrator kan endre utseendet.');
      return sheet('appearance','Appearance',sections.appearanceForm(board),'settings');
    }
    case 'addSection':
      guardDraft();
      return sheet('addSection','Legg til seksjon',sections.newForm(),'manage');
    case 'editSection':return editSection();
    case 'houseFull':return openFullPlan();
    case 'houseRoom':return openRoom(screen==='houseFull'?'houseFull':'map');
    case 'removeSection':return removeSection();
    case 'deleteSection':return deleteSection();
    case 'playlists':return playlists();
    case 'speakers':return chooseSpeakers();
    case 'sharedSpeakers':return changePrimary(null);
    case 'joinSpeaker':return addSpeaker(id,element);
    case 'sonosPlay':return sonosChoice(id,false);
    case 'sonosPin':return sonosChoice(id,true);
    case 'musicList':{
      check(screen==='playlists'&&formRev===board.rev,'Spillelistene er endret. Åpne dem på nytt.');
      close();return runMusic('list',id);
    }
    case 'musicCmd':{
      if(id!=='up'&&id!=='down')return runMusic(id);
      element.setAttribute('aria-busy','true');element.disabled=true;
      try{await runMusic(id)}
      finally{element.removeAttribute('aria-busy');element.disabled=false}
      return;
    }
    case 'volume':return showVolume(element);
    case 'install':return install();
    case 'sharing':return share();
    case 'connection':return connection();
    case 'connect':return connectForm();
    case 'role':return setRole(id==='owner');
    case 'initialize':{
      const state=await homey.initialize(pending.c);
      return finishSetup(state,pending.keep);
    }
    case 'disconnect':return disconnect();
    case 'forget':{
      await forget();resetMusic();profile=null;issue='';saved=false;board=demoBoard(getDemo());close();render();toast('Telefonen er koblet fra');return;
    }
    case 'copy':
    case 'share':{
      const url=new URL('./',import.meta.url).href;
      if(action==='share'&&navigator.share){await navigator.share({url,title:'Huset'});return}
      if(navigator.clipboard){
        try{await navigator.clipboard.writeText(url);toast('Adressen er kopiert');return}catch{}
      }
      sheet('copy','Kopier adressen',input('url','Appadresse',url,500,'readonly'),'sharing');
      $('input[name=url]').select();return;
    }
    case 'reset':return sheet('reset','Nullstill demo?', '<p>Dine lokale demoendringer fjernes. Ingen enheter på Homey endres.</p>'+button('restore','Nullstill demo','reload','danger')+button('close','Avbryt','','secondary'),'settings');
    case 'restore':resetMusic();board=demoBoard(demo());storeDemo(board);close();render();toast('Demo nullstilt');return;
    case 'rename':return rename();
    case 'manage':
      if(screen==='houseEdit'&&houseDraft?.back())return;
      return manage();
    case 'edit':guardDraft();check(byId(id),'Kortet finnes ikke lenger.');return edit(byId(id));
    case 'new':guardDraft();check(!profile);return edit();
    case 'deviceInfo':return deviceInfo();
    case 'detail':return detail(byId(id));
    case 'pauseDevice':case 'confirmPause':return pauseDevice(element,action==='confirmPause');
    case 'onlyChosen':picker.onlyChosen=!picker.onlyChosen;return renderPicker();
    case 'clearSelection':picker.chosen.clear();picker.onlyChosen=false;return renderPicker();
    case 'import':return saveSelection();
    case 'expandSection':{
      if(order.open.has(id))order.open.delete(id);else order.open.add(id);
      renderOrder();
      $('[data-do="expandSection"][data-id="'+id+'"]')?.focus({preventScroll:true});
      return;
    }
    case 'up':
    case 'down':{
      const key=element.dataset.group;
      sections.move(order,key,id,action==='up'?-1:1);
      renderOrder();
      const moved=$('[data-group="'+key+'"][data-id="'+id+'"]');
      moved?.parentElement.scrollIntoView({block:'nearest'});
      moved?.parentElement.querySelector('[data-do="'+action+'"]:enabled')?.focus({preventScroll:true});
      return;
    }
    case 'order':{
      check(screen==='manage'&&formRev===board.rev,'Oppsettet er endret. Åpne redigering på nytt.');
      await saveBoard(sections.applyOrder(board,order));close();toast('Rekkefølge lagret');return;
    }
    case 'remove':{
      check(formRev===board.rev,'Oppsettet er endret. Åpne redigering på nytt.');
      const item=byId(target);check(item,'Kortet er fjernet.');
      return sheet('remove','Fjern '+item.name+'?','<p>Kortet fjernes bare fra «'+esc(blockFor().name)+'». Andre seksjoner og innholdet i Homey beholdes.</p>'+button('removeNow','Fjern kort','bin','danger')+button('close','Avbryt','','secondary'),'',target);
    }
    case 'removeNow':{
      check(byId(target),'Kortet er fjernet.');
      return saveCard(blockFor().items.filter(x=>x.id!==target));
    }
    case 'room':{
      roomFilters.set(activeId,element.dataset.room);render();
      $('[data-block="'+activeId+'"] .chip[aria-pressed="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'});return;
    }
    case 'run':return runAction(byId(id));
    case 'roomPower':return mapAction(element,false);
    case 'houseLight':{
      const light=roomLight(id,element.dataset.zone);
      check(light,'Lyset er ikke tilgjengelig. Oppdater og prøv igjen.');
      return runAction(light,!light.on);
    }
    case 'toggle':{
      const t=byId(id);
      check(t?.kind==='switch'&&typeof t.on==='boolean','Oppdater status før du fortsetter.');
      return runAction(t,!t.on);
    }
    case 'setOn':case 'setOff':return runAction(byId(target),action==='setOn');
    case 'confirm':{
      check(confirmAction?.rev===board.rev,'Oppsettet ble endret. Åpne kortet igjen.');
      const {id:confirmedId,zoneId,value}=confirmAction;
      return runAction(zoneId?roomLight(confirmedId,zoneId):byId(confirmedId),value,true);
    }
    case 'refresh':await refresh(true);if(!issue)toast('Oppdatert');return;
  }
}
async function perform(action){
  if(busy)return;
  if($('#formError'))$('#formError').hidden=true;
  seq++;reading=false;setBusy(true);
  try{await action()}
  catch(e){if(e.name!=='AbortError')error(e.message||'Noe gikk galt. Prøv igjen.')}
  finally{setBusy(false)}
}
document.addEventListener('roomdim',event=>{
  const pin=event.target.closest('[data-do="roomPower"]');
  if(!pin||dialog.open&&screen!=='houseFull')return;
  perform(()=>{
    activeId=pin.closest('[data-block]').dataset.block;
    return mapAction(pin,true);
  });
});
document.addEventListener('click',event=>{
  const b=event.target.closest('button[data-do]');
  if(!b||b.disabled)return;
  event.preventDefault();
  perform(()=>{
    const root=b.closest('[data-block]');
    if(root)activeId=root.dataset.block;
    return dispatch(b.dataset.do,b.dataset.id,b);
  });
});
dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close()});
dialog.addEventListener('click',e=>{
  if(e.target!==dialog||busy)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
});
dialog.addEventListener('submit',e=>{e.preventDefault();perform(()=>submitForm(e.target))});
dialog.addEventListener('change',e=>{
  if(screen==='roomDimmer'&&e.target.name==='roomLevel'){
    const slider=e.target;
    slider.disabled=true;
    perform(()=>changeRoomLights(dimRoom,Number(slider.value)/100)).finally(()=>slider.disabled=false);
  }
  if(screen==='list'&&e.target.name==='size'){picker.size=e.target.value;countPicked()}
  if(screen==='list'&&e.target.name==='showZoneFilter'){picker.showZoneFilter=e.target.checked;countPicked()}
  if(screen==='addSection'&&e.target.name==='type'){
    $('#sectionForm .zoneSetting').hidden=e.target.value!=='devices';
    const size=$('#sectionForm [name=size]');
    size.innerHTML=sections.sizeOptions(e.target.value,size.value,true);
  }
  if(screen==='speakers'&&e.target.name==='mainOutput')perform(()=>changePrimary(e.target.value));
});
dialog.addEventListener('input',e=>{
  if(e.target.id==='level')$('#amount').textContent=e.target.value+' %';
  if(e.target.id==='search')renderPicker();
  if(e.target.name==='sectionName'&&screen==='list'){picker.title=e.target.value;countPicked()}
  if(e.target.dataset.choice){
    const id=e.target.dataset.choice;if(e.target.checked)picker.chosen.add(id);else picker.chosen.delete(id);
    if(picker.onlyChosen)renderPicker();else countPicked();
  }
});
function enablePullRefresh(){
  const badge=document.createElement('div'),body=document.body;
  badge.className='pullRefresh';badge.setAttribute('role','status');
  badge.innerHTML='<i aria-hidden="true"></i><span></span>';
  body.append(badge);
  const text=badge.querySelector('span'),threshold=84;
  let drag=null,updating=false;
  function position(offset){
    body.style.setProperty('--pull-y',offset+'px');
  }
  function cancel(){
    drag=null;
    if(updating)return;
    body.classList.remove('pulling','refreshing');
    body.style.removeProperty('--pull-y');
    badge.classList.remove('ready');
    text.textContent='';
  }
  document.addEventListener('touchstart',e=>{
    cancel();
    if(e.touches.length!==1||busy||updating||dialog.open||window.scrollY>0||window.visualViewport?.scale>1||
      e.target.closest('input,select,textarea,dialog,.planStage,.speakerFader,[contenteditable]'))return;
    const t=e.touches[0];
    drag={x:t.clientX,y:t.clientY,pulling:false,ready:false};
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(!drag)return;
    if(e.touches.length!==1||dialog.open||busy||window.scrollY>0)return cancel();
    const dx=Math.abs(e.touches[0].clientX-drag.x),dy=e.touches[0].clientY-drag.y;
    if(!drag.pulling){
      if(Math.max(dx,Math.abs(dy))<6)return;
      if(dy<dx*1.3||dy<=0)return cancel();
      drag.pulling=true;
      body.classList.add('pulling');
    }
    if(e.cancelable)e.preventDefault();
    drag.ready=dy>=threshold;
    const label=drag.ready?'Slipp for å oppdatere':'Trekk ned for å oppdatere';
    if(text.textContent!==label)text.textContent=label;
    badge.classList.toggle('ready',drag.ready);
    // Follow the finger, then add resistance once the refresh is armed.
    const distance=Math.max(0,dy);
    position(Math.min(distance,threshold)*.8+Math.min(48,Math.max(0,distance-threshold)*.26));
    badge.style.setProperty('--turn',Math.min(1,distance/threshold)*285+'deg');
  },{passive:false});
  document.addEventListener('touchend',e=>{
    if(!drag?.pulling)return cancel();
    if(e.cancelable)e.preventDefault();
    if(!drag.ready||e.touches.length||dialog.open||busy||window.scrollY>0)return cancel();
    drag=null;updating=true;
    body.classList.remove('pulling');body.classList.add('refreshing');
    position(56);
    text.textContent='Oppdaterer …';
    perform(async()=>{
      // Keep the wheel visible even for a very fast local response.
      if(profile)await Promise.all([updateWeather(profile,true),refresh(true),wait(350)]);
      else{render();await wait(350)}
    }).finally(()=>{updating=false;cancel()});
  },{passive:false});
  document.addEventListener('touchcancel',cancel,{passive:true});
  document.addEventListener('visibilitychange',cancel);
}
async function start(){
  if(window.self!==window.top){
    document.body.textContent='Åpne Huset i et eget vindu.';return;
  }
  try{
    profile=await recall();saved=!!profile;
  }catch(e){toast(e.message)}
  if(profile){
    board={name:'Huset',schema:2,rev:0,blocks:[]};
    renderHeader();
    await refresh(true);
  }else render();
  enablePullRefresh();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){renderHeader();refresh()}});
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  window.addEventListener('online',()=>refresh());
  window.addEventListener('offline',()=>{if(profile){seq++;reading=false;issue='Ingen nettforbindelse. Styring er satt på pause.';speakerDraft?.levels.sync(null,true);render();if(screen==='detail')close()}});
  setInterval(()=>refresh(),8000);
  setInterval(()=>{if(!document.hidden)renderHeader()},60000);
}
start();
