import {icon} from './icons.js';
import {check,cover,musicLayout,shortcut,speakerIds} from './homey.js?v=24';
import {averageVolume,volumePlan} from './volume.js?v=19';

const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
  star:'<path d="m12 2 3.1 6.4 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1Z"/>',
  music:'<path d="M9 18V5l12-2v13M9 10l12-2"/><ellipse cx="5.8" cy="18" rx="3.2" ry="2.7"/><ellipse cx="17.8" cy="16" rx="3.2" ry="2.7"/>',
  lists:'<path d="M3 5h17M3 11h9M3 17h6M17 17V9l4-1"/><ellipse cx="14.2" cy="17.8" rx="2.8" ry="2.3"/>',
  prev:'<path d="M5 5v14"/><path stroke="none" fill="currentColor" d="M18 4.3C19 3.6 20 4.2 20 5.2v13.6c0 1-1 1.6-2 .9L7.6 13c-.8-.5-.8-1.5 0-2Z"/>',
  next:'<g transform="translate(24 0) scale(-1 1)"><path d="M5 5v14"/><path stroke="none" fill="currentColor" d="M18 4.3C19 3.6 20 4.2 20 5.2v13.6c0 1-1 1.6-2 .9L7.6 13c-.8-.5-.8-1.5 0-2Z"/></g>',
  play:'<path stroke="none" fill="currentColor" d="M6 4.9c0-1.3 1.25-2 2.4-1.3L20 10.65c1.15.7 1.15 2 0 2.7L8.4 20.4C7.25 21 6 20.3 6 19z"/>',
  pause:'<g stroke="none" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1.3"/><rect x="14" y="4" width="5" height="16" rx="1.3"/></g>',
  toggle:'<path d="M3 5v14l9-7Z" fill="currentColor"/><path d="M16 5v14m5-14v14" stroke-width="2.5"/>',
  down:'<path d="M3 9h4l5-4v14l-5-4H3zM16 12h6"/>',
  up:'<path d="M3 9h4l5-4v14l-5-4H3zM16 12h6m-3-3v6"/>'
};
const glyph=(name,n=22)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';

const examples=[['f_calm','Rolig morgen'],['a_jazz','Jazz på kjøkkenet'],['f_evening','Kveldsro'],['f_more','Volum opp'],['a_less','Volum ned'],['f_skip','Neste spor'],['f_toggle','Spill av / pause'],['f_previous','Forrige spor']];
export const demoCatalog={
  items:examples.map(([id,name])=>({id,name,kind:id.startsWith('a_')?'advancedflow':'flow'})),
  speakers:['Kjøkken','Stue','Spisestue','Terrasse'].map((name,n)=>({id:n?'demo'+n:'demo',name,available:true,sonos:true,volume:[35,21,18,12][n],canAdjust:true}))
};
export function demoSpeakers(b){
  return demoCatalog.speakers.map(s=>({...s,volume:b.demoLevels?.[s.id]??(b.music.speaker===s.id?b.media?.volume:null)??s.volume}));
}
export async function setDemoLevel(b,value,id){
  const levels=demoSpeakers(b);
  const selected=speakerIds(b.music);
  const plan=await volumePlan('demo',levels.filter(s=>id?s.id===id:selected.includes(s.id)),value);
  b.demoLevels=Object.fromEntries(levels.map(s=>[s.id,plan.levels.get(s.id)??s.volume]));
  plan.confirm();
  withDemoMusic(b);
}
export function withDemoMusic(b){
  if(b.music===undefined)b.music={name:'Musikk',speaker:'demo',lists:demoCatalog.items.slice(0,3).map(({id,name})=>({id,name})),controls:{down:'a_less',up:'f_more'}};
  if(b.music?.speaker&&!b.media)b.media=demoMedia();
  if(b.media){
    const ids=speakerIds(b.music);
    b.demoLevels=Object.fromEntries(demoSpeakers(b).map(s=>[s.id,s.volume]));
    if(ids.length)b.media.volume=averageVolume(ids.map(id=>b.demoLevels[id]));
    if(ids.length>1)b.media.can.up=b.media.can.down=true;
    b.media.sonos=true;
    b.media.name=demoCatalog.speakers.find(s=>s.id===b.music?.speaker)?.name||'Kjøkken';
  }
  return b;
}
export function demoSonos(){
  const entries=['Akustisk søndag','Mat og venner','Piano i stua','Helgefavoritter','Kaffe og jazz'].map((name,index)=>({
    name,key:String(index+1).padStart(32,'0'),kind:index<3?'playlist':'favorite',
    description:index===3?'Spotify':index===4?'Sonos Radio':'',index
  }));
  return {entries,notices:[]};
}
const tracks=[['Før dagen våkner','Lysning','Morgen'],['Søte toner','Fjordtrio','Hjemme'],['Etter solnedgang','Nordlys','Skumring']];
function demoMedia(index=2,playing=false,volume=35){
  const [track,artist,album]=tracks[index];
  return {index,available:true,sonos:true,track,artist,album,playing,volume,name:'Kjøkken',can:{prev:true,toggle:true,next:true}};
}
export function demoCommand(b,key,id){
  if(!b.music.speaker)return;
  const s=b.media||demoMedia();
  if(key==='sonos')b.media=demoMedia(id%tracks.length,true,s.volume);
  else if(key==='list')b.media=demoMedia(b.music.lists.findIndex(x=>x.id===id)%tracks.length,true,s.volume);
  else if(key==='toggle')s.playing=!s.playing;
  else if(key==='up'||key==='down')return setDemoLevel(b,Math.max(0,Math.min(100,s.volume+(key==='up'?5:-5))));
  else b.media=demoMedia((s.index+(key==='prev'?2:1))%3,true,s.volume);
  withDemoMusic(b);
}

