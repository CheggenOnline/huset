import {icon} from './icons.js';
import {appearance,sectionOrder,shortcut,moodTones} from './homey.js?v=7';

const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
export const names={devices:'Enheter',flows:'Flows',music:'Musikk',moods:'Moods'};
export const symbols={devices:'devices',flows:'play',music:'speaker',moods:'sunrise'};
export const actions={devices:'editDevices',flows:'editFlows',music:'musicEdit',moods:'editMoods'};
export const groupOf=t=>t.kind==='mood'?'moods':shortcut(t)?'flows':'devices';
export function group(board,key){
  if(key==='music')return board.music?[board.music]:[];
  if(key==='moods')return board.moods||[];
  return board.tiles.filter(t=>groupOf(t)===key);
}
export function replaceGroup(board,key,items){
  if(key==='moods')return {...board,moods:items};
  // Keep other groups, including any independent references to the same Flow in music.
  return {...board,tiles:board.tiles.filter(t=>groupOf(t)!==key).concat(items)};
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
  const {compact,headings,welcome}=appearance(board.appearance);
  const choice=(value,label,active,visual)=>'<label class="styleOption">'+
    '<input type="radio" name="style" value="'+value+'" '+(active?'checked':'')+'>'+
    '<span class="stylePreview" aria-hidden="true">'+visual+'</span>'+
    '<span class="styleLabel">'+label+icon('check',17)+'</span></label>';
  const lamp='<b>'+icon('pendant',20)+'</b>';
  return '<form id="appearanceForm"><fieldset><legend>Enhetsfliser</legend><div class="styleOptions">'+
    choice('standard','Standard',!compact,'<span class="classicSample">'+lamp+'<i></i><strong>Taklys</strong><small>Stue · 75 %</small></span>')+
    choice('compact','Kompakt',compact,'<span class="compactSample">'+lamp+'<strong>Taklys</strong></span><span class="compactSample dimSample"><b>'+icon('bulb',20)+'</b><strong>Benkelys</strong></span>')+
    '</div></fieldset><div class="menugroup"><label class="headingOption"><span>Vis overskrifter<small>Navn på seksjonene i dashboardet</small></span>'+
    '<input type="checkbox" role="switch" aria-label="Vis overskrifter" name="headings" '+(headings?'checked':'')+'></label>'+
    '<label class="headingOption"><span>Vis velkomstseksjon<small>Hilsen, værvarsel og dato</small></span>'+
    '<input type="checkbox" role="switch" aria-label="Vis velkomstseksjon" name="welcome" '+(welcome?'checked':'')+'></label></div>'+
    '<p class="hint">Utseendet gjelder begge telefonene.</p><button type="submit" class="primary">Lagre utseende</button></form>';
}
function itemSymbol(t){
  return t.kind==='mood'?moodDot(t.tone):icon(t.icon,21);
}
const subtitle=t=>t.kind==='button'?t.room+' · Trykknapp':t.room||(t.kind==='advancedflow'?'Advanced Flow':'Flow');

// Build the list from the saved selection first. A temporarily unavailable item
// stays selectable, and custom names, icons and confirmations survive edits.
export function selection(board,key,catalog){
  const saved=group(board,key);
  const source=new Map(catalog.items.map(t=>[t.id,t]));
  const selected=new Set(saved.map(t=>t.id));
  const items=[...saved,...catalog.items.filter(t=>!selected.has(t.id))];
  return {key,items,source,original:selected,chosen:new Set(selected),onlyChosen:false};
}
export function selectionChanged(p){
  return p.chosen.size!==p.original.size||[...p.chosen].some(id=>!p.original.has(id));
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
  const sections=sectionOrder(board.sections);
  const ids=Object.fromEntries(sections.filter(k=>k!=='music').map(k=>[k,group(board,k).map(t=>t.id)]));
  return {sections,ids,open:new Set(),original:JSON.stringify([sections,ids])};
}
export const orderChanged=order=>JSON.stringify([order.sections,order.ids])!==order.original;
export function move(order,key,id,step){
  const list=key==='sections'?order.sections:order.ids[key];
  const n=list?.indexOf(id),to=n+step;
  if(n>=0&&list[to]) [list[n],list[to]]=[list[to],list[n]];
}
export function applyOrder(board,order){
  const byId=new Map([...board.tiles,...(board.moods||[])].map(t=>[t.id,t]));
  const items=key=>order.ids[key].map(id=>byId.get(id));
  const flows=items('flows'),devices=items('devices');
  let f=0,d=0;
  return {...board,sections:[...order.sections],moods:items('moods'),
    tiles:board.tiles.map(t=>shortcut(t)?flows[f++]:devices[d++])};
}
function arrows(group,list,id,label){
  const n=list.indexOf(id);
  return ['up','down'].map((action,i)=>'<button class="bare" data-do="'+action+'" data-group="'+group+'" data-id="'+esc(id)+
    '" aria-label="Flytt '+esc(label)+(i?' ned':' opp')+'" '+((i?n===list.length-1:n===0)?'disabled':'')+'>'+icon(action,19)+'</button>').join('');
}
export function orderRows(board,order){
  const byId=new Map([...board.tiles,...(board.moods||[])].map(t=>[t.id,t]));
  return order.sections.map(key=>{
    const ids=order.ids[key]||[];
    const count=ids.length;
    const secondary=key==='music'?board.music?.name:count?count+' valgt':'';
    const expanded=order.open.has(key);
    const action=count?'expandSection':actions[key];
    const heading='<div class="orderRow sectionRow"><button type="button" data-do="'+action+'" data-id="'+key+'" '+
      (count?'aria-expanded="'+expanded+'" aria-controls="children-'+key+'"':'')+'><b>'+icon(symbols[key],20)+'</b><span><strong>'+names[key]+
      '</strong><small>'+esc(secondary||'Ingen valgt · skjult')+'</small></span>'+icon(count?(expanded?'up':'down'):key==='music'&&board.music?'edit':'plus',16)+'</button>'+
      arrows('sections',order.sections,key,'seksjonen '+names[key])+'</div>';
    const children=count?'<div id="children-'+key+'" class="childRows" '+(expanded?'':'hidden')+'>'+ids.map(id=>{
      const t=byId.get(id);
      if(!t)return '';
      return '<div class="orderRow"><button data-do="edit" data-id="'+esc(id)+'">'+itemSymbol(t)+
        '<span>'+esc(t.name)+'<small>'+esc(subtitle(t))+'</small></span></button>'+arrows(key,ids,id,t.name)+'</div>';
    }).join('')+'</div>':'';
    return '<div class="orderBlock menugroup">'+heading+children+'</div>';
  }).join('');
}
