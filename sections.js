import {icon} from './icons.js';
import {appearance,shortcut,moodTones,sectionNames,tileSizes,sizesFor,sizeFor} from './homey.js?v=26';

const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
export const names=sectionNames;
export const symbols={devices:'devices',flows:'play',music:'speaker',moods:'sunrise',house:'home'};
export function newForm(){
  return '<form id="sectionForm"><fieldset class="sectionTypes"><legend>Type seksjon</legend>'+
    Object.keys(names).map(type=>'<label><input type="radio" name="type" value="'+type+'" required '+
      (type==='devices'?'checked':'')+'><span>'+icon(symbols[type],22)+names[type]+'</span></label>').join('')+
    '</fieldset><label class="field">Navn på seksjonen<input name="name" type="text" required maxlength="40" placeholder="For eksempel Stue"></label>'+
    sizeField({})+zoneFilterField({type:'devices'})+'<button type="submit" class="primary">Legg til seksjon</button></form>';
}
export function sizeOptions(type,size,creating=false){
  const sizes=sizesFor(type);
  const auto=type==='devices'?'Følg standardvalget':creating?'Automatisk (standard)':'';
  const choices=auto?{'':auto,...sizes}:sizes;
  const current=Object.hasOwn(choices,size)?size:auto?'':'standard';
  return Object.entries(choices).map(([k,v])=>
    '<option value="'+k+'" '+(k===current?'selected':'')+'>'+v+'</option>').join('');
}
export function sizeField(block){
  return '<label class="field sizeField">Flisstørrelse<select name="size">'+sizeOptions(block.type||'devices',block.size)+'</select></label>';
}
export function zoneFilterField(block){
  if(block.type!=='devices')return '';
  return '<div class="menugroup zoneSetting"><label class="headingOption"><span>Vis sonefilter<small>Filtrer enhetene i denne seksjonen etter rom</small></span>'+
    '<input type="checkbox" role="switch" aria-label="Vis sonefilter" name="showZoneFilter" '+(block.showZoneFilter===false?'':'checked')+'></label></div>';
}
export function nameField(block){
  return '<label class="field">Navn på seksjonen<input type="text" name="sectionName" maxlength="40" required value="'+esc(block.name)+'"></label>';
}
export function removeButton(){
  return '<button type="button" class="deleteLink" data-do="removeSection">'+icon('bin',18)+'Slett seksjon</button>';
}
export function moodDot(tone){
  return '<b class="moodDot tone-'+(Object.hasOwn(moodTones,tone)?tone:'gold')+'" aria-hidden="true"></b>';
}
export function moodCard(t,offline){
  return '<button class="moodCard" type="button" data-do="run" data-id="'+esc(t.id)+'" '+(offline?'disabled':'')+'>'+
    moodDot(t.tone)+'<span><strong>'+esc(t.name)+'</strong><small>'+esc(t.room)+'</small></span></button>';
}
export function tonePicker(current){
  return '<fieldset><legend>Farge på flisen</legend><div class="icons tones">'+Object.entries(moodTones).map(([tone,label])=>
    '<label title="'+label+'"><input type="radio" name="tone" value="'+tone+'" '+(current===tone?'checked':'')+' aria-label="'+label+'"><span>'+moodDot(tone)+'</span></label>').join('')+'</div></fieldset>';
}
export function appearanceForm(board){
  const {compact,headings,welcome,mapRoomNames}=appearance(board.appearance);
  const choice=(value,label,active,visual)=>'<label class="styleOption">'+
    '<input type="radio" name="style" value="'+value+'" '+(active?'checked':'')+'>'+
    '<span class="stylePreview" aria-hidden="true">'+visual+'</span>'+
    '<span class="styleLabel">'+label+icon('check',17)+'</span></label>';
  const lamp='<b>'+icon('pendant',20)+'</b>';
  return '<form id="appearanceForm"><fieldset><legend>Standard for enhetsfliser</legend><div class="styleOptions">'+
    choice('standard','Standard',!compact,'<span class="classicSample">'+lamp+'<i></i><strong>Taklys</strong><small>Stue · 75 %</small></span>')+
    choice('compact','Kompakt',compact,'<span class="compactSample">'+lamp+'<strong>Taklys</strong></span><span class="compactSample dimSample"><b>'+icon('bulb',20)+'</b><strong>Benkelys</strong></span>')+
    '</div></fieldset><div class="menugroup"><label class="headingOption"><span>Vis overskrifter<small>Navn på seksjonene i dashboardet</small></span>'+
    '<input type="checkbox" role="switch" aria-label="Vis overskrifter" name="headings" '+(headings?'checked':'')+'></label>'+
    '<label class="headingOption"><span>Vis velkomstseksjon<small>Hilsen, værvarsel og dato</small></span>'+
    '<input type="checkbox" role="switch" aria-label="Vis velkomstseksjon" name="welcome" '+(welcome?'checked':'')+'></label>'+
    '<label class="headingOption"><span>Vis romnavn på kartet<small>Slå av for å vise bare temperatur og lys</small></span>'+
    '<input type="checkbox" role="switch" aria-label="Vis romnavn på kartet" name="mapRoomNames" '+(mapRoomNames?'checked':'')+'></label></div>'+
    '<p class="hint">Velg en annen flisstørrelse for den enkelte seksjonen under «Rediger oppsett». Valgene gjelder begge telefonene.</p><button type="submit" class="primary">Lagre utseende</button></form>';
}
function itemSymbol(t){
  return t.kind==='mood'?moodDot(t.tone):icon(t.icon,21);
}
const subtitle=t=>t.kind==='button'?t.room+' · Trykknapp':t.room||(t.kind==='advancedflow'?'Advanced Flow':'Flow');