const names={down:'Volum ned',up:'Volum opp',prev:'Forrige spor',toggle:'Spill av / pause',next:'Neste spor'};
export const hasSonos=b=>!!(b.media?.direct??(b.music?.speaker&&(b.music.sonos??b.media?.sonos)));
export const activeIds=b=>b.media?.targets?.map(s=>s.id)??speakerIds(b.music);
function speakerLabel(b){
  const ids=activeIds(b);
  if(!ids.length)return 'Bare Flows';
  return (b.media?.name||'Høyttaler')+(ids.length>1?' +'+(ids.length-1):'');
}
export function player(b,headings,offline,last){
  const m=b.music;
  if(!m)return '';
  const s=b.media;
  const selected=last?.key?last:m.lists.find(p=>p.id===last);
  const missing=s?.available===false;
  const title=s?.track||selected?.name||(missing?'Høyttaler frakoblet':s?.name|| (m.lists.length?'Velg spilleliste':'Musikk'));
  const detail=[s?.artist,s?.album].filter(Boolean).join(' · ')||
    (selected?'Sist valgt her':missing?'Ingen kontakt':s?.playing===false?'Pauset':s?.playing?'Spiller nå':s?'Ingen låtinfo':'Homey Flows');
  const hasLists=m.lists.length>0||hasSonos(b);
  const partial=s?.targets?.some(t=>!t.available);
  const count=activeIds(b).length;
  const output=count?s?.name||'Høyttaler':'Bare Flows';
  const selectedNames=s?.targets?.map(t=>t.name).join(', ')||speakerLabel(b);
  const speakerTitle=safe('Høyttalere · '+selectedNames+(partial?' · Frakoblet høyttaler':''));
  const control=(key)=>{
    const ready=m.controls[key]||s?.can?.[key];
    const browse=key==='toggle'&&!ready&&hasLists;
    const label=browse?'Velg spilleliste':key==='toggle'&&typeof s?.playing==='boolean'?(s.playing?'Pause':'Spill av'):names[key];
    const glyphName=key!=='toggle'?key:browse||!ready||s?.playing===false?'play':s?.playing?'pause':'toggle';
    return '<button type="button" data-do="'+(browse?'playlists':'musicCmd')+'" data-id="'+key+'" aria-label="'+label+'" title="'+label+'" '+
      (offline||(!ready&&!browse)?'disabled':'')+'>'+glyph(glyphName,key==='toggle'?26:23)+'</button>';
  };
  return '<section class="music" data-size="'+safe(b.size||'standard')+'" data-section="music" data-block="'+safe(b.id)+'" aria-label="'+safe(b.name)+'">'+(headings?'<h2>'+safe(b.name)+'</h2>':'')+
    '<div class="musicPanel"><div class="playerFace"><canvas class="coverGlow" hidden aria-hidden="true"></canvas>'+
    '<div class="sleeve" aria-hidden="true"><div class="record"></div><canvas class="coverArt" hidden></canvas></div>'+
    '<div class="track"><div><strong title="'+safe(title)+'">'+safe(title)+'</strong><small>'+safe(detail)+'</small></div>'+
    '<div class="transport">'+control('prev')+control('toggle')+control('next')+'</div></div></div>'+
    '<div class="audioBar"><div class="musicMenus">'+
    '<button type="button" class="listOpen" data-do="playlists" aria-label="Spillelister" title="Spillelister" aria-haspopup="dialog" '+(!hasLists?'disabled':'')+'>'+glyph('lists',18)+'<span>Spillelister</span>'+icon('down',13)+'</button>'+
    '<button type="button" class="speakerOpen'+(partial?' partial':'')+'" data-do="speakers" aria-haspopup="dialog" aria-label="'+speakerTitle+'" title="'+speakerTitle+'">'+
    icon(partial?'wifi':'speaker',17)+'<span class="speakerLabel"><span>'+safe(output)+'</span>'+(count>1?'<b> +'+(count-1)+'</b>':'')+'</span>'+icon('down',13)+'</button></div>'+
    '<div class="volume">'+control('down')+(Number.isFinite(s?.volume)?
      '<button class="volumeOpen" type="button" data-do="volume" aria-expanded="false" aria-label="Juster volum, '+s.volume+' prosent" '+
      (offline||s.can?.volume===false?'disabled':'')+'>'+s.volume+' %</button>':'<span class="volSep"></span>')+control('up')+'</div></div></div></section>';
}
function flowRows(lists,last){
  return '<div class="menugroup playlistRows">'+lists.map((p,n)=>
    '<button data-do="musicList" data-id="'+safe(p.id)+'" class="menu"><b class="miniCover art'+n%5+'">'+glyph('music',19)+'</b><span>'+safe(p.name)+
    (p.id===last?'<small>Sist valgt her</small>':'')+'</span>'+glyph('play',19)+'</button>').join('')+'</div>';
}
export function listSheet(m,last){
  return flowRows(m.lists,last)+'<p class="hint">Trykk på en spilleliste for å starte den.</p>';
}

