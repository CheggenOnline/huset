const clamp=(value,lo,hi)=>Math.max(lo,Math.min(value,hi));

// The rail belongs to the volume cell. A tap only opens it. Dragging is
// relative to the initial level, even if the finger starts far from the thumb.
export function mountSpeakerLevels(form,options,commit){
  const dialog=form.closest('dialog'),controller=new AbortController();
  const listen=(el,type,fn,capture=false)=>el.addEventListener(type,fn,{capture,signal:controller.signal});
  const buttons=Array.from(form.querySelectorAll('.speakerVolume'));
  const speakers=new Map(options.map(s=>[s.id,s]));
  let active=null,offline=false;
  function dismiss(focus=false){
    if(!active)return;
    const {button,slider}=active;
    active=null;
    slider.remove();
    button.setAttribute('aria-expanded','false');
    if(focus)button.focus({preventScroll:true});
  }
  function preview(value){
    const {slider}=active;
    active.value=clamp(Math.round(value),0,100);
    slider.style.setProperty('--level',active.value+'%');
    slider.setAttribute('aria-valuenow',active.value);
    slider.setAttribute('aria-valuetext',active.value+' prosent');
    slider.querySelector('.speakerThumb').textContent=active.value+' %';
  }
  function sync(latest,unavailable=offline){
    offline=unavailable;
    const fresh=latest&&new Map(latest.map(s=>[s.id,s]));
    for(const button of buttons){
      const s=speakers.get(button.dataset.output);
      if(fresh){
        const next=fresh.get(s.id);
        s.volume=next?.volume??null;
        s.canAdjust=!!next?.canAdjust;
      }
      const known=Number.isFinite(s.volume)&&!offline;
      button.textContent=known?s.volume+' %':'—';
      button.disabled=!known||!s.canAdjust;
      button.setAttribute('aria-label','Volum for '+s.name+', '+(known?s.volume+' prosent':'utilgjengelig'));
      if(active?.button===button){
        if(button.disabled)dismiss();
        else if(!active.drag&&!active.writing)preview(s.volume);
      }
    }
  }
  async function finish(apply){
    if(!active?.drag)return;
    const edit=active,{from}=edit.drag;
    edit.drag=null;
    if(!apply||edit.value===from){preview(edit.speaker.volume);return}
    edit.writing=true;
    try{await commit(edit.speaker,edit.value,from)}
    finally{edit.writing=false;sync()}
  }
  function open(button){
    dismiss();
    const speaker=speakers.get(button.dataset.output);
    if(offline||button.disabled||!speaker.canAdjust)return;
    const cell=button.parentElement;
    const slider=document.createElement('div');
    slider.className='speakerFader';
    slider.tabIndex=0;
    slider.setAttribute('role','slider');
    slider.setAttribute('aria-label','Volum for '+speaker.name);
    slider.setAttribute('aria-orientation','vertical');
    slider.setAttribute('aria-valuemin','0');
    slider.setAttribute('aria-valuemax','100');
    slider.innerHTML='<span class="speakerRail"><span class="speakerThumb"></span></span>';
    const rect=cell.getBoundingClientRect();
    const top=dialog.querySelector('.sheetTop').getBoundingClientRect().bottom+4;
    const bottom=Math.min(window.innerHeight,dialog.getBoundingClientRect().bottom)-8;
    const height=clamp(bottom-top,94,198);
    const travel=height-44;
    const ideal=rect.top+rect.height/2-22-travel*(1-speaker.volume/100);
    slider.style.height=height+'px';
    slider.style.top=clamp(ideal,top,bottom-height)-rect.top+'px';
    cell.append(slider);
    button.setAttribute('aria-expanded','true');
    active={button,speaker,slider,drag:null,writing:false,scroll:dialog.scrollTop};
    preview(speaker.volume);
    slider.focus({preventScroll:true});
    slider.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||active.writing||active.drag)return;
      e.preventDefault();
      slider.setPointerCapture(e.pointerId);
      active.drag={pointer:e.pointerId,y:e.clientY,from:active.value};
    };
    slider.onpointermove=e=>{
      const drag=active?.drag;
      if(drag?.pointer!==e.pointerId)return;
      // About 3.6 CSS pixels of travel per percentage point. A short rail
      // near the screen edge must never make the volume more sensitive.
      const gain=Math.min(.28,45/travel);
      preview(drag.from+(drag.y-e.clientY)*gain);
    };
    slider.onpointerup=slider.onpointercancel=slider.onlostpointercapture=e=>{
      if(active?.drag?.pointer===e.pointerId)finish(e.type==='pointerup');
    };
    slider.onkeydown=e=>{
      const step={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:5,PageDown:-5}[e.key];
      if(!step||active.writing||active.drag?.pointer!=null)return;
      e.preventDefault();
      active.drag??={from:active.value};
      preview(active.value+step);
    };
    slider.onkeyup=()=>{if(active?.drag?.pointer==null)finish(true)};
    slider.onblur=()=>{if(active?.slider===slider)dismiss()};
  }
  for(const button of buttons)listen(button,'click',()=>open(button));
  listen(document,'pointerdown',e=>{
    if(active&&!active.slider.contains(e.target))dismiss();
  },true);
  listen(dialog,'cancel',e=>{
    if(!active)return;
    e.stopImmediatePropagation();e.preventDefault();dismiss(true);
  },true);
  listen(dialog,'scroll',()=>{
    // A delayed scroll event from bringing the row into view can arrive
    // after the control opened, without the row having moved since.
    if(active&&Math.abs(dialog.scrollTop-active.scroll)>2)dismiss();
  });
  listen(window,'resize',()=>dismiss());
  listen(document,'visibilitychange',()=>{if(document.hidden)dismiss()});
  sync();
  return {sync,destroy(){controller.abort();dismiss()}};
}