// Build the list from the saved selection first. A temporarily unavailable item
// stays selectable, and custom names, icons and confirmations survive edits.
export function selection(block,catalog){
  const saved=block.items;
  const source=new Map(catalog.items.map(t=>[t.id,t]));
  const selected=new Set(saved.map(t=>t.id));
  const items=[...saved,...catalog.items.filter(t=>!selected.has(t.id))];
  const size=block.size||(block.type==='devices'?'':'standard');
  const showZoneFilter=block.showZoneFilter!==false;
  return {size,originalSize:size,showZoneFilter,originalShowZoneFilter:showZoneFilter,id:block.id,key:block.type,name:block.name,title:block.name,items,source,original:selected,chosen:new Set(selected),onlyChosen:false};
}
export function selectionChanged(p){
  return p.showZoneFilter!==p.originalShowZoneFilter||p.size!==p.originalSize||p.name!==p.title.trim()||p.chosen.size!==p.original.size||[...p.chosen].some(id=>!p.original.has(id));
}
export function pickerRows(p,query){
  const q=query.trim().toLocaleLowerCase('nb');
  const visible=p.items.filter(t=>{
    if(p.onlyChosen&&!p.chosen.has(t.id))return false;
    const original=p.source.get(t.id);
    return [t.name,subtitle(t),original?.name,original?.room].some(a=>a?.toLocaleLowerCase('nb').includes(q));
  });
  if(!visible.length)return '<p class="center">'+(q?'Ingen treff.':p.onlyChosen?'Ingen valgt.':'Fant ingen tilgjengelige valg.')+'</p>';
  return '<div class="menugroup optionsList">'+visible.map(t=>{
    const original=p.source.get(t.id),id=esc(t.id);
    const info=[subtitle(t),!original?'Ikke tilgjengelig nå':original.name!==t.name?original.name:'',t.available===false?'Frakoblet':''].filter(Boolean).join(' · ');
    return '<div class="optionRow"><label class="pickrow"><input type="checkbox" data-choice="'+id+'" '+(p.chosen.has(t.id)?'checked':'')+'>'+
      itemSymbol(t)+'<span>'+esc(t.name)+'<small>'+esc(info)+'</small></span></label>'+
      (p.original.has(t.id)?'<button type="button" class="bare" data-do="edit" data-id="'+id+'" aria-label="Rediger '+esc(t.name)+'">'+icon('edit',17)+'</button>':'')+'</div>';
  }).join('')+'</div>';
}