const art=new Map();
export function clearCover(){
  for(const item of art.values())item.image?.close();
  art.clear();
}
export function devicePlayer(s,deviceIcon){
  if(!s?.available)return '';
  const clean=x=>x&&!/^[-–—]$/.test(x)?x:'';
  const title=clean(s.track),app=clean(s.app);
  const secondary=[...new Set([clean(s.artist),clean(s.album)])].filter(x=>x&&x!==title&&x!==app);
  const state=s.playing===true?'Spiller nå':s.playing===false&&title?'På pause':s.playing===null?'Ukjent avspillingsstatus':'Ingen avspilling';
  const caption=title||app||(s.playing?'Tittel ikke tilgjengelig':'Ingen programinformasjon');
  return '<div id="deviceMedia"><div class="playingInfo">'+
    '<span class="deviceArt" aria-hidden="true">'+icon(deviceIcon,30)+'<canvas class="deviceCover" hidden></canvas></span>'+
    '<div><small>'+safe([state,title&&app].filter(Boolean).join(' · '))+'</small>'+
    '<strong>'+safe(caption)+'</strong>'+(secondary.length?'<small>'+safe(secondary.join(' · '))+'</small>':'')+'</div></div>'+
    (s.playing===true&&s.can.toggle?'<button class="primary" type="button" data-do="pauseDevice">'+glyph('pause',20)+'Pause</button>':'')+'</div>';
}
// Cache artwork per media source. A late request can paint only the
// canvases still assigned to its source, even after reordering the players.
export function paintCovers(c,blocks,detail){
  const wanted=new Map();
  function add(el,s){
    const info=s?.image;
    if(!el||!c||!info?.id)return;
    const key=JSON.stringify([c.host,info.id,info.updated,s.track,s.album,s.artist,s.app]);
    if(!wanted.has(key))wanted.set(key,{id:info.id,roots:[]});
    wanted.get(key).roots.push(el);
  }
  for(const b of blocks)if(b.music&&b.media?.image)add(document.querySelector('.music[data-block="'+b.id+'"]'),b.media);
  if(detail)add(document.querySelector('#deviceMedia'),detail);
  for(const [key,item] of art){
    if(!wanted.has(key)){item.image?.close();art.delete(key)}
  }
  for(const [key,{id,roots}] of wanted){
    const item=art.get(key)||{};
    item.roots=roots;art.set(key,item);
    if(!item.loading&&(!item.failedAt||Date.now()-item.failedAt>60000))paintCover(c,id,key,item);
  }
}
async function paintCover(c,id,key,item){
  try{
    if(!item.image){
      item.loading=true;
      const bitmap=await createImageBitmap(await cover(c,id));
      if(art.get(key)!==item){bitmap.close();return}
      item.image=bitmap;
    }
    const {image}=item;
    for(const el of item.roots)for(const canvas of el.querySelectorAll('.sleeve canvas,.coverGlow,.deviceCover')){
      if(!canvas.hidden)continue;
      const side=canvas.classList.contains('coverGlow')?36:320;
      const cut=Math.min(image.width,image.height);
      canvas.width=side;canvas.height=side;
      canvas.getContext('2d').drawImage(image,(image.width-cut)/2,(image.height-cut)/2,cut,cut,0,0,side,side);
      canvas.hidden=false;
    }
  }catch{item.failedAt=Date.now()}
  finally{item.loading=false}
}

