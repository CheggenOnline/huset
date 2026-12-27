import {icon} from './icons.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const direct='Styr lys direkte';
const missing='Valgt Mood mangler';

// Use Homey IDs throughout. Names can be identical across floors and can change.
export function mountZoneMoods(form,board,{zones,items}){
  const paths=new Map(zones.map(z=>[z.id,z.label]));
  const moods=new Map(items.map(m=>[m.id,m]));
  const names=new Map(board.blocks.flatMap(b=>(b.floors||[]).flatMap(f=>f.rooms.filter(r=>r.zoneId).map(r=>[r.zoneId,r.name]))));
  const choices=new Map((board.zoneMoods||[]).map(m=>[m.zone,{...m}]));
  // Keep stale selections visible and removable when a zone was deleted.
  for(const id of choices.keys())if(!paths.has(id))paths.set(id,(names.get(id)||id)+' (mangler i Homey)');
  const ordered=Array.from(paths.keys()).sort((a,b)=>Number(names.has(b))-Number(names.has(a)));
  const option=(id,label,value)=>'<option value="'+esc(id)+'" '+(id===value?'selected':'')+'>'+esc(label)+'</option>';
  function select(zone,key,label,value=''){
    const group=(same,title)=>{
      const list=items.filter(m=>(m.zoneId===zone)===same);
      if(!list.length)return '';
      return '<optgroup label="'+title+'">'+list.map(m=>option(m.id,same?m.name:m.name+' · '+(paths.get(m.zoneId)||m.room),value)).join('')+'</optgroup>';
    };
    return '<label>'+label+'<select name="'+key+'" aria-label="'+label+' i '+esc(paths.get(zone))+'">'+option('',direct,value)+
      (value&&!moods.has(value)?option(value,missing,value):'')+group(true,'Denne sonen')+group(false,'Andre soner')+'</select></label>';
  }
  const search=ordered.length>6?'<label class="search">'+icon('search',20)+'<input type="search" name="zoneSearch" placeholder="Søk etter sone" aria-label="Søk etter sone"></label>':'';
  form.innerHTML='<p class="hint">Velg hva som skjer når du trykker på et rom i Kart. Du kan velge en Mood for på, av eller begge.</p>'+
    (!items.length?'<p class="hint">Fant ingen Moods i Homey.</p>':'')+search+
    '<div class="menugroup">'+ordered.map(id=>'<details class="zoneMood" data-zone="'+esc(id)+'"><summary>'+icon('bulb',20)+
      '<span><strong>'+esc(paths.get(id))+'</strong><small></small></span>'+icon('down',17)+'</summary></details>').join('')+'</div>'+
    '<p class="hint noZones" hidden>Ingen soner funnet.</p><div class="stickyActions"><button type="submit" class="primary" disabled>Lagre valg</button></div>';
  const rows=Array.from(form.querySelectorAll('.zoneMood'));
  const save=form.querySelector('button[type=submit]');
  const build=()=>ordered.map(id=>choices.get(id)).filter(row=>row?.on||row?.off);
  const original=JSON.stringify(build());
  for(const row of rows){
    const zone=row.dataset.zone;
    const choice=choices.get(zone)||{zone};
    function update(){
      const name=id=>id?moods.get(id)?.name||missing:'Direkte';
      const selected=!!(choice.on||choice.off);
      row.classList.toggle('configured',selected);
      row.querySelector('small').textContent=selected?'På · '+name(choice.on)+'   /   Av · '+name(choice.off):direct;
    }
    update();
    // Populate only opened zones on phones with many rooms and moods.
    row.ontoggle=()=>{
      if(!row.open||row.querySelector('select'))return;
      const fields=document.createElement('div');
      fields.innerHTML=select(zone,'on','Lys på',choice.on)+select(zone,'off','Lys av',choice.off);
      row.append(fields);
    };
    row.onchange=e=>{
      const {name,value}=e.target;
      if(name!=='on'&&name!=='off')return;
      if(value)choice[name]=value;else delete choice[name];
      choices.set(zone,choice);update();
      save.disabled=JSON.stringify(build())===original;
    };
  }
  const filter=()=>{
    const q=form.elements.zoneSearch?.value.trim().toLocaleLowerCase('nb')||'';
    for(const row of rows)row.hidden=!paths.get(row.dataset.zone).toLocaleLowerCase('nb').includes(q);
    form.querySelector('.noZones').hidden=rows.some(r=>!r.hidden);
  };
  form.addEventListener('input',e=>{if(e.target.name==='zoneSearch')filter()});
  filter();
  return build;
}