export function startOrder(board){
  const sections=board.blocks.map(b=>b.id);
  const ids=Object.fromEntries(board.blocks.map(b=>[b.id,(b.items||[]).map(t=>t.id)]));
  return {sections,ids,open:new Set(),original:JSON.stringify([sections,ids])};
}
export const orderChanged=order=>JSON.stringify([order.sections,order.ids])!==order.original;
export function move(order,key,id,step){
  const list=key==='sections'?order.sections:order.ids[key];
  const n=list?.indexOf(id),to=n+step;
  if(n>=0&&list[to]) [list[n],list[to]]=[list[to],list[n]];
}
export function applyOrder(board,order){
  const blocks=new Map(board.blocks.map(b=>[b.id,b]));
  return {...board,blocks:order.sections.map(id=>{
    const b=blocks.get(id);
    if(!b.items)return b;
    const items=new Map(b.items.map(t=>[t.id,t]));
    return {...b,items:order.ids[id].map(key=>items.get(key))};
  })};
}
function arrows(group,list,id,label){
  const n=list.indexOf(id);
  return ['up','down'].map((action,i)=>'<button class="bare" data-do="'+action+'" data-group="'+group+'" data-id="'+esc(id)+
    '" aria-label="Flytt '+esc(label)+(i?' ned':' opp')+'" '+((i?n===list.length-1:n===0)?'disabled':'')+'>'+icon(action,19)+'</button>').join('');
}
export function orderRows(board,order){
  const blocks=new Map(board.blocks.map(b=>[b.id,b]));
  if(!blocks.size)return '<p class="hint center">Legg til den første seksjonen for å komme i gang.</p>';
  return order.sections.map(key=>{
    const b=blocks.get(key),ids=order.ids[key];
    if(!b)return '';
    const name=esc(b.name),count=ids.length,expanded=order.open.has(key);
    const info=b.floors?.length?b.floors.length+(b.floors.length===1?' etasje':' etasjer'):b.music?b.media?.name||'Spillelister og Flows':count?count+' valgt':'Tom · skjult';
    const action=count?'expandSection':'editSection';
    const heading='<div class="orderRow sectionRow"><button type="button" data-do="'+action+'" data-id="'+key+'" '+
      (count?'aria-expanded="'+expanded+'" aria-controls="children-'+key+'"':'')+'><b>'+icon(symbols[b.type],20)+'</b><span><strong id="sectionName-'+key+'">'+name+
      '</strong><small>'+esc((b.name===names[b.type]?'':names[b.type]+' · ')+info+' · '+tileSizes[sizeFor(b,board.appearance)])+'</small></span>'+(count?icon(expanded?'up':'down',16):'')+'</button>'+
      arrows('sections',order.sections,key,'seksjonen '+b.name)+'</div>';
    const byId=new Map((b.items||[]).map(t=>[t.id,t]));
    const children=count?'<div id="children-'+key+'" class="childRows" '+(expanded?'':'hidden')+'>'+ids.map(id=>{
      const t=byId.get(id);
      if(!t)return '';
      return '<div class="orderRow"><button data-do="edit" data-id="'+esc(id)+'">'+itemSymbol(t)+
        '<span>'+esc(t.name)+'<small>'+esc(subtitle(t))+'</small></span></button>'+arrows(key,ids,id,t.name)+'</div>';
    }).join('')+'</div>':'';
    return '<div class="orderBlock menugroup" data-block="'+key+'">'+heading+children+
      '<div class="blockActions"><button class="editSection" type="button" data-do="editSection" data-id="'+key+'" aria-describedby="sectionName-'+key+'">'+icon('edit',16)+'Rediger</button>'+
      '<button type="button" class="deleteSection" data-do="removeSection" aria-describedby="sectionName-'+key+'">'+icon('bin',16)+'Slett</button></div></div>';
  }).join('');
}