function primarySelect(options,main='',allowFlows=false){
  const missing=main&&!options.some(s=>s.id===main);
  const placeholder=!main&&!allowFlows?'<option value="" disabled selected>Velg høyttaler</option>':'';
  return '<label class="field mainSpeaker">Hovedhøyttaler<select name="mainOutput">'+placeholder+
    (missing?'<option value="'+safe(main)+'" selected disabled>Ukjent høyttaler · Frakoblet</option>':'')+
    options.map(s=>{
      const text=[s.name,s.room!==s.name?s.room:'',s.available?'':'Frakoblet'].filter(Boolean).join(' · ');
      return '<option value="'+safe(s.id)+'"'+(s.id===main?' selected':'')+(s.available?'':' disabled')+'>'+safe(text)+'</option>';
    }).join('')+(allowFlows?'<option value=""'+(!main?' selected':'')+'>Bruk bare Flows</option>':'')+
    '</select></label>';
}

export function speakerSheet(m,options,main,owner,local){
  const leader=options.find(s=>s.id===main);
  const allowFlows=owner&&(m.lists.length||Object.keys(m.controls).length);
  const rows=options.map((s,index)=>{
    const primary=s.id===main;
    const enabled=leader?.available&&leader.sonos&&s.available&&s.sonos&&!primary;
    const status=primary?'Hovedhøyttaler':!s.available?'Frakoblet':!s.sonos?'Støtter ikke Sonos':s.room&&s.room!==s.name?s.room:'Sonos';
    return '<li class="speakerEntry'+(primary?' isMain':'')+'"><div class="speakerLine">'+
      '<span class="speakerGlyph">'+icon('speaker',21)+'</span>'+
      '<span class="speakerName" id="speakerName'+index+'">'+safe(s.name)+'<small>'+safe(status)+'</small></span>'+
      '<div class="levelAnchor"><button type="button" class="speakerVolume" data-output="'+safe(s.id)+'" aria-expanded="false" aria-label="Volum for '+safe(s.name)+'" disabled>—</button></div>'+
      '<button class="joinSpeaker" type="button" data-do="joinSpeaker" data-id="'+safe(s.id)+'" aria-describedby="speakerName'+index+'" '+
      (enabled?'':'disabled')+'>Legg til i gruppe</button></div><div class="joinPrompt"></div></li>';
  }).join('');
  const hint=!options.length?'Ingen høyttalere funnet i Homey.':!leader?.available||!leader.sonos?
    'Velg en tilgjengelig Sonos-høyttaler som hovedhøyttaler for å gruppere rom.':
    'Rom du legger til, følger lyden i gruppen til '+leader.name+'.';
  return '<div id="speakerForm">'+primarySelect(options,main,allowFlows)+
    (rows?'<ul class="menugroup speakerRows" aria-label="Alle høyttalere">'+rows+'</ul>':'')+
    '<p class="hint">'+safe(hint)+'</p>'+
    (local?'<button type="button" class="text" data-do="sharedSpeakers">'+icon('people',18)+'Bruk felles valg igjen</button>':'')+'</div>';
}

// Each unresolved Sonos name belongs to one row. Changing the primary
// replaces the rows, so a previous answer cannot target a different group.
const pendingJoins=new WeakMap();
export async function joinSpeaker(row,prepare){
  const root=row.querySelector('.joinPrompt');
  let plan=pendingJoins.get(root);
  if(!plan){
    plan=await prepare();
    check(root?.isConnected&&plan?.questions.length===1,'Kontroller høyttalervalgene og prøv igjen.');
    const labels=plan.questions[0].labels;
    if(labels){
      pendingJoins.set(root,plan);
      root.innerHTML='<label class="field">Velg navnet på «'+safe(plan.leader)+'» i Sonos'+
        '<select required data-answer="0"><option value="">Velg spiller</option>'+
        labels.map((s,i)=>'<option value="'+i+'">'+safe(s)+'</option>').join('')+'</select></label>'+
        '<p class="hint">Trykk «Legg til i gruppe» på samme rad når du har valgt spilleren.</p>';
      root.scrollIntoView({block:'nearest'});
      return false;
    }
  }
  const answer=root.querySelector('select');
  if(answer&&!answer.reportValidity())return false;
  pendingJoins.delete(root);
  const index=answer?.value;
  root.replaceChildren();
  await plan.apply([index]);
  return true;
}
export function withSpeakers(m,ids,options){
  const speaker=ids[0]||'';
  const sonos=speaker===m.speaker?m.sonos:!!options.find(s=>s.id===speaker)?.sonos;
  return musicLayout({...m,speaker,speakers:ids,sonos});
}

// Keep uncommitted choices in this dialog. A refresh cannot silently overwrite
// somebody else's edits because saveBoard checks the original revision.
export function editor(m,catalog,demo,name,sizeField=''){
  const flows=catalog.items.filter(shortcut).sort((x,y)=>x.name.localeCompare(y.name,'nb'));
  const option=(id,label,current)=>'<option value="'+safe(id)+'"'+(current===id?' selected':'')+'>'+safe(label)+'</option>';
  function select(key,label,items,current,placeholder){
    return '<label class="field">'+label+'<select name="'+key+'">'+option('',placeholder,current)+
      (current&&!items.some(x=>x.id===current)?option(current,'Ikke tilgjengelig · behold valg',current):'')+
      items.map(x=>option(x.id,x.name+(x.kind==='advancedflow'?' · Advanced':x.available===false?' · Frakoblet':''),current)).join('')+'</select></label>';
  }
  const flowSelect=key=>select(key,names[key],flows,m?.controls[key],'Bruk høyttaler hvis mulig');
  return '<form id="musicForm">'+(demo?'<p class="hint">Demomodus med eksempellister. Ingen ekte Flows startes.</p>':'')+
    '<label class="field">Navn på seksjonen<input type="text" maxlength="40" name="title" required value="'+safe(name)+'"></label>'+
    sizeField+primarySelect(catalog.speakers,m?.speaker||'',true)+'<p class="hint">Legg til flere rom fra Høyttalere i minispilleren.</p>'+
    '<section class="sonosSetup" hidden><label class="checkrow"><input type="checkbox" name="sonos"><span>Vis Sonos-lister og favoritter</span></label>'+
    '<p class="hint">Hent listene via Homey på begge telefonene. Testen leser bare listene.</p>'+
    '<button type="button" class="text" id="sonosTest">'+icon('signal',18)+'Test Sonos</button>'+
    '<div role="status" id="sonosStatus"></div></section>'+
    (catalog.noFlows?'<p class="formError">Kunne ikke hente Flows. Sjekk at nøkkelen har «Vis Flows».</p>':'')+
    '<h3>Spillelister via Flows</h3><div id="musicOrder"></div>'+
    '<details id="findMusic" '+(!m?.lists.length?'open':'')+'><summary>'+icon('plus',17)+' Legg til spillelister</summary>'+
    '<label class="search">'+icon('search',20)+'<input type="search" id="musicSearch" placeholder="Søk i Flows" aria-label="Søk i Flows"></label>'+
    '<div class="musicChoices menugroup">'+flows.map(f=>'<label class="pickrow">'+glyph('music',19)+'<span>'+safe(f.name)+'<small>'+(f.kind==='advancedflow'?'Advanced Flow':'Flow')+'</small></span><input type="checkbox" data-track="'+safe(f.id)+'"></label>').join('')+
    '<p class="center" id="noMusic">'+(flows.length?'Ingen treff':'Fant ingen Flows som kan startes manuelt.')+'</p></div></details>'+
    '<h3>Volum</h3><p class="hint">Hvert trykk starter valgt Flow én gang. Uten en Flow brukes høyttalernes egne volumknapper hvis de finnes.</p>'+flowSelect('down')+flowSelect('up')+
    '<details class="overrides"><summary>Avspillingsknapper</summary><p class="hint">Velg en Flow for å overstyre en knapp, eller hvis høyttaleren mangler støtte. Midtknappen kan kobles til en Flow som veksler mellom avspilling og pause.</p>'+
    flowSelect('prev')+flowSelect('toggle')+flowSelect('next')+'</details>'+
    '<p class="note">'+icon('info',19)+'<span>Alle med tilgang til Huset kan starte disse Flowene med ett trykk. Fjern alle valg for å skjule musikkseksjonen.</span></p>'+
    '<div class="stickyActions"><button type="submit" class="primary">Lagre musikk</button></div></form>';
}
export function mountEditor(m,catalog,discover){
  const form=document.querySelector('#musicForm');
  const entries=(m?.lists||[]).map(p=>({...p}));
  const order=form.querySelector('#musicOrder');
  const choices=Array.from(form.querySelectorAll('[data-track]'));
  const source=new Map(catalog.items.filter(shortcut).map(f=>[f.id,f.name]));
  const search=form.querySelector('#musicSearch');
  let outputs=speakerIds(m);
  const sonos=form.elements.sonos;
  const test=form.querySelector('#sonosTest'),status=form.querySelector('#sonosStatus');
  let attempt=0;
  function speakerChanged(ids){
    attempt++;
    outputs=ids;
    const current=catalog.speakers.find(s=>s.id===ids[0]);
    form.querySelector('.sonosSetup').hidden=!ids.length;
    sonos.checked=(ids[0]&&ids[0]===m?.speaker?m.sonos:undefined)??!!current?.sonos;
    test.disabled=false;status.replaceChildren();
  }
  speakerChanged(outputs);
  form.elements.mainOutput?.addEventListener('change',e=>speakerChanged(e.target.value===m?.speaker?speakerIds(m):e.target.value?[e.target.value]:[]));
  test.addEventListener('click',async()=>{
    const n=++attempt;
    test.disabled=true;status.textContent='Henter fra Homey …';
    try{
      const {entries,notices}=await discover(outputs[0]);
      if(n!==attempt||!form.isConnected)return;
      const lists=entries.filter(x=>x.kind==='playlist').length,favs=entries.length-lists;
      const result=lists+(lists===1?' spilleliste':' spillelister')+' og '+favs+(favs===1?' favoritt':' favoritter');
      status.innerHTML='<strong>'+result+'</strong>'+notices.map(x=>'<p>'+safe(x)+'</p>').join('')+
        (entries.length?'<p>Velg «Lagre musikk» med Sonos aktivert. Direkte avspilling krever «Flows» (homey.flow) på telefonen som spiller.</p>':
        !notices.length?'<p>Homey fant ingen valg. Sjekk Sonos-favorittene og prøv et søk i Spillelister.</p>':'');
    }catch(e){if(n===attempt)status.textContent=e.message}
    finally{if(n===attempt)test.disabled=false}
  });
  const inputFilter=()=>{
    const q=search.value.trim().toLowerCase();let count=0;
    for(const c of choices){
      const match=source.get(c.dataset.track).toLowerCase().includes(q);
      c.closest('label').hidden=!match;
      if(match)count++;
    }
    form.querySelector('#noMusic').hidden=count>0;
  };
  function paint(){
    order.innerHTML=entries.map((p,n)=>{
      const b=(action,label,symbol,disabled=false)=>'<button type="button" class="bare" data-move="'+action+'" data-index="'+n+'" aria-label="'+safe(label+' '+p.name)+'" '+(disabled?'disabled':'')+'>'+icon(symbol,18)+'</button>';
      return '<div class="trackEntry"><label><input type="text" required maxlength="60" data-label="'+n+'" value="'+safe(p.name)+'" aria-label="Navn på spilleliste '+(n+1)+'"><small>Flow · '+safe(source.get(p.id)||'Ikke tilgjengelig')+'</small></label>'+
        b(-1,'Flytt opp','up',n===0)+b(1,'Flytt ned','down',n===entries.length-1)+b(0,'Fjern','bin')+'</div>';
    }).join('');
    for(const c of choices)c.checked=entries.some(p=>p.id===c.dataset.track);
  }
  form.addEventListener('input',e=>{
    if(e.target===search)inputFilter();
    const n=e.target.dataset.label;
    if(n!==undefined)entries[n].name=e.target.value;
  });
  form.addEventListener('change',e=>{
    const id=e.target.dataset.track;
    if(!id)return;
    const n=entries.findIndex(p=>p.id===id);
    if(e.target.checked&&n<0)entries.push({id,name:source.get(id)});
    if(!e.target.checked&&n>=0)entries.splice(n,1);
    paint();
  });
  form.querySelector('#musicOrder').addEventListener('click',e=>{
    const b=e.target.closest('button[data-move]');
    if(!b||b.disabled)return;
    const n=Number(b.dataset.index),step=Number(b.dataset.move);
    if(!step)entries.splice(n,1);
    else [entries[n],entries[n+step]]=[entries[n+step],entries[n]];
    paint();
  });
  search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search.blur()}});
  inputFilter();paint();
  return data=>{
    check(data.get('title').trim(),'Gi seksjonen et navn.');
    check(entries.every(p=>p.name.trim()),'Gi alle spillelistene et navn.');
    const controls={};
    for(const key of Object.keys(names))if(data.get(key))controls[key]=data.get(key);
    if(!outputs.length&&!entries.length&&!Object.keys(controls).length)return null;
    return musicLayout({name:data.get('title').trim()||'Musikk',speaker:outputs[0]||'',speakers:outputs,sonos:data.has('sonos'),pins:m?.pins,lists:entries,controls});
  };
}

// Keep the currently displayed choices scoped to one dialog and one speaker.
// A closed dialog or a late search response cannot replace newer choices.
export function sonosSheet(b,demo){
  const flows=b.music.lists.length;
  return '<section id="sonosBrowser"><div class="sonosTop"><div>'+icon('speaker',20)+'<strong>'+safe(speakerLabel(b))+(demo?' · Demo':'')+'</strong></div>'+
    '<button type="button" class="text" id="reloadSonos">'+icon('reload',17)+'Oppdater</button></div>'+
    '<label class="search">'+icon('search',20)+'<input id="librarySearch" type="search" maxlength="100" placeholder="Søk i spillelister og favoritter" aria-label="Søk i spillelister og favoritter"></label>'+
    '<div class="segments" aria-label="Vis musikk">'+[['all','Alle'],['playlist','Lister'],['favorite','Favoritter'],...(flows?[['flow','Flows']]:[])].map(([id,name])=>
      '<button type="button" data-source="'+id+'" aria-pressed="'+(id==='all')+'">'+name+'</button>').join('')+'</div>'+
    '<div id="libraryStatus" role="status"></div><div id="libraryRows"></div>'+
    '<button class="text" type="button" id="moreSonos" hidden>'+icon('search',18)+'Søk også i Sonos via Homey</button></section>';
}
function sonosRow(x,pinned,last,owner){
  const sub=[x.description,x.key===last?.key?'Sist valgt her':''].filter(Boolean).join(' · ');
  const label=(pinned?'Løsne ':'Fest ')+x.name;
  const color=parseInt(x.key.slice(-4),16)%5;
  return '<div class="sonosRow"><button class="menu" type="button" data-do="sonosPlay" data-id="'+x.key+'">'+
    '<b class="miniCover art'+color+'">'+glyph(x.kind==='playlist'?'lists':'music',20)+'</b><span>'+safe(x.name)+
    (sub?'<small>'+safe(sub)+'</small>':'')+'</span>'+glyph('play',17)+'</button>'+
    (owner?'<button class="pin" type="button" aria-pressed="'+pinned+'" aria-label="'+safe(label)+'" data-do="sonosPin" data-id="'+x.key+'">'+glyph('star',20)+'</button>':'')+'</div>';
}
export function mountSonos(m,last,owner,discover){
  const root=document.querySelector('#sonosBrowser');
  const rows=root.querySelector('#libraryRows'),status=root.querySelector('#libraryStatus');
  const reload=root.querySelector('#reloadSonos'),more=root.querySelector('#moreSonos');
  const search=root.querySelector('#librarySearch'),tabs=root.querySelectorAll('[data-source]');
  let source='all',pins=m.pins||[],items=new Map(),pending=false,notices=[],extra='',turn=0;
  const query=()=>search.value.trim().toLocaleLowerCase('nb');
  function paint(){
    const q=query(),showSonos=source!=='flow';
    const matches=x=>[x.name,x.description].some(s=>s?.toLocaleLowerCase('nb').includes(q));
    const flows=(source==='all'||source==='flow')?m.lists.filter(matches):[];
    const found=showSonos?[...items.values()].filter(x=>(source==='all'||x.kind===source)&&matches(x)):[];
    const pinned=found.filter(x=>pins.includes(x.key)).sort((a,b)=>pins.indexOf(a.key)-pins.indexOf(b.key));
    const remaining=found.filter(x=>!pins.includes(x.key));
    const group=(name,list,fixed=false)=>list.length?'<h3>'+name+' <small>'+list.length+'</small></h3><div class="menugroup sonosRows">'+
      list.map(x=>sonosRow(x,fixed,last,owner)).join('')+'</div>':'';
    status.hidden=!showSonos;
    status.innerHTML=pending?'<p class="hint">Henter fra Homey …</p>':notices.map(s=>'<p class="hint">'+safe(s)+'</p>').join('');
    reload.disabled=pending;
    more.hidden=!showSonos||!q||pending||q===extra;
    // Let users switch to Flows immediately, without moving a playable row
    // underneath a finger when the first batch from Homey arrives.
    const loading=pending&&source!=='flow'&&!items.size;
    rows.innerHTML=group('Festet i Huset',pinned,true)+
      group('Sonos-spillelister',remaining.filter(x=>x.kind==='playlist'))+
      group('Sonos-favoritter',remaining.filter(x=>x.kind==='favorite'))+
      (flows.length&&!loading?'<h3>Flows <small>'+flows.length+'</small></h3>'+flowRows(flows,last):'')+
      ((!pending||!showSonos)&&!found.length&&!flows.length&&(q||!notices.length)?
        '<p class="hint emptyLibrary">'+(q?'Ingen treff.':'Ingen lister her. Prøv et søk eller sjekk favorittene dine i Sonos.')+'</p>':'');
  }
  async function load(filter=''){
    const request=++turn;
    pending=true;notices=[];
    if(!filter){items.clear();extra=''}
    paint();
    try{
      const result=await discover(m.speaker,filter);
      if(!root.isConnected||turn!==request)return;
      for(const entry of result.entries)items.set(entry.key,entry);
      notices=result.notices;extra=filter.toLocaleLowerCase('nb');
    }catch(e){if(turn===request)notices=[e.message]}
    finally{
      if(root.isConnected&&turn===request){pending=false;paint()}
    }
  }
  for(const tab of tabs)tab.addEventListener('click',()=>{
    source=tab.dataset.source;
    for(const t of tabs)t.setAttribute('aria-pressed',String(t===tab));
    paint();
  });
  search.addEventListener('input',paint);
  search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search.blur()}});
  reload.addEventListener('click',()=>load());
  more.addEventListener('click',()=>load(search.value.trim()));
  load();
  return {
    get:key=>root.isConnected?items.get(key):undefined,
    updatePins(next){pins=next;paint()}
  };
}
